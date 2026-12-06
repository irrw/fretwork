// Keeps src/design.js in step with DESIGN.md's YAML color tokens.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DESIGN_COLORS } from "./design.js";

// Minimal reader for the colors.light / colors.dark blocks of the front matter.
function designMdColors() {
  const text = readFileSync(new URL("../DESIGN.md", import.meta.url), "utf8");
  const front = text.split(/^---$/m)[1];
  const out = {};
  let inColors = false;
  let mode = null;
  for (const line of front.split("\n")) {
    if (/^colors:/.test(line)) { inColors = true; continue; }
    if (inColors && /^\S/.test(line)) break;
    const m = line.match(/^ {2}(\w+):\s*$/);
    if (m) { mode = m[1]; out[mode] = {}; continue; }
    const kv = line.match(/^ {4}([\w-]+):\s*"([^"]+)"/);
    if (kv && mode) out[mode][kv[1]] = kv[2];
  }
  return out;
}

test("design.js colors match DESIGN.md", () => {
  const md = designMdColors();
  for (const mode of ["light", "dark"]) {
    for (const [name, value] of Object.entries(DESIGN_COLORS[mode])) {
      assert.equal(value, md[mode][name], `colors.${mode}.${name}`);
    }
  }
});
