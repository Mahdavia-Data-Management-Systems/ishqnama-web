import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ListView from "@/app/lists/view/list-view";
import ListsProvider from "@/context/lists-context";
import SignInPromptProvider from "@/context/sign-in-prompt-context";
import { LISTS_COPY } from "@/config/lists-copy";
import { SIGN_IN_COPY } from "@/config/sign-in-copy";
import { ApiError } from "@/lib/api-client";
import { clearArabicVersesCache } from "@/hooks/use-arabic-verses";
import {
  copyList,
  getChapterArabic,
  getFavorites,
  getMyLists,
  getPublishedList,
  saveListFavorite,
} from "@/lib/lists-api";
import type { ArabicVerseDto, VerseListDto } from "@/types/lists";

const msal = vi.hoisted(() => ({ authed: false }));
const query = vi.hoisted(() => ({ id: "k3Jd9QxP2mWa" }));
const router = vi.hoisted(() => ({ push: vi.fn() }));
const audio = vi.hoisted(() => ({
  play: vi.fn(),
  status: "closed" as string,
  playlist: null as { id: string } | null,
  index: null as number | null,
  current: null as { ref?: { chapter: number; verse: number } } | null,
}));
vi.mock("@/context/audio-player-context", () => ({
  useAudioPlayer: () => ({
    status: audio.status,
    playlist: audio.playlist,
    index: audio.index,
    current: audio.current,
    play: audio.play,
    isCurrent: () => false,
  }),
}));

vi.mock("@azure/msal-react", () => ({
  useIsAuthenticated: () => msal.authed,
  useMsal: () => ({ instance: { loginRedirect: vi.fn().mockResolvedValue(undefined) }, inProgress: "none" }),
}));
vi.mock("@azure/msal-browser", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@azure/msal-browser")>()),
  InteractionStatus: { None: "none" },
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(`id=${query.id}`),
  useRouter: () => router,
}));
vi.mock("@/context/reader-settings-context", () => ({
  useReaderSettings: () => ({ lang: "english", fontScale: 2 }),
}));
vi.mock("@/config/featured-lists", () => ({
  FEATURED_LIST_IDS: ["fEatured0001", "byAdmin00001"],
  ADMIN_LIST_IDS: new Set(["byAdmin00001"]),
}));
vi.mock("@/lib/lists-api", () => ({
  getPublishedList: vi.fn(),
  getChapterArabic: vi.fn(),
  getMyLists: vi.fn(),
  getFavorites: vi.fn(),
  saveListFavorite: vi.fn(),
  deleteFavorite: vi.fn(),
  createList: vi.fn(),
  copyList: vi.fn(),
  appendListGroup: vi.fn(),
}));

function verses(from: number, to: number): ArabicVerseDto[] {
  return Array.from({ length: to - from + 1 }, (_, i) => ({
    verseNumber: from + i,
    arabicText: `آية ${from + i}`,
    hasSajdah: false,
  }));
}

function list(overrides: Partial<VerseListDto> = {}): VerseListDto {
  return {
    id: "k3Jd9QxP2mWa",
    title: "Verses to memorise",
    description: "Short passages",
    ownerName: "Noor Mahdi",
    status: "published",
    isMine: false,
    groups: [
      { id: "g001", chapter: 112, fromVerse: 1, toVerse: 4, caption: "Al-Ikhlas" },
      { id: "g002", chapter: 2, fromVerse: 1, toVerse: 20, caption: null },
    ],
    createdAt: "",
    updatedAt: "",
    publishedAt: "",
    ...overrides,
  };
}

function renderPage() {
  return render(
    <SignInPromptProvider>
      <ListsProvider>
        <ListView />
      </ListsProvider>
    </SignInPromptProvider>,
  );
}

/** The confirmation's own Make a copy button, which shares its name with the one in the page's header. */
function confirmCopy() {
  const dialog = screen.getByRole("heading", { name: LISTS_COPY.copyTitle }).parentElement!.parentElement!;
  fireEvent.click(within(dialog).getByRole("button", { name: LISTS_COPY.makeCopy }));
}

