"use client";

import { useRef, useState, useEffect, useCallback, Fragment, useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useFollowReading } from "@/components/audio/use-follow-reading";
import BismillahBlock from "@/components/scripture/bismillah-block";
import AyahBlock from "@/components/scripture/ayah-block";
import AyahMarkerContainer from "@/components/scripture/ayah-marker-container";
import JuzQuarterMark from "@/components/scripture/juz-quarter-mark";
import RukuMark from "@/components/scripture/ruku-mark";
import SajdahMark from "@/components/scripture/sajdah-mark";
import TafseerHtml from "@/components/scripture/tafseer-html";
import PrevNextNav from "@/components/scripture/prev-next-nav";
import ReaderToolbar, { type ReadingMode, type TranslationLang } from "@/components/reader-toolbar";
import BackToTop from "@/components/ui/back-to-top";
import Icon from "@/components/ui/icon";
import IconButton from "@/components/ui/icon-button";
import BookmarkPicker from "@/components/bookmark-picker";
import CreateBookmarkDialog from "@/components/create-bookmark-dialog";
import ShareVerseSheet from "@/components/scripture/share-verse-sheet";
import AddToListSheet from "@/components/lists/add-to-list-sheet";
import { AUDIO_COPY } from "@/config/audio-copy";
import { UNREACHABLE_MESSAGE, WARMING_MESSAGE } from "@/config/readiness-copy";
import { useAudioPlayer } from "@/context/audio-player-context";
import { useReaderSettings } from "@/context/reader-settings-context";
import { useBookmarks } from "@/context/bookmarks-context";
import { useSignInGate } from "@/context/sign-in-prompt-context";
import { useApiReadiness } from "@/lib/api-readiness";
import type { DisplayVerse } from "@/hooks/use-chapter-verses";
import { JUZ_QUARTER_BY_VERSE } from "@/data/juz-quarters";
import { RUKU_BY_ID } from "@/data/rukus";
import { FONT_SIZE_STEPS } from "@/config/reader-config";
import { versePlaylist } from "@/lib/recitation-playlist";
import { recitationById } from "@/config/recitation";
import { localizeNumber } from "@/lib/translation-map";
import { suras } from "@/data/suras";
import TranslationText from "@/components/scripture/translation-text";
import { htmlLang } from "@/lib/translation-map";
import styles from "./quran-reader-client.module.css";

interface Props {
  verses: DisplayVerse[];
  loading: boolean;
  error: string | null;
  retry: () => void;
  lang: TranslationLang;
  onLangChange: (lang: TranslationLang) => void;
  prev: { href: string; name: string } | null;
  next: { href: string; name: string } | null;
}

