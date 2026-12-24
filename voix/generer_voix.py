"""Enregistre toutes les répliques de Cent jours avec VoxCPM2, sur la carte graphique.

Lit voix/repliques.json, écrit public/voix/*.opus et public/voix/manifeste.json.
Relancer le programme ne refait que ce qui manque ou ce qui a changé. Pour changer la voix d'un
personnage : corriger sa description dans src/jeu/diction.ts, lancer `npm run repliques`, puis
`python voix/generer_voix.py --refaire nom_de_la_voix`.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

ICI = Path(__file__).resolve().parent
JEU = ICI.parent
SORTIE = JEU / "public" / "voix"
TIMBRES = ICI / "timbres"
JOURNAL = ICI / "journal.txt"
LOT = 32            # répliques envoyées ensemble au moteur, qui en calcule huit à la fois
MORCEAU = 250       # au-delà, une réplique est coupée entre deux phrases puis recollée
CHIFFRES = ["Zéro.", "Un.", "Deux.", "Trois.", "Quatre.", "Cinq.", "Six.", "Sept.", "Huit.", "Neuf."]


def noter(message: str) -> None:
    ligne = f"{time.strftime('%H:%M:%S')}  {message}"
    print(ligne, flush=True)
    with JOURNAL.open("a", encoding="utf-8") as f:
        f.write(ligne + "\n")


def morceaux(texte: str) -> list[str]:
    """Coupe entre les phrases, jamais dedans, en morceaux que le moteur dit d'une traite."""
    phrases, out = re.findall(r"[^.!?…]+[.!?…]+\s*", texte) or [texte], [""]
    reste = texte[sum(map(len, phrases)):]
    if reste.strip():
        phrases.append(reste)
    for p in phrases:
        if out[-1] and len(out[-1]) + len(p) > MORCEAU:
            out.append("")
        out[-1] += p
    return [q.strip() for q in out if q.strip()]


def plausible(signal, sr: int, texte: str) -> float:
    """0 si la durée colle au texte, sinon l'écart. Repère les phrases avalées et les bafouillages."""
    d, n = len(signal) / sr, len(texte)
    court, long = max(0.18, n / 22.5 - 0.1), n / 8.5 + 1.1
    return 0.0 if court <= d <= long else (court - d) / court if d < court else (d - long) / long


