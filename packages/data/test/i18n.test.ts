import { test } from "node:test";
import assert from "node:assert/strict";
import { detectLang, translate, TRANSLATED_KEYS, setUiLang, t, formatWhen } from "../src/index";

test("detectLang picks nl/fr/en with English fallback", () => {
  assert.equal(detectLang("nl-BE"), "nl");
  assert.equal(detectLang(["de-DE", "fr-BE"]), "fr");
  assert.equal(detectLang(["de-DE"]), "en");
  assert.equal(detectLang(undefined), "en");
});

test("translate falls back to English and fills placeholders", () => {
  assert.equal(translate("nl", "Share"), "Delen");
  assert.equal(translate("fr", "Share"), "Partager");
  assert.equal(translate("fr", "Not in the dictionary"), "Not in the dictionary");
  assert.equal(translate("nl", "flight {n}", { n: 3 }), "vlucht 3");
});

test("every translation keeps the same placeholders", () => {
  for (const key of TRANSLATED_KEYS) {
    const vars = (key.match(/\{\w+\}/g) ?? []).sort().join();
    for (const lang of ["nl", "fr"] as const) {
      const out = translate(lang, key);
      assert.ok(out.length > 0, key);
      assert.equal((out.match(/\{\w+\}/g) ?? []).sort().join(), vars, lang + ": " + key);
    }
  }
});

test("global t and dates follow the UI language", () => {
  setUiLang("fr");
  assert.equal(t("Close"), "Fermer");
  assert.match(formatWhen({ net: "2026-12-20T00:00:00Z", netPrecision: "DAY" }), /déc/);
  setUiLang("en");
  assert.equal(t("Close"), "Close");
});
