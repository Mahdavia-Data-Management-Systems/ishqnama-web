import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import SearchResultCard from "@/components/search-result-card";
import AyahBlock from "@/components/scripture/ayah-block";
import BismillahBlock from "@/components/scripture/bismillah-block";
import TranslationText from "@/components/scripture/translation-text";

afterEach(cleanup);

const TEXT = "Remember when Musa<sup>AS</sup> said to his people";
const sups = (root: HTMLElement) => [...root.querySelectorAll("sup")].map((s) => s.textContent);

describe("TranslationText", () => {
  it("raises honorifics and never renders other markup", () => {
    const { container } = render(<TranslationText text={`${TEXT} <img src="x">`} />);
    expect(sups(container)).toEqual(["AS"]);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain('<img src="x">');
  });

  it("marks search text on either side of an honorific", () => {
    const { container } = render(<TranslationText text={TEXT} highlightQuery="musa" markClassName="hit" />);
    expect([...container.querySelectorAll("mark.hit")].map((m) => m.textContent)).toEqual(["Musa"]);
    expect(sups(container)).toEqual(["AS"]);
  });
});

describe("where a translation is shown", () => {
  it.each([false, true])("raises honorifics in a verse, tafseer shown: %s", (showTafseer) => {
    const { container } = render(
      <AyahBlock
        chapterNumber={2}
        number={54}
        arabic="وَإِذْ"
        activeLang="english"
        segments={[{ text: TEXT }]}
        showTafseer={showTafseer}
      />,
    );
    expect(sups(container)).toEqual(["AS"]);
    expect(container.textContent).not.toContain("<sup>");
  });

  it("raises them in the bismillah block and tags Roman Urdu as Urdu in Latin letters", () => {
    const { container } = render(<BismillahBlock translation={TEXT} lang="roman-urdu" />);
    expect(sups(container)).toEqual(["AS"]);
    expect(container.querySelector('[lang="ur-Latn"]')).not.toBeNull();
  });

  it("raises them in a trimmed search result", () => {
    const long = `${"word ".repeat(40)}${TEXT} ${"word ".repeat(40)}`;
    const { container } = render(
      <SearchResultCard
        result={{ chapterNumber: 2, chapterName: "al-Baqarah", verseNumber: 54, arabicText: "و", translationText: long }}
        query="people"
        lang="english"
        searchScope="both"
      />,
    );
    expect(sups(container)).toEqual(["AS"]);
    expect(container.querySelector("mark")?.textContent).toBe("people");
    expect(container.textContent).not.toMatch(/<\/?sup>/);
  });
});
