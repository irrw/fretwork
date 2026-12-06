// Double stops screenshot grid: renders a curated list of tricky combos in the
// real app and writes ds-gallery/index.html to review by eye. It complements
// src/doubleStops.matrix.test.js, which checks the rules across every combo;
// this catches things that look wrong without breaking a rule.
//
// Usage: npm run dev (in another terminal), then
//   npm run ds-gallery            (or GALLERY_URL=https://preview... npm run ds-gallery)
// Add a row to CASES to cover a new edge case.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const url = process.env.GALLERY_URL ?? 'http://localhost:5173/'
const outDir = fileURLToPath(new URL('../ds-gallery/', import.meta.url))
mkdirSync(outDir, { recursive: true })

// i = instrument, t = tuning (omit for the first), k = key root, s = scale,
// m = third | sixth | both, c = chord chips, box = [start, end] or none,
// why = what to look at.
const CASES = [
  { i: 'mandolin', k: 'C', s: 'Major', m: 'third', c: ['V'], box: [2, 8], why: 'Only notes on a line are pink; the B at fret 4 (partner is the open D) stays plain' },
  { i: 'mandolin', k: 'C', s: 'Major', m: 'both', c: ['I', 'IV', 'V'], why: 'Whole neck, three chords: each line one color, none shared' },
  { i: 'mandolin', k: 'C', s: 'Major', m: 'sixth', c: ['I'], box: [0, 4], why: 'Box from the nut: open strings take part' },
  { i: 'mandolin', k: 'G', s: 'Major Pentatonic', m: 'third', c: ['V'], why: 'Pentatonic: V (D F# A) has no 3rds inside the scale, so no lines' },
  { i: 'mandolin', k: 'A', s: 'Minor Pentatonic', m: 'both', c: ['I'], why: 'Minor pentatonic borrows A minor chips (i)' },
  { i: 'mandolin', k: 'E', s: 'Blues', m: 'sixth', c: ['I', 'IV', 'V'], why: 'Blues: the b5 never pairs' },
  { i: 'mandolin', k: 'A', s: 'Harmonic Minor', m: 'third', c: ['V'], box: [2, 8], why: 'b6 → 7 is 3 semitones but a 2nd: no line' },
  { i: 'mandolin', k: 'D', s: 'Dorian', m: 'third', c: [], box: [10, 15], why: 'No chips, high box: plain lines only' },
  { i: 'mandolin', k: 'B', s: 'Locrian', m: 'sixth', c: ['I'], why: 'Diminished I (i°)' },
  { i: 'mandolin', t: 'Cross (AEAE)', k: 'D', s: 'Major', m: 'third', c: ['IV'], why: 'Cross tuning' },
  { i: 'guitar', k: 'E', s: 'Minor', m: 'sixth', c: ['I', 'IV', 'V'], why: 'Guitar 6ths skip a string' },
  { i: 'guitar', k: 'C', s: 'Major', m: 'third', c: ['ii'], box: [5, 9], why: 'Guitar 3rds on adjacent strings, mid box; G–B string offset' },
  { i: 'guitar', t: 'Open G', k: 'G', s: 'Major', m: 'both', c: ['I'], why: 'Open tuning' },
  { i: 'guitar', t: 'DADGAD', k: 'D', s: 'Mixolydian', m: 'third', c: ['V7'], why: 'Seventh chord chip, altered tuning' },
  { i: 'ukulele', k: 'C', s: 'Major', m: 'both', c: ['I'], why: 'Re-entrant high G: bottom note decided by pitch' },
  { i: 'ukulele', t: 'Baritone (DGBE)', k: 'G', s: 'Major', m: 'sixth', c: ['V'], why: 'Baritone uke' },
  { i: 'banjo', k: 'G', s: 'Major', m: 'third', c: ['I', 'IV', 'V'], why: 'Short 5th string never pairs' },
  { i: 'banjo', t: 'Double C (gCGCD)', k: 'C', s: 'Major', m: 'both', c: ['I'], box: [10, 15], why: 'Banjo, high box' },
]

// CHROMIUM_PATH: use an existing Chromium instead of Playwright's own download.
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const rows = []
for (const [n, cs] of CASES.entries()) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 1300 }, deviceScaleFactor: 1 })
  const prefs = {
    onboarded: true, installHintSeen: true, dontShowFretTip: true, theme: 'light', labelMode: 'degree',
    instrumentKey: cs.i, tuningName: cs.t ?? null, root: cs.k, scaleName: cs.s,
    dsOn: true, dsInterval: cs.m, dsChords: cs.c, loop: { on: false },
  }
  await ctx.addInitScript((p) => localStorage.setItem('fretwork.prefs.v1', JSON.stringify(p)), prefs)
  const page = await ctx.newPage()
  await page.goto(url)
  await page.waitForSelector('[aria-label="Fret 1"]')
  if (cs.box) {
    await page.click(cs.box[0] === 0 ? '[aria-label="Open strings"]' : `[aria-label="Fret ${cs.box[0]}"]`)
    await page.click(`[aria-label="Fret ${cs.box[1]}"]`)
  }
  await page.waitForTimeout(400)
  const file = `${String(n + 1).padStart(2, '0')}.png`
  await page.screenshot({ path: outDir + file })
  await ctx.close()
  const title = `${cs.i}${cs.t ? ` ${cs.t}` : ''} · ${cs.k} ${cs.s} · ${cs.m} · [${cs.c.join(' ') || 'no chips'}] · box ${cs.box ? cs.box.join('–') : 'none'}`
  rows.push({ file, title, why: cs.why })
  console.log(file, title)
}
await browser.close()

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
writeFileSync(outDir + 'index.html', `<!DOCTYPE html><meta charset="utf-8"><title>Double stops gallery</title>
<style>body{font:14px system-ui;margin:16px;background:#f4efe4}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:16px}
figure{margin:0;background:#fff;border-radius:8px;padding:8px}img{width:100%;display:block}b{display:block;margin:6px 0 2px}</style>
<h1>Double stops gallery</h1><main>${rows.map((r) => `<figure><img src="${r.file}" loading="lazy"><figcaption><b>${esc(r.title)}</b>${esc(r.why)}</figcaption></figure>`).join('')}</main>`)
console.log(`Wrote ${outDir}index.html`)