describe("a shared list", () => {
  beforeEach(() => {
    msal.authed = false;
    query.id = "k3Jd9QxP2mWa";
    clearArabicVersesCache();
    router.push.mockReset();
    audio.play.mockReset();
    Object.assign(audio, { status: "closed", playlist: null, index: null, current: null });
    vi.mocked(copyList).mockReset();
    vi.mocked(getMyLists).mockResolvedValue([]);
    vi.mocked(getFavorites).mockResolvedValue([]);
    vi.mocked(getChapterArabic).mockImplementation((_c, from, to) => Promise.resolve(verses(from, to)));
  });
  afterEach(cleanup);

  it("plays every group in order from the header, and from a group onwards", async () => {
    vi.mocked(getPublishedList).mockResolvedValue(list());
    renderPage();
    const header = await screen.findByRole("button", { name: "Play" });
    fireEvent.click(header);
    const [playlist, index] = audio.play.mock.calls[0];
    expect(index).toBe(0);
    expect(playlist.id).toBe("list/k3Jd9QxP2mWa");
    expect(playlist.href).toBe("/lists/view/?id=k3Jd9QxP2mWa");
    const refs = playlist.clips.map((c: { ref: { chapter: number; verse: number } }) => `${c.ref.chapter}:${c.ref.verse}`);
    expect(refs.slice(0, 7)).toEqual(["112:0", "112:1", "112:2", "112:3", "112:4", "2:0", "2:1"]);
    expect(refs).toHaveLength(26);

    fireEvent.click(screen.getAllByRole("button", { name: "Play from here" })[1]);
    expect(audio.play.mock.calls[1][1]).toBe(5);   // the second group opens with its own bismillah
  });

  it("washes the bismillah of the group whose bismillah is being recited, and only that one", async () => {
    vi.mocked(getPublishedList).mockResolvedValue(list());
    Object.assign(audio, {
      status: "playing",
      playlist: { id: "list/k3Jd9QxP2mWa" },
      index: 5,
      current: { ref: { chapter: 2, verse: 0 } },
    });
    renderPage();
    await screen.findByRole("button", { name: "Play" });
    const marks = screen.getAllByText("﷽");
    expect(marks).toHaveLength(2);
    expect(marks[0].getAttribute("data-reading")).toBeNull();
    expect(marks[1].getAttribute("data-reading")).toBe("true");
  });

  it("shows its title, compiler and each group's Arabic to an anonymous reader", async () => {
    vi.mocked(getPublishedList).mockResolvedValue(list());
    renderPage();

    expect(await screen.findByRole("heading", { name: "Verses to memorise" })).toBeTruthy();
    expect(screen.getByText("Noor Mahdi")).toBeTruthy();
    expect(screen.getByText("Al-Ikhlas")).toBeTruthy();
    expect(screen.getByText("al-Baqarah 2:1–20")).toBeTruthy();
    // Verse 4 of both groups: al-Ikhlas ends there and al-Baqarah passes it
    expect(await screen.findAllByText("آية 4")).toHaveLength(2);
  });

  it("cuts a long group short and opens the rest with Read more", async () => {
    vi.mocked(getPublishedList).mockResolvedValue(list());
    renderPage();

    expect(await screen.findByText("آية 10")).toBeTruthy();
    expect(screen.queryByText("آية 11")).toBeNull();

    const readMore = screen.getAllByRole("button", { name: LISTS_COPY.readMore });
    expect(readMore).toHaveLength(1); // the four-verse group needs none
    fireEvent.click(readMore[0]);

    const sheet = screen.getByRole("dialog");
    expect(sheet.textContent).toContain("آية 20");
    // One request per group, shared by the preview and the sheet
    expect(getChapterArabic).toHaveBeenCalledTimes(2);
  });

  it("asks an anonymous reader to sign in before favouriting", async () => {
    vi.mocked(getPublishedList).mockResolvedValue(list());
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: LISTS_COPY.favourite }));
    expect(screen.getByRole("dialog", { name: SIGN_IN_COPY.favorites.title })).toBeTruthy();
    expect(saveListFavorite).not.toHaveBeenCalled();
  });

  it("offers its owner Edit instead of Favourite and Make a copy", async () => {
    msal.authed = true;
    vi.mocked(getPublishedList).mockResolvedValue(list({ isMine: true }));
    renderPage();

    expect(await screen.findByRole("button", { name: LISTS_COPY.edit })).toBeTruthy();
    expect(screen.queryByRole("button", { name: LISTS_COPY.favourite })).toBeNull();
    expect(screen.queryByRole("button", { name: LISTS_COPY.makeCopy })).toBeNull();
  });

  it("asks an anonymous reader to sign in before making a copy", async () => {
    vi.mocked(getPublishedList).mockResolvedValue(list());
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: LISTS_COPY.makeCopy }));
    expect(screen.getByRole("dialog", { name: SIGN_IN_COPY.lists.title })).toBeTruthy();
    expect(copyList).not.toHaveBeenCalled();
  });

  it("copies a featured list into a draft of the reader's own and opens it in the editor", async () => {
    msal.authed = true;
    vi.mocked(getPublishedList).mockResolvedValue(list({ id: "fEatured0001" }));
    vi.mocked(copyList).mockResolvedValue(list({ id: "cOpy00000001", status: "draft", isMine: true }));
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: LISTS_COPY.makeCopy }));
    expect(copyList).not.toHaveBeenCalled();
    confirmCopy();
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/lists/edit/?id=cOpy00000001"));
    expect(copyList).toHaveBeenCalledWith("fEatured0001", expect.anything());
  });

  it("says so when a copy could not be made", async () => {
    msal.authed = true;
    vi.mocked(getPublishedList).mockResolvedValue(list());
    vi.mocked(copyList).mockRejectedValue(new ApiError(500, "Server Error"));
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: LISTS_COPY.makeCopy }));
    expect(copyList).not.toHaveBeenCalled();
    confirmCopy();
    expect(await screen.findByText(LISTS_COPY.copyFailed)).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("marks a featured list as featured, for its owner and everyone else", async () => {
    vi.mocked(getPublishedList).mockResolvedValue(list({ id: "fEatured0001" }));
    renderPage();
    expect(await screen.findByText(LISTS_COPY.featured)).toBeTruthy();
    cleanup();

    msal.authed = true;
    vi.mocked(getPublishedList).mockResolvedValue(list({ id: "fEatured0001", isMine: true }));
    renderPage();
    expect(await screen.findByText(LISTS_COPY.featured)).toBeTruthy();
  });

  it("credits a list marked by admin to Admin instead of its owner", async () => {
    vi.mocked(getPublishedList).mockResolvedValue(list({ id: "byAdmin00001" }));
    renderPage();
    expect(await screen.findByText(LISTS_COPY.admin)).toBeTruthy();
    expect(screen.getByText(LISTS_COPY.compiledBy)).toBeTruthy();
    expect(screen.queryByText("Noor Mahdi")).toBeNull();
  });

  it("leaves the featured badge off a list that is not featured", async () => {
    vi.mocked(getPublishedList).mockResolvedValue(list());
    renderPage();
    await screen.findByRole("heading", { name: "Verses to memorise" });
    expect(screen.queryByText(LISTS_COPY.featured)).toBeNull();
  });

  it("says a draft or missing list isn't available", async () => {
    vi.mocked(getPublishedList).mockRejectedValue(new ApiError(404, "Not Found"));
    renderPage();
    expect(await screen.findByText(LISTS_COPY.notAvailableTitle)).toBeTruthy();
  });

  it("does not ask for a malformed id", async () => {
    query.id = "../nope";
    renderPage();
    await waitFor(() => expect(screen.getByText(LISTS_COPY.notAvailableTitle)).toBeTruthy());
    expect(getPublishedList).not.toHaveBeenCalled();
  });
});
