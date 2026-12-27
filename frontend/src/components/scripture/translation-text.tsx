import { Fragment } from "react";
import { escapeRegExp } from "@/lib/highlight-html";
import { parseTranslation } from "@/lib/translation-text";

interface TranslationTextProps {
  text: string;
  /** Search text to mark wherever it appears. */
  highlightQuery?: string;
  markClassName?: string;
}

function highlight(text: string, query: string | undefined, markClassName: string | undefined) {
  if (!query) return text;
  return text.split(new RegExp(`(${escapeRegExp(query)})`, "gi")).map((part, i) =>
    i % 2 === 1 ? <mark key={i} className={markClassName}>{part}</mark> : part,
  );
}

/** A translation line, with its honorifics raised. Rendered as text, never as HTML. */
export default function TranslationText({ text, highlightQuery, markClassName }: TranslationTextProps) {
  return parseTranslation(text).map((run, i) => {
    const content = highlight(run.text, highlightQuery, markClassName);
    return run.sup ? <sup key={i}>{content}</sup> : <Fragment key={i}>{content}</Fragment>;
  });
}
