// LIMON - noyau d'illumination globale (partagé CLI natif / WASM).
// Path tracer diffus multi-rebonds : BVH SAH, échantillonnage explicite du soleil, ciel analytique.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <vector>

namespace limon {

constexpr float PI = 3.14159265358979f;
constexpr int MAX_LIGHTS = 8;

struct V3 {
  float x = 0, y = 0, z = 0;
  float operator[](int i) const { return i == 0 ? x : (i == 1 ? y : z); }
};
inline V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
inline V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
inline V3 operator*(V3 a, V3 b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
inline V3 operator*(V3 a, float s) { return {a.x * s, a.y * s, a.z * s}; }
inline V3& operator+=(V3& a, V3 b) { a = a + b; return a; }
inline float dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline V3 cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline V3 norm(V3 a) { float l = std::sqrt(dot(a, a)); return l > 0 ? a * (1.0f / l) : a; }
inline V3 lerp(V3 a, V3 b, float t) { return a * (1 - t) + b * t; }
inline V3 vmin(V3 a, V3 b) { return {std::min(a.x, b.x), std::min(a.y, b.y), std::min(a.z, b.z)}; }
inline V3 vmax(V3 a, V3 b) { return {std::max(a.x, b.x), std::max(a.y, b.y), std::max(a.z, b.z)}; }

struct Rng {  // PCG32
  uint64_t s;
  explicit Rng(uint64_t seed) : s(seed * 6364136223846793005ull + 1442695040888963407ull) { next(); }
  uint32_t next() {
    uint64_t o = s;
    s = o * 6364136223846793005ull + 1442695040888963407ull;
    uint32_t x = uint32_t(((o >> 18u) ^ o) >> 27u), r = uint32_t(o >> 59u);
    return (x >> r) | (x << ((32 - r) & 31));
  }
  float f() { return float(next() >> 8) * (1.0f / 16777216.0f); }
};

// 24 flottants, disposition identique au contrat TypeScript `LightKey`.
struct Light { V3 sunDir, sunE, zenith, horizon, ground; float sunRadius; V3 lampe, urgence; float pad[2]; };
struct Grid { V3 origin, cell; uint32_t dims[3]; };

// Même formule que `skyRadiance()` dans src/shaders/common.ts.
inline V3 skyRadiance(const Light& L, V3 d) {
  V3 c;
  if (d.y >= 0) c = lerp(L.horizon, L.zenith, 1 - std::exp(-d.y * 3.5f));
  else c = lerp(L.ground, L.horizon, std::exp(d.y * 9.0f));
  float g = std::max(0.0f, dot(d, L.sunDir));
  g *= g; g *= g; g *= g;
  return c + L.sunE * (0.02f * g);
}

struct Tri { V3 a, e1, e2, n; };
struct Node { V3 lo; uint32_t first; V3 hi; uint32_t count; };
struct Hit { float t; uint32_t tri; bool back; };

struct Scene {
  std::vector<float> verts;       // pos3 nrm3 uv2
  std::vector<uint32_t> index;    // 3 / triangle
  std::vector<uint32_t> chart;    // 1 / triangle
  std::vector<V3> albedo;         // 1 / triangle
  std::vector<Light> lights;
  uint32_t lmSize = 0;
  std::vector<Grid> grids;
  std::vector<Tri> tris;
  std::vector<uint32_t> order;
  std::vector<Node> nodes;

  bool load(const uint8_t* p, size_t len) {
    if (len < 32 || std::memcmp(p, "LSC2", 4)) return false;
    uint32_t h[8]; std::memcpy(h, p, 32);
    const uint32_t nv = h[2], nt = h[3], nl = h[4], ng = h[6]; lmSize = h[5];
    const uint8_t* q = p + 32;
    size_t need = 32 + size_t(ng) * 36 + size_t(nl) * 96 + size_t(nv) * 32 + size_t(nt) * 28;
    if (nl == 0 || nl > MAX_LIGHTS || ng == 0 || len < need) return false;
    grids.resize(ng); std::memcpy(grids.data(), q, ng * 36); q += ng * 36;
    lights.resize(nl); std::memcpy(lights.data(), q, nl * 96); q += nl * 96;
    verts.resize(nv * 8); std::memcpy(verts.data(), q, nv * 32); q += nv * 32;
    index.resize(nt * 3); std::memcpy(index.data(), q, nt * 12); q += nt * 12;
    chart.resize(nt); std::memcpy(chart.data(), q, nt * 4); q += nt * 4;
    albedo.resize(nt); std::memcpy(albedo.data(), q, nt * 12);
    for (uint32_t i : index) if (i >= nv) return false;
    build();
    return true;
  }
  V3 pos(uint32_t i) const { const float* v = &verts[i * 8]; return {v[0], v[1], v[2]}; }
  V3 nrm(uint32_t i) const { const float* v = &verts[i * 8 + 3]; return {v[0], v[1], v[2]}; }

  void build() {
    uint32_t n = uint32_t(index.size() / 3);
    tris.resize(n); order.resize(n);
    std::vector<V3> lo(n), hi(n), ce(n);
    for (uint32_t i = 0; i < n; i++) {
      V3 a = pos(index[i * 3]), b = pos(index[i * 3 + 1]), c = pos(index[i * 3 + 2]);
      tris[i] = {a, b - a, c - a, norm(cross(b - a, c - a))};
      lo[i] = vmin(a, vmin(b, c)); hi[i] = vmax(a, vmax(b, c)); ce[i] = (lo[i] + hi[i]) * 0.5f;
      order[i] = i;
    }
    nodes.clear(); nodes.reserve(n * 2);
    nodes.push_back({{}, 0, {}, n});
    subdivide(0, lo, hi, ce, 0);
    std::vector<Tri> t2(n);
    for (uint32_t i = 0; i < n; i++) t2[i] = tris[order[i]];
    tris.swap(t2);
  }
  void subdivide(uint32_t ni, const std::vector<V3>& lo, const std::vector<V3>& hi, const std::vector<V3>& ce, int depth) {
    uint32_t first = nodes[ni].first, count = nodes[ni].count;
    V3 L{1e30f, 1e30f, 1e30f}, H{-1e30f, -1e30f, -1e30f}, cl = L, ch = H;
    for (uint32_t i = first; i < first + count; i++) {
      uint32_t t = order[i];
      L = vmin(L, lo[t]); H = vmax(H, hi[t]); cl = vmin(cl, ce[t]); ch = vmax(ch, ce[t]);
    }
    nodes[ni].lo = L; nodes[ni].hi = H;
    if (count <= 3 || depth > 48) return;
    constexpr int B = 16;
    float best = 1e30f; int bAxis = -1, bSplit = 0;
    auto area = [](V3 a, V3 b) { V3 d = b - a; return d.x * d.y + d.y * d.z + d.z * d.x; };
    for (int ax = 0; ax < 3; ax++) {
      float c0 = cl[ax], c1 = ch[ax];
      if (c1 - c0 < 1e-6f) continue;
      struct Bin { V3 lo{1e30f, 1e30f, 1e30f}, hi{-1e30f, -1e30f, -1e30f}; uint32_t n = 0; } bin[B];
      float k = B / (c1 - c0);
      for (uint32_t i = first; i < first + count; i++) {
        uint32_t t = order[i]; int b = std::min(B - 1, int((ce[t][ax] - c0) * k));
        bin[b].n++; bin[b].lo = vmin(bin[b].lo, lo[t]); bin[b].hi = vmax(bin[b].hi, hi[t]);
      }
      float rA[B]; uint32_t rN[B]; Bin acc;
      for (int b = B - 1; b > 0; b--) {
        acc.n += bin[b].n; acc.lo = vmin(acc.lo, bin[b].lo); acc.hi = vmax(acc.hi, bin[b].hi);
        rN[b] = acc.n; rA[b] = acc.n ? area(acc.lo, acc.hi) : 0;
      }
      Bin l;
      for (int b = 0; b < B - 1; b++) {
        l.n += bin[b].n; l.lo = vmin(l.lo, bin[b].lo); l.hi = vmax(l.hi, bin[b].hi);
        if (!l.n || !rN[b + 1]) continue;
        float cost = area(l.lo, l.hi) * l.n + rA[b + 1] * rN[b + 1];
        if (cost < best) { best = cost; bAxis = ax; bSplit = b; }
      }
    }
    if (bAxis < 0 || best >= area(L, H) * count) return;
    float c0 = cl[bAxis], k = B / (ch[bAxis] - c0);
    auto mid = std::partition(order.begin() + first, order.begin() + first + count, [&](uint32_t t) {
      return std::min(B - 1, int((ce[t][bAxis] - c0) * k)) <= bSplit;
    });
    uint32_t nl = uint32_t(mid - order.begin()) - first;
    if (nl == 0 || nl == count) return;
    uint32_t c = uint32_t(nodes.size());
    nodes.push_back({{}, first, {}, nl});
    nodes.push_back({{}, first + nl, {}, count - nl});
    nodes[ni].first = c; nodes[ni].count = 0;
    subdivide(c, lo, hi, ce, depth + 1);
    subdivide(c + 1, lo, hi, ce, depth + 1);
  }

  static inline float box(const Node& n, V3 o, V3 inv, float tmax) {
    float x1 = (n.lo.x - o.x) * inv.x, x2 = (n.hi.x - o.x) * inv.x;
    float y1 = (n.lo.y - o.y) * inv.y, y2 = (n.hi.y - o.y) * inv.y;
    float z1 = (n.lo.z - o.z) * inv.z, z2 = (n.hi.z - o.z) * inv.z;
    float a = std::max(std::max(std::min(x1, x2), std::min(y1, y2)), std::max(std::min(z1, z2), 0.0f));
    float b = std::min(std::min(std::max(x1, x2), std::max(y1, y2)), std::min(std::max(z1, z2), tmax));
    return a <= b ? a : 1e30f;
  }
  template <bool ANY> bool trace(V3 o, V3 d, float tmax, Hit& h) const {
    auto safe = [](float v) { return 1.0f / (std::fabs(v) < 1e-9f ? (v < 0 ? -1e-9f : 1e-9f) : v); };
    V3 inv{safe(d.x), safe(d.y), safe(d.z)};
    uint32_t stack[64]; int sp = 0; uint32_t ni = 0; bool found = false;
    h.t = tmax;
    if (box(nodes[0], o, inv, tmax) >= 1e30f) return false;
    for (;;) {
      const Node& n = nodes[ni];
      if (n.count) {
        for (uint32_t i = n.first; i < n.first + n.count; i++) {
          const Tri& t = tris[i];
          V3 p = cross(d, t.e2); float det = dot(t.e1, p);
          if (std::fabs(det) < 1e-12f) continue;
          float id = 1 / det; V3 s = o - t.a; float u = dot(s, p) * id;
          if (u < 0 || u > 1) continue;
          V3 q = cross(s, t.e1); float v = dot(d, q) * id;
          if (v < 0 || u + v > 1) continue;
          float tt = dot(t.e2, q) * id;
          if (tt > 1e-4f && tt < h.t) {
            if (ANY) return true;
            h.t = tt; h.tri = i; h.back = det < 0; found = true;
          }
        }
      } else {
        float a = box(nodes[n.first], o, inv, h.t), b = box(nodes[n.first + 1], o, inv, h.t);
        uint32_t ca = n.first, cb = n.first + 1;
        if (a > b) { std::swap(a, b); std::swap(ca, cb); }
        if (a < 1e30f) { if (b < 1e30f && sp < 63) stack[sp++] = cb; ni = ca; continue; }
      }
      if (!sp) break;
      ni = stack[--sp];
    }
    return found;
  }
  bool occluded(V3 o, V3 d) const { Hit h; return trace<true>(o, d, 1e4f, h); }
};

inline void basis(V3 n, V3& t, V3& b) {
  float s = n.z >= 0 ? 1.0f : -1.0f, a = -1 / (s + n.z), c = n.x * n.y * a;
  t = {1 + s * n.x * n.x * a, s * c, -s * n.x}; b = {c, s + n.y * n.y * a, -n.y};
}
inline V3 cosDir(V3 n, float u, float v) {
  float r = std::sqrt(u), ph = 2 * PI * v; V3 t, b; basis(n, t, b);
  return norm(t * (r * std::cos(ph)) + b * (r * std::sin(ph)) + n * std::sqrt(std::max(0.0f, 1 - u)));
}

// Radiance incidente le long de (o,d) pour toutes les clés de lumière à la fois :
// les chemins géométriques sont partagés, seules les évaluations d'émetteurs changent.
// Renvoie faux si le premier impact est une face arrière (point enfoui dans la géométrie).
inline bool radiance(const Scene& S, const Light* L, int nL, V3 o, V3 d, Rng& rng, int maxBounce, V3* out) {
  for (int k = 0; k < nL; k++) out[k] = {};
  V3 T{1, 1, 1};
  for (int bounce = 0; bounce <= maxBounce; bounce++) {
    Hit h;
    if (!S.trace<false>(o, d, 1e4f, h)) {
      for (int k = 0; k < nL; k++) out[k] += T * skyRadiance(L[k], d);
      return true;
    }
    if (h.back) return bounce != 0;
    const Tri& t = S.tris[h.tri];
    V3 al = S.albedo[S.order[h.tri]];
    if (al.x >= 10.0f) {  // lampe : l'albédo au-delà de 10 (ou de 1000 : secours) est une radiance émise, modulée par chaque clé
      const bool u = al.x >= 1000.0f; const float o0 = u ? 1000.0f : 10.0f;
      for (int k = 0; k < nL; k++) out[k] += T * (u ? L[k].urgence : L[k].lampe) * V3{al.x - o0, al.y - o0, al.z - o0};
      return true;
    }
    T = T * al;
    V3 p = o + d * h.t + t.n * 1e-3f;
    for (int k = 0; k < nL; k++) {
      if (L[k].sunE.x + L[k].sunE.y + L[k].sunE.z <= 0) continue;
      V3 sd = L[k].sunDir;
      if (L[k].sunRadius > 0) {
        V3 a, b; basis(sd, a, b); float r = L[k].sunRadius * std::sqrt(rng.f()), ph = 2 * PI * rng.f();
        sd = norm(sd + a * (r * std::cos(ph)) + b * (r * std::sin(ph)));
      }
      float ndl = dot(t.n, sd);
      if (ndl > 0 && !S.occluded(p, sd)) out[k] += T * L[k].sunE * (ndl / PI);
    }
    if (bounce >= 2) {  // roulette russe
      float q = std::min(0.95f, std::max(T.x, std::max(T.y, T.z)));
      if (rng.f() >= q) return true;
      T = T * (1 / q);
    }
    float u = rng.f(), v = rng.f();
    d = cosDir(t.n, u, v); o = p;
  }
  return true;
}

// Sonde volumique : harmoniques sphériques L1 de la radiance, 4 coefficients x RGB.
struct ProbeAcc { float sh[12] = {0}; uint32_t n = 0, back = 0; };
inline V3 sphereDir(float u, float v) {
  float z = 1 - 2 * u, r = std::sqrt(std::max(0.0f, 1 - z * z)), p = 2 * PI * v;
  return {r * std::cos(p), z, r * std::sin(p)};
}
inline void shAdd(float* sh, V3 d, V3 L, float w) {
  const float b[4] = {0.282095f, 0.488603f * d.x, 0.488603f * d.y, 0.488603f * d.z};
  for (int i = 0; i < 4; i++) { sh[i] += L.x * b[i] * w; sh[4 + i] += L.y * b[i] * w; sh[8 + i] += L.z * b[i] * w; }
}
inline V3 probePos(const Grid& S, uint32_t i) {
  uint32_t x = i % S.dims[0], y = (i / S.dims[0]) % S.dims[1], z = i / (S.dims[0] * S.dims[1]);
  return S.origin + V3{x * S.cell.x, y * S.cell.y, z * S.cell.z};
}

// Les sondes enfouies héritent de la moyenne de leurs voisines valides (évite les fuites sombres).
inline void dilateProbes(const Grid& S, std::vector<float>& sh, std::vector<uint8_t>& ok) {
  int X = S.dims[0], Y = S.dims[1], Z = S.dims[2];
  for (int pass = 0; pass < 6; pass++) {
    std::vector<float> s2 = sh; std::vector<uint8_t> k2 = ok; bool any = false;
    for (int z = 0; z < Z; z++) for (int y = 0; y < Y; y++) for (int x = 0; x < X; x++) {
      int i = x + X * (y + Y * z);
      if (ok[i]) continue;
      float a[12] = {0}, w = 0;
      for (int dz = -1; dz <= 1; dz++) for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
        int nx = x + dx, ny = y + dy, nz = z + dz;
        if (nx < 0 || ny < 0 || nz < 0 || nx >= X || ny >= Y || nz >= Z) continue;
        int j = nx + X * (ny + Y * nz);
        if (!ok[j]) continue;
        float q = 1.0f / (dx * dx + dy * dy + dz * dz);
        w += q; for (int c = 0; c < 12; c++) a[c] += sh[j * 12 + c] * q;
      }
      if (w > 0) { for (int c = 0; c < 12; c++) s2[i * 12 + c] = a[c] / w; k2[i] = 1; any = true; }
    }
    sh.swap(s2); ok.swap(k2);
    if (!any) break;
  }
}

inline uint32_t rgb9e5(V3 c) {
  auto cl = [](float v) { return std::min(65408.0f, std::max(0.0f, v)); };
  float r = cl(c.x), g = cl(c.y), b = cl(c.z), m = std::max(r, std::max(g, b));
  int e = std::max(-16, m > 0 ? int(std::floor(std::log2(m))) : -16) + 16;
  float d = std::pow(2.0f, float(e - 24));
  if (int(m / d + 0.5f) == 512) { d *= 2; e++; }
  auto q = [&](float v) { return uint32_t(std::min(511.0f, std::floor(v / d + 0.5f))); };
  return q(r) | (q(g) << 9) | (q(b) << 18) | (uint32_t(e) << 27);
}

}  // namespace limon
