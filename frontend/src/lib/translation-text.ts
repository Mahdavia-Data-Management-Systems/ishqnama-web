/**
 * A translation line is plain text apart from `<sup>…</sup>`, which the English rendering puts
 * round honorifics ("Musa<sup>AS</sup>"). Nothing else is markup: any other tag stays as text.
 */
export interface TranslationRun {
  text: string;
  sup: boolean;
}

/** Splits a translation at its `<sup>` tags. A tag whose partner was trimmed away is dropped. */
export function parseTranslation(text: string): TranslationRun[] {
  const runs: TranslationRun[] = [];
  let sup = false;
  for (const part of text.split(/(<\/?sup>)/)) {
    if (part === "<sup>") sup = true;
    else if (part === "</sup>") sup = false;
    else if (part) runs.push({ text: part, sup });
  }
  return runs;
}

/** The translation for places that hold no markup, such as a shared message: "Musa (AS)". */
export function plainTranslation(text: string): string {
  return parseTranslation(text)
    .map((run) => (run.sup ? ` (${run.text})` : run.text))
    .join("");
}
