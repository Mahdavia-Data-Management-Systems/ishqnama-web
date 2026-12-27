import Link from "next/link";
import TranslationText from "@/components/scripture/translation-text";
import { highlightHtml } from "@/lib/highlight-html";
import { flattenTakhreej } from "@/lib/tafseer-takhreej";
import { htmlLang, type TranslationLang } from "@/lib/translation-map";
import type { SearchResultDto } from "@/types/api";
import styles from "./search-result-card.module.css";

function trimHtmlAroundQuery(html: string, query: string, contextChars = 80): string {
  if (!query || !html) return html;

  const plainText = html.replace(/<[^>]*>/g, "");
  const idx = plainText.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return html;

  let start = Math.max(0, idx - contextChars);
  let end = Math.min(plainText.length, idx + query.length + contextChars);

  if (start > 0) {
    const ws = plainText.indexOf(" ", start);
    if (ws !== -1 && ws < idx) start = ws + 1;
  }
  if (end < plainText.length) {
    const ws = plainText.lastIndexOf(" ", end);
    if (ws > idx + query.length) end = ws;
  }

  const startTrimmed = start > 0;
  const endTrimmed = end < plainText.length;

  let textPos = 0;
  let result = "";
  const segmentRegex = /(<[^>]*>)|([^<]+)/g;
  let m;
  while ((m = segmentRegex.exec(html)) !== null) {
    const [, tag, text] = m;
    if (tag) {
      if (textPos >= start && textPos <= end) result += tag;
    } else if (text) {
      const segEnd = textPos + text.length;
      if (segEnd > start && textPos < end) {
        const from = Math.max(0, start - textPos);
        const to = Math.min(text.length, end - textPos);
        result += text.slice(from, to);
      }
      textPos += text.length;
    }
  }

  return (startTrimmed ? "\u2026" : "") + result + (endTrimmed ? "\u2026" : "");
}

interface SearchResultCardProps {
  result: SearchResultDto;
  query: string;
  lang: TranslationLang;
  searchScope: string;
}

export default function SearchResultCard({ result, query, lang, searchScope }: SearchResultCardProps) {
  const fontFamily =
    lang === "urdu"
      ? "var(--font-urdu)"
      : lang === "hindi"
        ? "var(--font-hindi)"
        : "var(--font-display)";
  const isRtl = lang === "urdu";
  const langCode = htmlLang(lang);

  const textFragment = encodeURIComponent(query).replace(/-/g, "%2D");
  const showTafseer = searchScope === "both" || searchScope === "tafseer";
  const href = `/quran/${result.chapterNumber}/?verse=${result.verseNumber}&mode=verse&lang=${lang}${showTafseer ? "&tafseer=true" : ""}&highlight=${encodeURIComponent(query)}#:~:text=${textFragment}`;

  return (
    <Link href={href} className={styles.card}>
      <div className={styles.meta}>
        <span className={styles.ref}>
          {result.chapterName} {result.chapterNumber}:{result.verseNumber}
        </span>
      </div>
      <p className={styles.arabic} dir="rtl" lang="ar">
        {result.arabicText}
      </p>
      <hr className="hairline-gold" />
      {result.translationText && (
        <p
          className={styles.translation}
          style={{ fontFamily }}
          dir={isRtl ? "rtl" : undefined}
          lang={langCode}
        >
          <TranslationText
            text={trimHtmlAroundQuery(result.translationText, query)}
            highlightQuery={query}
            markClassName={styles.highlight}
          />
        </p>
      )}
      {result.explanation && (
        <p
          className={styles.explanation}
          style={{ fontFamily }}
          dir={isRtl ? "rtl" : undefined}
          lang={langCode}
          dangerouslySetInnerHTML={{
            // The card is one link, so a cited passage reads as plain prose: no wash, no button, no books.
            __html: highlightHtml(trimHtmlAroundQuery(flattenTakhreej(result.explanation), query), query, styles.highlight),
          }}
        />
      )}
    </Link>
  );
}
