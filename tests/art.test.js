import test from "node:test";
import assert from "node:assert/strict";
import { hasArt, renderArt } from "../js/art.js";
import { THEME_NAMES, getTheme, renderWorldSvg } from "../js/worlds.js";

test("hasArt recognizes built-in storybook illustrations and falls back cleanly for unmapped symbols", () => {
  assert.equal(hasArt("🐞"), true);
  assert.equal(hasArt("🌻"), true);
  assert.equal(hasArt("🐐"), true);
  assert.equal(hasArt("🦖"), false);

  const svg = renderArt("🐞", { size: "card" });
  assert.ok(svg.includes("<svg"));

  const fallback = renderArt("🦖", { size: "card" });
  assert.ok(fallback.includes("art-medallion"));
  assert.ok(fallback.includes("🦖"));
});

test("renderArt escapes unsafe HTML in fallback text", () => {
  const out = renderArt('<script>alert(1)</script>');
  assert.equal(out.includes("<script>"), false);
  assert.ok(out.includes("&lt;script&gt;"));
});

test("worlds supports all 10 kid-friendly themes and falls back to meadow", () => {
  assert.deepEqual(THEME_NAMES, [
    "meadow", "ocean", "space", "city", "snow",
    "jungle", "farm", "castle", "tracks", "night"
  ]);
  for (const name of THEME_NAMES) {
    const theme = getTheme(name);
    assert.ok(theme.sky && theme.pop);
    const svg = renderWorldSvg(name);
    assert.ok(svg.includes("<svg"));
  }
  assert.equal(getTheme("unknown-theme").name, "meadow");
});
