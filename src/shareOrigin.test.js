import { test } from "node:test";
import assert from "node:assert/strict";
import { shareOrigin, CANONICAL_ORIGIN } from "./shareOrigin.js";

const loc = (origin) => ({ origin, host: new URL(origin).host });

test("the old Vercel domain shares the new domain", () => {
  assert.equal(shareOrigin(loc("https://fretwork-pi.vercel.app")), CANONICAL_ORIGIN);
});
test("the new domain shares itself", () => {
  assert.equal(shareOrigin(loc("https://fretwork.reyna.studio")), CANONICAL_ORIGIN);
});
test("previews and localhost share themselves", () => {
  const preview = "https://fretwork-git-some-branch-irrw.vercel.app";
  assert.equal(shareOrigin(loc(preview)), preview);
  assert.equal(shareOrigin(loc("http://localhost:5173")), "http://localhost:5173");
});