class Studio:
    def __init__(self, moteur: Path, donnees: dict):
        sys.path.insert(0, str(moteur))
        import numpy as np
        from voix_rtx.audio_master import level_segment, trim_segment_edges
        from voix_rtx.voxcpm_engine import engine
        self.np, self.niveler, self.rogner, self.engine = np, level_segment, trim_segment_edges, engine
        self.voix, self.caches = donnees["voix"], {}
        noter("Chargement de VoxCPM2 sur la carte graphique")
        engine.ensure_loaded()
        self.sr = engine.sample_rate
        noter(f"Moteur prêt : {engine.backend}, {engine.device_name}")

    def timbre(self, v: str):
        """Un personnage = un court enregistrement de référence, gardé d'une session à l'autre."""
        v = self.voix[v].get("comme", v)
        if v in self.caches:
            return self.caches[v]
        f = TIMBRES / f"{v}.wav"
        if not f.exists():
            import soundfile as sf
            fiche, essais = self.voix[v], []
            for graine in (11, 47, 83, 131):
                s = self.rogner(self.engine.generate_segment(f"({fiche['invite']}){fiche['ancre']}", cfg_value=2.2,
                                inference_timesteps=12, seed=graine), self.sr)
                essais.append((plausible(s, self.sr, fiche["ancre"]), len(essais), s))
                if essais[-1][0] == 0:
                    break
            s = min(essais, key=lambda e: e[:2])[2]
            TIMBRES.mkdir(exist_ok=True)
            sf.write(str(f), self.niveler(s), self.sr, subtype="PCM_16")
            noter(f"Timbre créé : {v}")
        self.caches[v] = self.engine.build_voice_cache(reference_wav_path=str(f))
        return self.caches[v]

    def dire(self, v: str, textes: list[str], tons: list[str]) -> list:
        """Un signal par texte. Les ratés sont repris un par un."""
        cache, entrees = self.timbre(v), [f"({t}){x}" if t else x for x, t in zip(textes, tons)]
        sorties = self.engine.generate_group(entrees, cache, lambda m: None) if len(entrees) > 1 else None
        if sorties is None:
            sorties = [self.engine.generate_segment(x, prompt_cache=cache) for x in entrees]
        for i, texte in enumerate(textes):
            s = self.rogner(sorties[i], self.sr)
            e, essai = plausible(s, self.sr, texte), 0
            while e > 0 and essai < 5:
                essai += 1
                x = f"({tons[i] or 'natural'}, slow pace, clear articulation){texte}" if essai < 4 else texte
                s2 = self.rogner(self.engine.generate_segment(x, prompt_cache=cache,
                                 seed=1000 + 37 * essai + i), self.sr)
                e2 = plausible(s2, self.sr, texte)
                if e2 < e:
                    s, e = s2, e2
            if e > 0:
                noter(f"À réécouter ({v}) : {texte[:70]}")
            sorties[i] = s
        return sorties

    def chiffres(self, v: str) -> list:
        """Dix chiffres dits d'une traite, coupés dans les silences ; à défaut, un par un."""
        np, sr = self.np, self.sr
        for graine in (5, 21, 77):
            s = self.rogner(self.engine.generate_segment("(slow, spelling digits one by one, long pause after each)"
                            + " ".join(CHIFFRES), prompt_cache=self.timbre(v), seed=graine), sr)
            pas = int(sr * 0.01)
            env = np.sqrt(np.mean(s[: len(s) // pas * pas].reshape(-1, pas) ** 2, axis=1))
            muet, trous, debut = env < max(0.004, 0.04 * float(env.max())), [], None
            for i, m in enumerate([*muet, False]):
                if m and debut is None:
                    debut = i
                elif not m and debut is not None:
                    trous.append((i - debut, debut, i))
                    debut = None
            trous = sorted(sorted(trous, reverse=True)[:9], key=lambda t: t[1])
            if len(trous) < 9 or trous and min(t[0] for t in trous) < 6:
                continue
            bords = [0, *[(a + b) // 2 for _, a, b in trous], len(env)]
            P = [self.rogner(s[bords[i] * pas: bords[i + 1] * pas], sr) for i in range(10)]
            if all(0.12 < len(p) / sr < 1.3 for p in P):
                return P
        noter(f"Chiffres dits un par un ({v})")
        return self.dire(v, CHIFFRES, ["clear, slow"] * 10)


def ecrire(np, sr: int, nom: str, parties: list) -> float:
    """Recolle, met au niveau, compresse. Renvoie la durée en secondes."""
    silence = np.zeros(int(sr * 0.22), dtype=np.float32)
    s = np.concatenate([x for i, p in enumerate(parties) for x in ([silence] if i else []) + [p]]).astype(np.float32)
    cible = SORTIE / f"{nom}.opus"
    if shutil.which("ffmpeg"):
        r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-",
                            "-c:a", "libopus", "-b:a", "40k", "-application", "voip", str(cible)], input=s.tobytes(), capture_output=True)
        if r.returncode == 0:
            return len(s) / sr
    import soundfile as sf
    sf.write(str(cible), s, sr, format="OGG", subtype="OPUS")
    return len(s) / sr


def main() -> None:
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--moteur", type=Path, default=JEU.parent / "VoxCPM2-RTX", help="dossier de VoxCPM2-RTX")
    a.add_argument("--refaire", nargs="*", default=[], help="voix dont le timbre et les répliques sont à recommencer")
    a.add_argument("--seulement", nargs="*", default=[], help="se limiter à ces voix")
    o = a.parse_args()
    donnees = json.loads((ICI / "repliques.json").read_text(encoding="utf-8"))
    L = donnees["repliques"]
    SORTIE.mkdir(parents=True, exist_ok=True)
    f_durees = ICI / "durees.json"
    durees = json.loads(f_durees.read_text(encoding="utf-8")) if f_durees.exists() else {}
    for v in o.refaire:
        (TIMBRES / f"{v}.wav").unlink(missing_ok=True)
        for r in L:
            if r["v"] == v or donnees["voix"][r["v"]].get("comme") == v:
                durees.pop(r["id"], None)
        for i in range(10):
            durees.pop(f"{v}-{i}", None)

    def manifeste() -> None:
        f_durees.write_text(json.dumps(durees), encoding="utf-8")
        R = [[r["t"], r["v"], r["id"], durees[r["id"]], r.get("note", 0)] for r in L if r["id"] in durees]
        C = {v: [[f"{v}-{i}", durees[f"{v}-{i}"]] for i in range(10)] for v in donnees["chiffres"] if f"{v}-9" in durees}
        (SORTIE / "manifeste.json").write_text(json.dumps({"R": R, "C": C}, ensure_ascii=False), encoding="utf-8")

    fait = lambda k: k in durees and (SORTIE / f"{k}.opus").exists()
    vues: set[str] = set()
    a_faire = [r for r in L if not fait(r["id"]) and (not o.seulement or r["v"] in o.seulement) and not (r["id"] in vues or vues.add(r["id"]))]
    nums = [v for v in donnees["chiffres"] if not fait(f"{v}-9") and (not o.seulement or v in o.seulement)]
    noter(f"{len(L)} répliques, {len(a_faire)} à enregistrer")
    if not a_faire and not nums:
        manifeste()
        noter("Terminé : tout était déjà prêt")
        return
    st, t0, n = Studio(o.moteur, donnees), time.time(), 0
    for v in nums:
        for i, p in enumerate(st.chiffres(v)):
            durees[f"{v}-{i}"] = round(ecrire(st.np, st.sr, f"{v}-{i}", [st.niveler(p)]), 2)
    ordre = sorted({r["v"] for r in a_faire}, key=lambda v: (v == "narrateur", v))
    for v in ordre:
        R = sorted((r for r in a_faire if r["v"] == v), key=lambda r: len(r["dit"]))
        for k in range(0, len(R), LOT):
            lot, textes, tons, qui = R[k:k + LOT], [], [], []
            for r in lot:
                for m in morceaux(r["dit"]):
                    textes.append(m)
                    tons.append(r.get("ton") or donnees["voix"][v].get("ton", ""))
                    qui.append(r["id"])
            signaux = st.dire(v, textes, tons)
            for r in lot:
                P = [st.niveler(s) for s, q in zip(signaux, qui) if q == r["id"]]
                durees[r["id"]] = round(ecrire(st.np, st.sr, r["id"], P), 2)
            n += len(lot)
            manifeste()
            noter(f"{v} : {n} sur {len(a_faire)} ({(time.time() - t0) / 60:.1f} min)")
    vivants = {r["id"] for r in L} | {f"{v}-{i}" for v in donnees["chiffres"] for i in range(10)}
    for f in SORTIE.glob("*.opus"):
        if f.stem not in vivants:
            f.unlink()
    manifeste()
    noter(f"Terminé : {sum(durees.get(r['id'], 0) for r in L) / 60:.0f} minutes de voix")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # le journal garde la trace d'un arrêt
        noter(f"Arrêt : {type(e).__name__} : {e}")
        raise