export default function QuranReaderClient({
  verses,
  loading,
  error,
  retry,
  lang,
  onLangChange,
  prev,
  next,
}: Props) {
  const searchParams = useSearchParams();
  const {
    mode: persistedMode,
    fontScale: persistedFontScale, showTafseer: persistedShowTafseer,
    showTakhreej,
    reciter,
  } = useReaderSettings();
  const { bookmarks, savePosition, addBookmark } = useBookmarks();
  const gateBookmark = useSignInGate("bookmark");
  const gateLists = useSignInGate("lists");
  const readiness = useApiReadiness();
  const pathname = usePathname() ?? "";
  const { play: playClip, current: playing, isCurrent, status: recitationStatus } = useAudioPlayer();
  // While paused (or failed) the current verse stays washed and pressed but offers Play again.
  const recitationPaused = recitationStatus === "paused" || recitationStatus === "failed";

  // The whole page is the queue: tap a verse and the recitation runs to the page's end, basmala
  // included where the page shows one. Chapter 9 has no verse 0, so none is ever asked for.
  const playlist = useMemo(
    () => versePlaylist(
      pathname,
      verses.map((v) => ({ chapter: v.chapterNumber, verse: v.number })),
      pathname,
      recitationById(reciter),
    ),
    [verses, pathname, reciter],
  );
  const handlePlay = useCallback((chapterNum: number, verseNum: number, trigger: HTMLElement) => {
    const index = playlist.clips.findIndex((c) => c.ref?.chapter === chapterNum && c.ref.verse === verseNum);
    if (index >= 0) playClip(playlist, index, trigger);
  }, [playlist, playClip]);
  useFollowReading(playing?.ref);

  const placeholderText =
    readiness === "warming"
      ? WARMING_MESSAGE
      : readiness === "unreachable"
        ? UNREACHABLE_MESSAGE
        : "Loading verses...";

  // Derive chapter info from verses
  const chapters = useMemo(
    () => new Set(verses.map((v) => v.chapterNumber)),
    [verses],
  );
  const isMultiChapter = chapters.size > 1;
  const firstChapter = verses[0]?.chapterNumber ?? 1;

  // Group verses by chapter (preserves order) for continuous mode rendering
  const chapterGroups = useMemo(() => {
    const groups: { chapterNumber: number; bismillah: DisplayVerse | null; verses: DisplayVerse[] }[] = [];
    let current: (typeof groups)[number] | null = null;
    for (const v of verses) {
      if (!current || v.chapterNumber !== current.chapterNumber) {
        current = { chapterNumber: v.chapterNumber, bismillah: null, verses: [] };
        groups.push(current);
      }
      if (v.number === 0) current.bismillah = v;
      else current.verses.push(v);
    }
    return groups;
  }, [verses]);

  // Local page-level state: query param > persisted setting
  const qMode = searchParams.get("mode");
  const qTafseer = searchParams.get("tafseer");
  const [mode, setMode] = useState<ReadingMode>(
    qMode === "verse" || qMode === "continuous" ? qMode : persistedMode,
  );
  const [fontScale, setFontScale] = useState(persistedFontScale);
  const [showTafseer, setShowTafseer] = useState(
    qTafseer === "true" || qTafseer === "false" ? qTafseer === "true" : persistedShowTafseer,
  );

  // Sync from persisted → local when settings sheet changes (skip if query param override is active)
  useEffect(() => {
    if (!searchParams.get("mode")) setMode(persistedMode);
  }, [persistedMode, searchParams]);
  useEffect(() => { setFontScale(persistedFontScale); }, [persistedFontScale]);
  useEffect(() => {
    if (!searchParams.get("tafseer")) setShowTafseer(persistedShowTafseer);
  }, [persistedShowTafseer, searchParams]);

  const [selectedVerse, setSelectedVerse] = useState<{ chapter: number; verse: number } | null>(null);
  const [highlightedSeg, setHighlightedSeg] = useState<number | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const pickerChapterRef = useRef<number>(0);
  const pickerVerseRef = useRef<number>(0);
  const popupExplanationRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Compute which verses have bookmarks — keyed by "chapter-verse" for cross-chapter support
  const bookmarkedVerses = useMemo(
    () =>
      new Set(
        bookmarks
          .filter((b) => b.verseNumber > 0)
          .map((b) => `${b.chapterNumber}-${b.verseNumber}`),
      ),
    [bookmarks],
  );

  // Compute last verse of each ruku — keyed by "chapter-verse"
  const rukuEndVerses = useMemo(() => {
    const contentVerses = verses.filter((v) => v.number !== 0);
    const ends = new Set<string>();
    for (let i = 0; i < contentVerses.length; i++) {
      const next = contentVerses[i + 1];
      if (!next || next.rukuId !== contentVerses[i].rukuId) {
        ends.add(`${contentVerses[i].chapterNumber}-${contentVerses[i].number}`);
      }
    }
    return ends;
  }, [verses]);

  const highlightQuery = searchParams.get("highlight") ?? undefined;

  // Scroll to verse from ?verse= query param
  useEffect(() => {
    const verseParam = searchParams.get("verse");
    if (!verseParam || loading || verses.length === 0) return;
    // For single-chapter, verseParam is just a number; for multi-chapter it could be "chapter-verse"
    const id = verseParam.includes("-")
      ? `verse-${verseParam}`
      : `verse-${firstChapter}-${verseParam}`;
    const el = document.getElementById(id);
    if (el) {
      requestAnimationFrame(() => {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        // Flash highlight then fade out so the user sees which verse was scrolled to
        el.classList.remove(styles.scrollHighlight);
        void el.offsetWidth; // force reflow to restart animation
        el.classList.add(styles.scrollHighlight);
        const onEnd = () => {
          el.classList.remove(styles.scrollHighlight);
          el.removeEventListener("animationend", onEnd);
        };
        el.addEventListener("animationend", onEnd);
      });
    }
  }, [searchParams, loading, verses, firstChapter]);

  // Share sheet: the reader picks whether the link opens from the chapter, juz or ruku
  const [shareTarget, setShareTarget] = useState<{ chapter: number; verse: number } | null>(null);
  const handleShare = useCallback((chapterNum: number, verseNum: number) => {
    setShareTarget({ chapter: chapterNum, verse: verseNum });
  }, []);
  const closeShare = useCallback(() => setShareTarget(null), []);
  const sharedVerse = shareTarget
    ? verses.find((v) => v.chapterNumber === shareTarget.chapter && v.number === shareTarget.verse)
    : undefined;
  const sharedTranslation = sharedVerse?.segments?.map((seg) => seg.text).filter(Boolean).join(" ");

  // "Add to list": the verse starts a group in one of the reader's lists
  const [listTarget, setListTarget] = useState<{ chapter: number; verse: number } | null>(null);
  const handleAddToList = useCallback((chapterNum: number, verseNum: number) => {
    gateLists(() => setListTarget({ chapter: chapterNum, verse: verseNum }));
  }, [gateLists]);
  const closeAddToList = useCallback(() => setListTarget(null), []);

  // Anonymous readers get the sign-in prompt instead of a click that does nothing.
  const handleBookmarkVerse = useCallback((chapterNum: number, verseNum: number) => {
    gateBookmark(() => {
      pickerChapterRef.current = chapterNum;
      pickerVerseRef.current = verseNum;
      setPickerOpen(true);
    });
  }, [gateBookmark]);

  const handlePickerSelect = useCallback((slug: string) => {
    savePosition(slug, pickerChapterRef.current, pickerVerseRef.current);
  }, [savePosition]);

  // The picker hands off to the dialog, so the refs still hold the tapped verse.
  const handleCreateBookmark = useCallback(async (title: string, icon: string) => {
    const created = await addBookmark(title, icon);
    savePosition(created.slug, pickerChapterRef.current, pickerVerseRef.current);
  }, [addBookmark, savePosition]);

  return (
    <>
      <div className="reader-container">
        {loading ? (
          <div className={styles.placeholder}>
            <div className={styles.spinner} />
            <p className={styles.placeholderText}>{placeholderText}</p>
          </div>
        ) : error ? (
          <div className={styles.placeholder}>
            <p className={styles.errorText}>{error}</p>
            <button className={styles.retryButton} onClick={retry}>
              Try again
            </button>
          </div>
        ) : mode === "verse" ? (
          <div className={styles.verses}>
            {verses.map((verse, i) => {
              const showDivider = isMultiChapter && verse.chapterNumber !== verses[i - 1]?.chapterNumber;
              const dividerSura = showDivider
                ? suras.find((s) => s.number === verse.chapterNumber)
                : null;
              const bookmarkKey = `${verse.chapterNumber}-${verse.number}`;

              return (
                <Fragment key={bookmarkKey}>
                  {showDivider && dividerSura && (
                    <div
                      className={styles.chapterDivider}
                      style={
                        verse.chapterNumber !== firstChapter
                          ? { borderTop: "1px solid var(--tint-teal-8)" }
                          : undefined
                      }
                    >
                      <span className={styles.chapterDividerArabic} dir="rtl" lang="ar">
                        {dividerSura.arabicName}
                      </span>
                      <span className={styles.chapterDividerName}>
                        {dividerSura.name}
                      </span>
                    </div>
                  )}
                  {verse.number === 0 ? (
                    <BismillahBlock
                      arabic={verse.arabic}
                      translation={verse.segments?.map((s) => s.text).filter(Boolean).join(" ")}
                      segments={showTafseer ? verse.segments : undefined}
                      showTakhreej={showTakhreej}
                      lang={lang}
                      fontScale={fontScale}
                    />
                  ) : (
                    <AyahBlock
                      chapterNumber={verse.chapterNumber}
                      number={verse.number}
                      arabic={verse.arabic}
                      segments={verse.segments}
                      showTafseer={showTafseer}
                      showTakhreej={showTakhreej}
                      activeLang={lang}
                      fontScale={fontScale}
                      isBookmarked={bookmarkedVerses.has(bookmarkKey)}
                      isRukuEnd={rukuEndVerses.has(bookmarkKey)}
                      hasSajdah={verse.hasSajdah}
                      rukuId={verse.rukuId}
                      rukuInfo={RUKU_BY_ID.get(verse.rukuId)}
                      juzQuarter={JUZ_QUARTER_BY_VERSE.get(bookmarkKey)}
                      onToggleBookmark={() => handleBookmarkVerse(verse.chapterNumber, verse.number)}
                      onShare={() => handleShare(verse.chapterNumber, verse.number)}
                      onAddToList={() => handleAddToList(verse.chapterNumber, verse.number)}
                      onPlay={(trigger) => handlePlay(verse.chapterNumber, verse.number, trigger)}
                      isReading={isCurrent({ chapter: verse.chapterNumber, verse: verse.number })}
                      isPaused={recitationPaused}
                      highlightQuery={highlightQuery}
                    />
                  )}
                </Fragment>
              );
            })}
          </div>
        ) : (
          <div className={styles.continuous}>
            {chapterGroups.map((group, gi) => {
              const dividerSura = isMultiChapter
                ? suras.find((s) => s.number === group.chapterNumber)
                : null;
              return (
                <Fragment key={group.chapterNumber}>
                  {dividerSura && (
                    <div
                      className={styles.chapterDivider}
                      style={
                        gi > 0
                          ? { borderTop: "1px solid var(--tint-teal-8)" }
                          : undefined
                      }
                    >
                      <span className={styles.chapterDividerArabic} dir="rtl" lang="ar">
                        {dividerSura.arabicName}
                      </span>
                      <span className={styles.chapterDividerName}>
                        {dividerSura.name}
                      </span>
                    </div>
                  )}
                  {group.bismillah && (
                    <BismillahBlock
                      arabic={group.bismillah.arabic}
                      lang={lang}
                      fontScale={fontScale}
                      onClick={() => {
                        const cur = selectedVerse;
                        setSelectedVerse(
                          cur?.chapter === group.chapterNumber && cur.verse === 0
                            ? null
                            : { chapter: group.chapterNumber, verse: 0 },
                        );
                        setHighlightedSeg(null);
                      }}
                    />
                  )}
                  <div
                    className={styles.continuousArabic}
                    dir="rtl"
                    lang="ar"
                    style={{ fontSize: `${Math.max(1.625, 1.75 * ((FONT_SIZE_STEPS[fontScale] ?? 100) / 100))}rem` }}
                  >
                    {group.verses.map((verse) => {
                      const verseKey = `${verse.chapterNumber}-${verse.number}`;
                      return (
                        <span
                          key={verseKey}
                          id={`verse-${verseKey}`}
                          className={`${styles.verseSpan} ${
                            selectedVerse?.chapter === verse.chapterNumber && selectedVerse.verse === verse.number
                              ? styles.verseSelected
                              : ""
                          } ${isCurrent({ chapter: verse.chapterNumber, verse: verse.number }) ? styles.verseReading : ""}`}
                          onClick={() => {
                            const cur = selectedVerse;
                            setSelectedVerse(
                              cur?.chapter === verse.chapterNumber && cur.verse === verse.number
                                ? null
                                : { chapter: verse.chapterNumber, verse: verse.number },
                            );
                            setHighlightedSeg(null);
                          }}
                        >
                          <span className={verse.hasSajdah ? styles.sajdahUnderline : undefined}>
                            {verse.arabic}
                          </span>
                          <span className={styles.separator}>
                            {verse.chapterNumber === 1 && verse.number === 6 ? "\u00A0" : <>{" "}&#1757;{" "}</>}
                            <span className={styles.separatorNumber}>{localizeNumber(verse.number, lang)}</span>
                          </span>
                          <AyahMarkerContainer variant="floated">
                            {verse.hasSajdah && <SajdahMark />}
                            {rukuEndVerses.has(verseKey) && (() => {
                              const ri = RUKU_BY_ID.get(verse.rukuId);
                              return (
                                <RukuMark
                                  rukuId={verse.rukuId}
                                  rankInChapter={ri?.rankInChapter}
                                  rankInJuz={ri?.rankInJuz}
                                  verseCount={ri?.verseCount}
                                  lang={lang}
                                  fontScale={fontScale}
                                />
                              );
                            })()}
                            {JUZ_QUARTER_BY_VERSE.has(verseKey) && (
                              <JuzQuarterMark quarter={JUZ_QUARTER_BY_VERSE.get(verseKey)!} />
                            )}
                          </AyahMarkerContainer>
                        </span>
                      );
                    })}
                  </div>
                </Fragment>
              );
            })}
          </div>
        )}

        <PrevNextNav prev={prev} next={next} />
      </div>

      {mode !== "verse" && selectedVerse != null && (() => {
        const verse = verses.find(
          (v) => v.chapterNumber === selectedVerse.chapter && v.number === selectedVerse.verse,
        );
        if (!verse) return null;
        const translation = verse.segments
          ? verse.segments.map((s) => s.text).filter(Boolean).join(" ")
          : undefined;
        const isRtl = lang === "urdu";
        const langCode = htmlLang(lang);
        const scale = (FONT_SIZE_STEPS[fontScale] ?? 100) / 100;
        const translationSize = Math.max(1.1875, 1.5 * scale);
        const tafseerSize = Math.max(1, 1.125 * scale);
        const translationFontFamily =
          lang === "urdu" ? "var(--font-urdu)"
            : lang === "hindi" ? "var(--font-hindi)"
              : "var(--font-display)";
        const hasExplanations = showTafseer && verse.segments?.some((s) => s.explanation);
        const popupRef = verse.number === 0
          ? `${selectedVerse.chapter}`
          : `${selectedVerse.chapter}:${verse.number}`;
        const bookmarkKey = `${selectedVerse.chapter}-${verse.number}`;
        return (
          <div className={styles.versePopup}>
            <div className={styles.popupHeader}>
              <span className={styles.popupRef}>{popupRef}</span>
              <div className={styles.popupActions}>
                {(() => {
                  // Verse 0 too (the bismillah entry), except chapter 9's, which has none.
                  const reading = isCurrent({ chapter: selectedVerse.chapter, verse: verse.number });
                  const showPause = reading && !recitationPaused;
                  return (
                    <button
                      type="button"
                      className={styles.popupPlay}
                      aria-label={showPause ? AUDIO_COPY.pause : AUDIO_COPY.playRecitation}
                      aria-pressed={reading}
                      onClick={(e) => handlePlay(selectedVerse.chapter, verse.number, e.currentTarget)}
                    >
                      <Icon name={showPause ? "pause" : "play"} size={18} />
                    </button>
                  );
                })()}
                <IconButton
                  icon={bookmarkedVerses.has(bookmarkKey) ? "bookmarkFilled" : "bookmark"}
                  label="Save to bookmark"
                  size="sm"
                  filled={bookmarkedVerses.has(bookmarkKey)}
                  onClick={() => handleBookmarkVerse(selectedVerse.chapter, verse.number)}
                />
                <IconButton
                  icon="share"
                  label="Share verse"
                  size="sm"
                  onClick={() => handleShare(selectedVerse.chapter, verse.number)}
                />
                {verse.number > 0 && (
                  <IconButton
                    icon="listPlus"
                    label="Add to list"
                    size="sm"
                    onClick={() => handleAddToList(selectedVerse.chapter, verse.number)}
                  />
                )}
                <IconButton
                  icon="close"
                  label="Close"
                  size="sm"
                  onClick={() => setSelectedVerse(null)}
                />
              </div>
            </div>
            <hr className="hairline-gold" />
            {translation && (
              <div
                className={styles.popupTranslation}
                dir={isRtl ? "rtl" : "ltr"}
                lang={langCode}
                style={{
                  fontSize: `${translationSize}rem`,
                  fontFamily: translationFontFamily,
                  lineHeight: isRtl ? "var(--leading-urdu)" : undefined,
                }}
              >
                {showTafseer && verse.segments
                  ? verse.segments.map((seg, i) =>
                      seg.text ? (
                        <span
                          key={i}
                          className={`${styles.popupSegSpan} ${highlightedSeg === i ? styles.popupSegHighlight : ""}`}
                          onClick={() => {
                            const next = highlightedSeg === i ? null : i;
                            setHighlightedSeg(next);
                            if (next != null) {
                              popupExplanationRefs.current[next]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                            }
                          }}
                        >
                          <TranslationText text={seg.text} />
                          {seg.explanation && <sup className={styles.popupSegRef}>{i + 1}</sup>}
                          {" "}
                        </span>
                      ) : null,
                    )
                  : <TranslationText text={translation} />}
              </div>
            )}
            {hasExplanations && (
              <div
                className={styles.popupTafseer}
                dir={isRtl ? "rtl" : "ltr"}
                lang={langCode}
                style={{
                  fontFamily: translationFontFamily,
                  lineHeight: isRtl ? "var(--leading-urdu)" : undefined,
                }}
              >
                {verse.segments!.map((seg, i) =>
                  seg.explanation ? (
                    <div
                      key={i}
                      ref={(el) => { popupExplanationRefs.current[i] = el; }}
                      className={`${styles.popupTafseerItem} ${isRtl ? styles.popupTafseerRtl : ""} ${highlightedSeg === i ? styles.popupSegHighlight : ""}`}
                      style={{ cursor: "pointer", fontSize: `${tafseerSize}rem` }}
                      onClick={() => setHighlightedSeg(highlightedSeg === i ? null : i)}
                    >
                      <sup className={styles.popupSegRef}>{i + 1}</sup>{" "}
                      <TafseerHtml html={seg.explanation} takhreej={seg.takhreej} showTakhreej={showTakhreej} />
                    </div>
                  ) : null,
                )}
              </div>
            )}
          </div>
        );
      })()}

      {shareTarget && (
        <ShareVerseSheet
          isOpen
          onClose={closeShare}
          chapter={shareTarget.chapter}
          verse={shareTarget.verse}
          translation={sharedTranslation}
          ruku={sharedVerse ? RUKU_BY_ID.get(sharedVerse.rukuId) : undefined}
        />
      )}

      {listTarget && (
        <AddToListSheet chapter={listTarget.chapter} verse={listTarget.verse} onClose={closeAddToList} />
      )}

      <BookmarkPicker
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        bookmarks={bookmarks}
        onSelect={handlePickerSelect}
        onCreateNew={() => setCreateOpen(true)}
      />

      <CreateBookmarkDialog
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreateBookmark}
      />

      <ReaderToolbar
        prev={prev}
        next={next}
        mode={mode}
        onModeChange={(m) => { setMode(m); setSelectedVerse(null); }}
        lang={lang}
        onLangChange={onLangChange}
        fontScale={fontScale}
        onFontScaleChange={setFontScale}
      />

      {/* Under an open verse popup (z-index 101), which covers the corner while it is up */}
      <BackToTop />
    </>
  );
}
