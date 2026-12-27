import { test } from "node:test";
import assert from "node:assert/strict";
import { isAuthorized, isPublicPath, passwordFromHeader } from "../lib/auth.ts";

const basic = (s: string) => "Basic " + Buffer.from(s, "utf8").toString("base64");

test("accepts the right password with any username", () => {
  assert.equal(isAuthorized(basic("me:secret"), "secret"), true);
  assert.equal(isAuthorized(basic(":secret"), "secret"), true);
});

test("rejects wrong, missing or malformed credentials without throwing", () => {
  assert.equal(isAuthorized(basic("me:nope"), "secret"), false);
  assert.equal(isAuthorized(null, "secret"), false);
  assert.equal(isAuthorized("Basic !!!", "secret"), false);
  assert.equal(isAuthorized("Bearer x", "secret"), false);
  assert.equal(isAuthorized(basic("no-colon"), "secret"), false);
});

test("UTF-8 passwords work", () => {
  assert.equal(passwordFromHeader(basic("me:pässwörd£")), "pässwörd£");
  assert.equal(isAuthorized(basic("me:pässwörd£"), "pässwörd£"), true);
});

test("only exact public paths skip the password", () => {
  assert.equal(isPublicPath("/icon.svg"), true);
  assert.equal(isPublicPath("/manifest.webmanifest"), true);
  assert.equal(isPublicPath("/_next/static/chunk.js"), true);
  assert.equal(isPublicPath("/"), false);
  assert.equal(isPublicPath("/icon.svgx"), false);
  assert.equal(isPublicPath("/manifest.webmanifest/x"), false);
  assert.equal(isPublicPath("/_next/data/x"), false);
});

test("scheme name is case-insensitive", () => {
  assert.equal(isAuthorized("basic " + Buffer.from("me:secret").toString("base64"), "secret"), true);
});

test("safeEqual handles different lengths and prefixes", async () => {
  const { safeEqual } = await import("../lib/auth.ts");
  assert.equal(safeEqual("abc", "abc"), true);
  assert.equal(safeEqual("abc", "abcd"), false);
  assert.equal(safeEqual("abcd", "abc"), false);
  assert.equal(safeEqual("", "a"), false);
  assert.equal(safeEqual("abc", "abd"), false);
});
