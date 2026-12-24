// CLI hors ligne : limon-bake scene.lscn sortie.lgi --spp 128 --bounces 6 --probe-rays 2048
// Produit un .lgi : lightmaps RGB9E5 (une couche par clé de lumière) + sondes SH L1.
#include <atomic>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <functional>
#include <string>
#include <thread>
#include "gi_core.hpp"
using namespace limon;

struct Texel { V3 p, n; uint32_t chart = 0; uint8_t state = 0; };  // 0 vide, 1 couvert, 2 valide, 3 rempli

static void parallel(size_t n, const std::function<void(size_t, size_t)>& f, size_t block) {
  std::atomic<size_t> next{0}; std::vector<std::thread> th;
  unsigned c = std::max(1u, std::thread::hardware_concurrency());
  for (unsigned i = 0; i < c; i++) th.emplace_back([&] { for (size_t a; (a = next.fetch_add(block)) < n;) f(a, std::min(n, a + block)); });
  for (auto& t : th) t.join();
}

static std::vector<Texel> rasterize(const Scene& S) {
  const int W = int(S.lmSize); std::vector<Texel> tx(size_t(W) * W);
  for (size_t t = 0; t < S.chart.size(); t++) {
    float u[3], v[3]; V3 P[3], N[3];
    for (int k = 0; k < 3; k++) {
      uint32_t i = S.index[t * 3 + k];
      u[k] = S.verts[i * 8 + 6] * W - 0.5f; v[k] = S.verts[i * 8 + 7] * W - 0.5f; P[k] = S.pos(i); N[k] = S.nrm(i);
    }
    float A = (u[1] - u[0]) * (v[2] - v[0]) - (u[2] - u[0]) * (v[1] - v[0]);
    if (std::fabs(A) < 1e-9f) continue;
    V3 ce = (P[0] + P[1] + P[2]) * (1 / 3.0f);
    int x0 = std::max(0, int(std::floor(std::min({u[0], u[1], u[2]})))), x1 = std::min(W - 1, int(std::ceil(std::max({u[0], u[1], u[2]}))));
    int y0 = std::max(0, int(std::floor(std::min({v[0], v[1], v[2]})))), y1 = std::min(W - 1, int(std::ceil(std::max({v[0], v[1], v[2]}))));
    for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
      float b1 = ((x - u[0]) * (v[2] - v[0]) - (u[2] - u[0]) * (y - v[0])) / A;
      float b2 = ((u[1] - u[0]) * (y - v[0]) - (x - u[0]) * (v[1] - v[0])) / A, b0 = 1 - b1 - b2;
      const float e = -2e-3f;
      if (b0 < e || b1 < e || b2 < e) continue;
      Texel& T = tx[size_t(y) * W + x];
      V3 p = P[0] * b0 + P[1] * b1 + P[2] * b2;
      T.p = lerp(p, ce, 0.03f); T.n = norm(N[0] * b0 + N[1] * b1 + N[2] * b2); T.chart = S.chart[t] + 1; T.state = 1;
    }
  }
  return tx;
}

// Filtre à-trous bilatéral, confiné à chaque îlot (position + normale + validité).
static void denoise(const std::vector<Texel>& tx, std::vector<V3>& img, int W, int iters) {
  std::vector<V3> tmp(img.size()); const float k[3] = {0.375f, 0.25f, 0.0625f};
  for (int it = 0; it < iters; it++) {
    int st = 1 << it;
    parallel(size_t(W), [&](size_t a, size_t b) {
      for (int y = int(a); y < int(b); y++) for (int x = 0; x < W; x++) {
        size_t i = size_t(y) * W + x; const Texel& c = tx[i];
        if (c.state != 2) { tmp[i] = img[i]; continue; }
        V3 s{}; float w = 0;
        for (int dy = -2; dy <= 2; dy++) for (int dx = -2; dx <= 2; dx++) {
          int X = x + dx * st, Y = y + dy * st;
          if (X < 0 || Y < 0 || X >= W || Y >= W) continue;
          size_t j = size_t(Y) * W + X; const Texel& q = tx[j];
          if (q.state != 2 || q.chart != c.chart) continue;
          float nd = std::max(0.0f, dot(q.n, c.n)); V3 dp = q.p - c.p;
          float g = k[std::abs(dx)] * k[std::abs(dy)] * std::pow(nd, 16.0f) * std::exp(-dot(dp, dp) * 2.5f);
          s += img[j] * g; w += g;
        }
        tmp[i] = w > 0 ? s * (1 / w) : img[i];
      }
    }, 16);
    img.swap(tmp);
  }
}

