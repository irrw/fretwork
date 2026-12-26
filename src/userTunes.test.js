// Added tunes: reading a picked .abc file and saving it. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import abcjs from "abcjs";
import { splitAbc, readAbcFile, mergeTunes, loadUserTunes, saveUserTunes, addedMessage, USER_TUNES_KEY } from "./userTunes.js";

const soldiersJoy = fs.readFileSync(new URL("./tunes/soldiers-joy.abc", import.meta.url), "utf8");
const memStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};

const TWO = `%abc-2.1
L:1/8
X:1
T:Tune One
M:4/4
K:G
GABc d2B2|
X:2
T:Tune Two
R:Jig
M:6/8
K:Ador
A2B c2d|
`;

test("a file with several tunes splits at each X: line, keeping the file header", () => {
  const parts = splitAbc(TWO);
  assert.equal(parts.length, 2);
  assert.ok(parts[0].startsWith("%abc-2.1\nL:1/8\nX:1"));
  assert.ok(parts[1].includes("T:Tune Two") && !parts[1].includes("Tune One"));
});

test("a file with no X: line is one tune; Windows line endings and a BOM are fine", () => {
  assert.equal(splitAbc("\uFEFFT:Bare\r\nK:D\r\nDEFG|\r\n").length, 1);
  assert.equal(splitAbc("   \n").length, 0);
});

test("reading a file keeps playable tunes and labels them like the bundled list", () => {
  const { tunes, skipped } = readAbcFile(abcjs, TWO);
  assert.equal(skipped, 0);
  assert.deepEqual(tunes.map((t) => t.title), ["Tune One", "Tune Two"]);
  assert.equal(tunes[0].note, "G major");
  assert.equal(tunes[1].note, "A Dorian · jig");
  const sj = readAbcFile(abcjs, soldiersJoy).tunes[0];
  assert.equal(sj.note, "D major · reel");
});

test("text that isn't a tune is skipped, not added", () => {
  assert.deepEqual(readAbcFile(abcjs, "Hello, this is a shopping list.").tunes, []);
  assert.equal(readAbcFile(abcjs, "K:D\nDEFG|").tunes[0].title, "Untitled tune");
  const mixed = readAbcFile(abcjs, TWO + "X:3\nT:Empty\nK:C\n");
  assert.equal(mixed.tunes.length, 2);
  assert.equal(mixed.skipped, 1);
});

test("adding the same tune twice keeps one copy", () => {
  const { tunes } = readAbcFile(abcjs, TWO);
  const first = mergeTunes([], tunes);
  assert.equal(first.fresh.length, 2);
  const again = mergeTunes(first.list, readAbcFile(abcjs, TWO).tunes);
  assert.equal(again.fresh.length, 0);
  assert.equal(again.list.length, 2);
});

test("added tunes save and load; bad or missing storage gives an empty list", () => {
  const s = memStorage();
  const { tunes } = readAbcFile(abcjs, TWO);
  assert.equal(saveUserTunes(s, tunes), true);
  assert.deepEqual(loadUserTunes(s), tunes);
  s.setItem(USER_TUNES_KEY, "{not json");
  assert.deepEqual(loadUserTunes(s), []);
  assert.deepEqual(loadUserTunes(null), []);
  assert.equal(saveUserTunes({ setItem: () => { throw new Error("full"); } }, tunes), false);
});

test("the message says what happened", () => {
  const t = { title: "Salt Creek" };
  assert.equal(addedMessage({ fresh: [t], duplicates: 0, skipped: 0 }), "Added Salt Creek.");
  assert.equal(addedMessage({ fresh: [t, t], duplicates: 0, skipped: 1, fileName: "a.abc" }), "Added 2 tunes from a.abc. Skipped 1 that couldn't be read.");
  assert.equal(addedMessage({ fresh: [], duplicates: 1, skipped: 0 }), "That tune is already here.");
  assert.equal(addedMessage({ fresh: [], duplicates: 1, skipped: 1 }), "That tune is already here.");
  assert.equal(addedMessage({ fresh: [], duplicates: 0, skipped: 0, fileName: "x.pdf" }), "Couldn't find a tune to play in x.pdf. Is it ABC?");
});
