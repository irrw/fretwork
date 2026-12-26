// Tunes the player adds from an .abc file (Playback mode). A web app can't
// keep files in a folder of its own on the phone, so each added tune's ABC
// text is saved in the browser's storage (localStorage): it survives reloads,
// works offline, and stays on this device. Pure functions; storage and abcjs
// are passed in, so tests can run them in Node.
import { parseTune } from "./tunes.js";

export const USER_TUNES_KEY = "fretwork.tunes.v1";
// An .abc file is plain text; anything bigger than this isn't a tune file.
export const MAX_FILE_BYTES = 256 * 1024;
const MAX_TUNES_PER_FILE = 50;

// Short, stable id from the tune's text, so adding the same tune twice is a no-op.
function hashId(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return "user-" + h.toString(36);
}

// "D major · reel", "A Mixolydian · hornpipe": the same shape as the bundled list.
function noteFor(key, rhythm) {
  const scale = key.scaleName === "Major" || key.scaleName === "Minor" ? key.scaleName.toLowerCase() : key.scaleName;
  const r = (rhythm || "").trim().toLowerCase();
  return `${key.root} ${scale}` + (r ? ` · ${r}` : "");
}

/**
 * Split one file's text into its tunes. A file can hold several tunes, each
 * starting at an X: line; lines before the first X: are a file header that
 * applies to all of them. A file with no X: line is read as a single tune.
 * Returns the ABC text of each tune.
 */
export function splitAbc(text) {
  const src = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const starts = [...src.matchAll(/^X:.*$/gm)].map((m) => m.index);
  if (starts.length === 0) return src.trim() ? ["X:1\n" + src.trim() + "\n"] : [];
  const header = src.slice(0, starts[0]).trim();
  return starts.map((s, i) => {
    const body = src.slice(s, starts[i + 1] ?? src.length).trim();
    return (header ? header + "\n" : "") + body + "\n";
  });
}

/**
 * Read a picked file's text. Every tune that abcjs can read and that has
 * notes is kept; the rest are counted as skipped.
 * Returns { tunes: [{ id, title, note, abc }], skipped }.
 */
export function readAbcFile(abcjs, text) {
  const parts = splitAbc(text).slice(0, MAX_TUNES_PER_FILE);
  const tunes = [];
  let skipped = 0;
  for (const abc of parts) {
    // Every ABC tune has a K: (key) line; plain text that happens to contain
    // note letters doesn't.
    if (!/^K:/m.test(abc)) {
      skipped++;
      continue;
    }
    try {
      const t = parseTune(abcjs, abc);
      if (t.events.length === 0 || t.totalTicks <= 0 || t.key.rootIdx < 0) {
        skipped++;
        continue;
      }
      const rhythm = /^R:(.*)$/m.exec(abc)?.[1];
      const title = /^T:/m.test(abc) ? t.title.trim() : "Untitled tune";
      tunes.push({ id: hashId(abc), title, note: noteFor(t.key, rhythm), abc });
    } catch {
      skipped++;
    }
  }
  return { tunes, skipped };
}

// Add tunes to the list, skipping ones already in it (same text).
export function mergeTunes(list, added) {
  const have = new Set(list.map((t) => t.id));
  const fresh = added.filter((t) => !have.has(t.id) && have.add(t.id));
  return { list: [...list, ...fresh], fresh };
}

export function loadUserTunes(storage) {
  try {
    const list = JSON.parse(storage?.getItem(USER_TUNES_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((t) => t && t.id && t.abc && t.title) : [];
  } catch {
    return [];
  }
}

// Returns false if storage is unavailable or full.
export function saveUserTunes(storage, list) {
  try {
    storage.setItem(USER_TUNES_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

// What to tell the player after a pick, in a player's words.
export function addedMessage({ fresh, duplicates, skipped, fileName }) {
  const n = fresh.length;
  if (n === 0 && duplicates > 0) return duplicates === 1 ? "That tune is already here." : "Those tunes are already here.";
  if (n === 0) return `Couldn't find a tune to play in ${fileName || "that file"}. Is it ABC?`;
  let msg = n === 1 ? `Added ${fresh[0].title}.` : `Added ${n} tunes from ${fileName || "the file"}.`;
  if (skipped > 0) msg += ` Skipped ${skipped} that couldn't be read.`;
  return msg;
}
