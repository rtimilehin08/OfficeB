import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { SECTIONS } from "../lib/sections.ts";

test("every section has a page and a unique link", () => {
  const hrefs = SECTIONS.map((s) => s.href);
  assert.equal(new Set(hrefs).size, hrefs.length);
  for (const s of SECTIONS) {
    const file = s.href === "/" ? "app/page.tsx" : `app${s.href}/page.tsx`;
    assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), `missing ${file}`);
  }
});

test("phone tab bar fits: four main sections plus More", () => {
  assert.equal(SECTIONS.filter((s) => s.primary).length, 4);
});

test("sections not ready yet list what they will show", () => {
  for (const s of SECTIONS.filter((x) => !x.ready)) assert.ok(s.plans.length > 0, s.label);
});
