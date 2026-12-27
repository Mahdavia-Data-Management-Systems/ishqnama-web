import { describe, expect, it } from "vitest";
import { getTranslationId, htmlLang, isTranslationLang } from "@/lib/translation-map";
import { buildShareText } from "@/lib/share-verse";
import { parseTranslation, plainTranslation } from "@/lib/translation-text";

describe("translation choices", () => {
  it("tells the English rendering from the Roman Urdu", () => {
    expect([getTranslationId("english"), htmlLang("english")]).toEqual([4, "en"]);
    expect([getTranslationId("roman-urdu"), htmlLang("roman-urdu")]).toEqual([1, "ur-Latn"]);
  });

  it("accepts only the languages on offer from a link", () => {
    expect(isTranslationLang("roman-urdu")).toBe(true);
    expect(isTranslationLang("french")).toBe(false);
    expect(isTranslationLang("toString")).toBe(false);
    expect(isTranslationLang(null)).toBe(false);
  });
});

describe("parseTranslation", () => {
  it("splits out honorifics", () => {
    expect(parseTranslation("When Musa<sup>AS</sup> said")).toEqual([
      { text: "When Musa", sup: false },
      { text: "AS", sup: true },
      { text: " said", sup: false },
    ]);
  });

  it("keeps any other tag as text and drops a lone sup tag", () => {
    expect(parseTranslation("a <b>b</b>")).toEqual([{ text: "a <b>b</b>", sup: false }]);
    expect(parseTranslation("LM</sup> said")).toEqual([
      { text: "LM", sup: false },
      { text: " said", sup: false },
    ]);
  });
});

it("writes honorifics in brackets where there is no markup", () => {
  expect(plainTranslation("Musa<sup>AS</sup> said")).toBe("Musa (AS) said");
  const text = buildShareText({
    target: { kind: "chapter", chapter: 2, verse: 54 },
    translation: "Remember when Musa<sup>AS</sup> said",
  });
  expect(text).toContain("Musa (AS) said");
  expect(text).not.toContain("<sup>");
});
