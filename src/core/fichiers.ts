// Lecture des fichiers du jeu : par le réseau, ou dans la page elle-même quand tout est réuni en un seul .html.
const DEDANS = (globalThis as { FICHIERS?: Record<string, string> }).FICHIERS;
const EN_ROUTE = new Map<string, Promise<string>>();
/** Commence à télécharger pendant que l'on joue, sans rien décoder. */
export function devancer(chemin: string): void { if (DEDANS || EN_ROUTE.has(chemin)) return; const p = fetch(chemin.replace(/bin$/, 'json')).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.text(); }); p.catch(() => EN_ROUTE.delete(chemin)); EN_ROUTE.set(chemin, p); }
export async function fichier(chemin: string, avance: (octets: number) => void = () => {}): Promise<ArrayBuffer> {
  const lire64 = (b: string): ArrayBuffer => { const s = atob(b), o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); avance(o.length); return o.buffer; }, b64 = DEDANS?.[chemin]; if (b64) return lire64(b64);
  // La lumière voyage en texte (base64) : certains hébergeurs refusent les .bin aux visiteurs.
  if (chemin.endsWith('.bin')) { const en = EN_ROUTE.get(chemin); if (en) { try { const t = await en; EN_ROUTE.delete(chemin); return lire64(JSON.parse(t) as string); } catch { /* on redemande */ } } for (let essai = 0; ; essai++) try { const r = await fetch(chemin.replace(/bin$/, 'json')); if (!r.ok) throw new Error(`${chemin} : ${r.status}`); return lire64(await r.json() as string); } catch (e) { if (essai > 3) throw e; await new Promise(q => setTimeout(q, 600 * (essai + 1))); } }
  const r = await fetch(chemin); if (!r.ok || !r.body) throw new Error(`${chemin} : ${r.status}`);
  const lit = r.body.getReader(), bouts: Uint8Array[] = []; let n = 0;
  for (;;) { const { done, value } = await lit.read(); if (done) break; bouts.push(value); n += value.length; avance(n); }
  const o = new Uint8Array(n); let p = 0; for (const b of bouts) { o.set(b, p); p += b.length; } return o.buffer;
}