int main(int argc, char** argv) {
  if (argc < 3) { std::fprintf(stderr, "usage: limon-bake scene.lscn sortie.lgi [--spp N] [--bounces N] [--probe-rays N] [--denoise N]\n"); return 2; }
  int spp = 128, bounces = 6, prays = 2048, dn = 3;
  for (int i = 3; i + 1 < argc; i += 2) {
    std::string a = argv[i]; int v = std::atoi(argv[i + 1]);
    if (a == "--spp") spp = v; else if (a == "--bounces") bounces = v; else if (a == "--probe-rays") prays = v; else if (a == "--denoise") dn = v;
  }
  FILE* f = std::fopen(argv[1], "rb"); if (!f) { std::perror(argv[1]); return 1; }
  std::fseek(f, 0, SEEK_END); std::vector<uint8_t> buf(size_t(std::ftell(f))); std::fseek(f, 0, SEEK_SET);
  size_t rd = std::fread(buf.data(), 1, buf.size(), f); std::fclose(f);
  Scene S; if (rd != buf.size() || !S.load(buf.data(), buf.size())) { std::fprintf(stderr, "scène invalide\n"); return 1; }
  auto t0 = std::chrono::steady_clock::now();
  auto secs = [&] { return std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count(); };
  const int nL = int(S.lights.size()), W = int(S.lmSize);
  std::printf("%zu triangles, %zu noeuds BVH, %d clés, lightmap %d², %zu grilles de sondes\n", S.tris.size(), S.nodes.size(), nL, W, S.grids.size());

  auto tx = rasterize(S); std::vector<uint32_t> todo;
  for (uint32_t i = 0; i < tx.size(); i++) if (tx[i].state) todo.push_back(i);
  std::vector<std::vector<V3>> lm(nL, std::vector<V3>(tx.size()));
  const int sx = std::max(1, int(std::sqrt(float(spp)))), sy = std::max(1, spp / sx); std::atomic<size_t> done{0};
  parallel(todo.size(), [&](size_t a, size_t b) {
    V3 r[MAX_LIGHTS], acc[MAX_LIGHTS];
    for (size_t q = a; q < b; q++) {
      uint32_t i = todo[q]; Texel& T = tx[i]; Rng g(i * 7919ull + 17); int back = 0;
      for (int k = 0; k < nL; k++) acc[k] = {};
      V3 o = T.p + T.n * 2e-3f;
      for (int s = 0; s < sx * sy; s++) {  // hémisphère cosinus stratifié
        V3 d = cosDir(T.n, (s % sx + g.f()) / sx, (s / sx + g.f()) / sy);
        if (!radiance(S, S.lights.data(), nL, o, d, g, bounces, r)) { back++; continue; }
        for (int k = 0; k < nL; k++) acc[k] += r[k];
      }
      if (back * 4 > sx * sy) continue;  // texel enfoui : comblé plus bas
      T.state = 2;
      for (int k = 0; k < nL; k++) lm[k][i] = acc[k] * (PI / float(sx * sy - back));
    }
    size_t d = done.fetch_add(b - a) + b - a;
    if (d / 100000 != (d - (b - a)) / 100000) std::printf("  lightmap %3.0f%%  %.0fs\n", 100.0 * d / todo.size(), secs()), std::fflush(stdout);
  }, 256);
  for (int k = 0; k < nL; k++) denoise(tx, lm[k], W, dn);
  // Comblement dans l'îlot d'abord, puis débordement autour des îlots pour le filtrage bilinéaire.
  for (int pass = 0; pass < 64; pass++) {
    bool any = false, inside = pass < 60; auto prev = tx;
    for (int y = 0; y < W; y++) for (int x = 0; x < W; x++) {
      size_t i = size_t(y) * W + x;
      if (prev[i].state >= 2 || (inside ? prev[i].state != 1 : false)) continue;
      V3 s[MAX_LIGHTS]; float n = 0;
      for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
        int X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= W) continue;
        size_t j = size_t(Y) * W + X; if (prev[j].state < 2 || (inside && prev[j].chart != prev[i].chart)) continue;
        n++;
        for (int k = 0; k < nL; k++) s[k] += lm[k][j];
      }
      if (n) { for (int k = 0; k < nL; k++) lm[k][i] = s[k] * (1 / n); tx[i].state = 3; any = true; }
    }
    if (!any && inside) pass = 59;
  }
  std::printf("lightmaps : %zu texels x %d chemins en %.1fs\n", todo.size(), sx * sy, secs());

  FILE* o = std::fopen(argv[2], "wb"); if (!o) { std::perror(argv[2]); return 1; }
  uint32_t h[8] = {0, 2, uint32_t(nL), uint32_t(W), uint32_t(S.grids.size()), 0, 0, 0}; std::memcpy(h, "LGI2", 4);
  std::fwrite(h, 4, 8, o); std::vector<uint32_t> px(tx.size());
  for (const Grid& G : S.grids) std::fwrite(G.dims, 4, 3, o);
  for (int k = 0; k < nL; k++) { for (size_t i = 0; i < px.size(); i++) px[i] = tx[i].state ? rgb9e5(lm[k][i]) : 0; std::fwrite(px.data(), 4, px.size(), o); }
  uint32_t tot = 0;
  for (const Grid& G : S.grids) {
    const uint32_t nP = G.dims[0] * G.dims[1] * G.dims[2]; tot += nP;
    std::vector<std::vector<float>> sh(nL, std::vector<float>(nP * 12)); std::vector<uint8_t> ok(nP);
    parallel(nP, [&](size_t a, size_t b) {
      V3 r[MAX_LIGHTS];
      for (size_t i = a; i < b; i++) {
        Rng g(i * 104729ull + 3); V3 o = probePos(G, uint32_t(i)); int back = 0, n = int(std::sqrt(float(prays)));
        for (int s = 0; s < n * n; s++) {
          V3 d = sphereDir((s % n + g.f()) / n, (s / n + g.f()) / n);
          if (!radiance(S, S.lights.data(), nL, o, d, g, bounces, r)) { back++; continue; }
          for (int k = 0; k < nL; k++) shAdd(&sh[k][i * 12], d, r[k], 4 * PI / float(n * n));
        }
        ok[i] = back * 5 < n * n;
      }
    }, 8);
    for (int k = 0; k < nL; k++) { auto o2 = ok; dilateProbes(G, sh[k], o2); std::fwrite(sh[k].data(), 4, sh[k].size(), o); }
  }
  std::printf("sondes : %u x %d rayons, total %.1fs\n", tot, prays, secs());
  std::fclose(o); return 0;
}
