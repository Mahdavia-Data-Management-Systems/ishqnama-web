/** The reader's translation choices: the Urdu book in three scripts, and its English rendering. */
export type TranslationLang = "english" | "roman-urdu" | "hindi" | "urdu";

const LANG_TO_ID: Record<TranslationLang, number> = {
  "roman-urdu": 1,
  urdu: 2,
  hindi: 3,
  english: 4,
};

/** Roman Urdu is Urdu in Latin letters, so it is tagged "ur" with its script. */
const HTML_LANG: Record<TranslationLang, string> = {
  english: "en",
  "roman-urdu": "ur-Latn",
  hindi: "hi",
  urdu: "ur",
};

/** The language choices in the order every control shows them. */
export const TRANSLATION_LANG_OPTIONS: { label: string; value: TranslationLang; shortLabel: string; ariaLabel: string }[] = [
  { label: "English", value: "english", shortLabel: "En", ariaLabel: "English" },
  { label: "Urdu", value: "roman-urdu", shortLabel: "Ur", ariaLabel: "Roman Urdu" },
  { label: "उर्दू", value: "hindi", shortLabel: "उ", ariaLabel: "उर्दू" },
  { label: "اردو", value: "urdu", shortLabel: "ار", ariaLabel: "اردو" },
];

export function isTranslationLang(value: string | null | undefined): value is TranslationLang {
  return value != null && Object.hasOwn(LANG_TO_ID, value);
}

/** The `lang` attribute for text in this translation. */
export function htmlLang(lang: TranslationLang): string {
  return HTML_LANG[lang];
}

export function getTranslationId(lang: TranslationLang): number {
  return LANG_TO_ID[lang];
}

const EASTERN_ARABIC = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
const DEVANAGARI = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"];

export function localizeNumber(n: number, lang: TranslationLang): string {
  const s = String(n);
  if (lang === "urdu") return s.replace(/\d/g, (d) => EASTERN_ARABIC[+d]);
  if (lang === "hindi") return s.replace(/\d/g, (d) => DEVANAGARI[+d]);
  return s;
}
