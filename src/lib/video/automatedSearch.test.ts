import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AutomatedSearch } from "@/lib/video/automatedSearch";

const { mockCreateClient, mockCreateAdminClient, mockGetRole } = vi.hoisted(
  () => ({
    mockCreateClient: vi.fn(),
    mockCreateAdminClient: vi.fn(),
    mockGetRole: vi.fn(),
  }),
);

vi.mock("@/lib/supabase/server", () => ({ createClient: mockCreateClient }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mockCreateAdminClient,
}));
vi.mock("@/lib/auth/roles", () => ({ getCurrentUserRole: mockGetRole }));

/** Automated search configuration is Admin-only, so default to an Admin. */
const ADMIN = { user: { id: "user-123" }, role: "Admin" as const };
const PLAIN_USER = { user: { id: "user-456" }, role: "User" as const };

import {
  AUTOMATED_SEARCHES,
  getAutomatedSearches,
  isAutomatedSearchDue,
  runAutomatedSearch,
  runEnabledAutomatedSearches,
} from "@/lib/video/automatedSearch";

const ORIGIN = "https://reel-analyzer-alpha.vercel.app";

const NO_FILTERS = {
  videoDuration: "",
  videoDefinition: "",
  eventType: "",
};

function makeSearch(overrides: Partial<AutomatedSearch> = {}): AutomatedSearch {
  return {
    category: "Gaming",
    query: "Gaming",
    enabled: true,
    frequency: "daily",
    filters: { ...NO_FILTERS },
    ...overrides,
  };
}

/** Stubs the request-scoped client used for auth and config reads. */
function stubServerClient({
  user = { id: "user-123" } as { id: string } | null,
  rows = [] as unknown[],
  selectError = null as { message: string } | null,
} = {}) {
  const select = vi.fn().mockResolvedValue({ data: rows, error: selectError });
  const from = vi.fn().mockReturnValue({ select });
  mockCreateClient.mockResolvedValue({
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user } }) },
    from,
  });
  return { from, select };
}

/** Stubs the service-role client used to write search results. */
function stubAdminClient({
  insertError = null as { message: string } | null,
} = {}) {
  const insert = vi.fn().mockResolvedValue({ error: insertError });
  const from = vi.fn().mockReturnValue({ insert });
  mockCreateAdminClient.mockReturnValue({ from });
  return { from, insert };
}

/** Stubs the YouTube route the automated search calls. */
function stubFetch({
  ok = true,
  status = 200,
  body = { videos: [] },
}: {
  ok?: boolean;
  status?: number;
  body?: { videos: unknown[]; error?: string };
} = {}) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok,
    status,
    json: async () => body,
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** The URL the last fetch was made with. */
function fetchedUrl(fetchMock: ReturnType<typeof vi.fn>) {
  return new URL(String(fetchMock.mock.calls.at(-1)![0]));
}

const VIDEO = {
  id: "vid-1",
  title: "How to cook rice",
  channel: "Kitchen",
  thumbnail: "https://img/1.jpg",
  views: "100",
  likes: "10",
  comments: "2",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  mockGetRole.mockResolvedValue(ADMIN);
});

describe("isAutomatedSearchDue", () => {
  it("is never due when the search is switched off", () => {
    const search = makeSearch({ enabled: false });

    expect(isAutomatedSearchDue(search, undefined)).toBe(false);
  });

  it("is due when it has never run", () => {
    expect(isAutomatedSearchDue(makeSearch(), undefined)).toBe(true);
  });

  it("stays off even when it has never run", () => {
    const search = makeSearch({ enabled: false });

    expect(isAutomatedSearchDue(search, undefined)).toBe(false);
  });

  describe("daily", () => {
    const search = makeSearch({ frequency: "daily" });

    it("is due a full day after the last run", () => {
      expect(
        isAutomatedSearchDue(
          search,
          "2026-11-20T12:00:00Z",
          new Date("2026-11-21T12:00:00Z"),
        ),
      ).toBe(true);
    });

    it("is not due an hour early", () => {
      expect(
        isAutomatedSearchDue(
          search,
          "2026-11-20T12:00:00Z",
          new Date("2026-11-21T11:00:00Z"),
        ),
      ).toBe(false);
    });
  });

  describe("weekly", () => {
    const search = makeSearch({ frequency: "weekly" });

    it("is due seven days after the last run", () => {
      expect(
        isAutomatedSearchDue(
          search,
          "2026-11-14T12:00:00Z",
          new Date("2026-11-21T12:00:00Z"),
        ),
      ).toBe(true);
    });

    it("is not due after only six days", () => {
      expect(
        isAutomatedSearchDue(
          search,
          "2026-11-15T12:00:00Z",
          new Date("2026-11-21T12:00:00Z"),
        ),
      ).toBe(false);
    });
  });

  describe("monthly", () => {
    const search = makeSearch({ frequency: "monthly" });

    it("is due a month after the last run", () => {
      expect(
        isAutomatedSearchDue(
          search,
          "2026-10-15T12:00:00Z",
          new Date("2026-11-15T12:00:00Z"),
        ),
      ).toBe(true);
    });

    it("is not due part way through the month", () => {
      expect(
        isAutomatedSearchDue(
          search,
          "2026-10-15T12:00:00Z",
          new Date("2026-11-14T12:00:00Z"),
        ),
      ).toBe(false);
    });

    // A naive "add one month" to 31 January lands on 3 March. The clamp in
    // isAutomatedSearchDue pulls it back to the last day of February.
    it("clamps a 31st to the last day of a short month", () => {
      expect(
        isAutomatedSearchDue(
          search,
          "2026-01-31T12:00:00Z",
          new Date("2026-02-28T12:00:00Z"),
        ),
      ).toBe(true);
    });

    it("does not fire early when clamping to a short month", () => {
      expect(
        isAutomatedSearchDue(
          search,
          "2026-01-31T12:00:00Z",
          new Date("2026-02-28T11:59:00Z"),
        ),
      ).toBe(false);
    });

    it("uses 29 February in a leap year", () => {
      expect(
        isAutomatedSearchDue(
          search,
          "2028-01-31T12:00:00Z",
          new Date("2028-02-29T12:00:00Z"),
        ),
      ).toBe(true);
    });

    it("rolls over the year end", () => {
      expect(
        isAutomatedSearchDue(
          search,
          "2026-12-15T12:00:00Z",
          new Date("2027-01-15T12:00:00Z"),
        ),
      ).toBe(true);
    });
  });

  it("rejects a last-run timestamp it cannot parse", () => {
    expect(() =>
      isAutomatedSearchDue(makeSearch({ category: "Food" }), "not a date"),
    ).toThrow("Invalid last-run timestamp for Food.");
  });
});

describe("getAutomatedSearches", () => {
  it("refuses a signed-out caller", async () => {
    mockGetRole.mockResolvedValue(null);
    stubServerClient();

    await expect(getAutomatedSearches()).rejects.toThrow("Unauthorized");
  });

  it("refuses a signed-in user who is not an Admin", async () => {
    mockGetRole.mockResolvedValue(PLAIN_USER);
    stubServerClient();

    await expect(getAutomatedSearches()).rejects.toThrow("Forbidden");
  });

  it("does not read the table for a non-Admin", async () => {
    mockGetRole.mockResolvedValue(PLAIN_USER);
    const { from } = stubServerClient();

    await expect(getAutomatedSearches()).rejects.toThrow();

    expect(from).not.toHaveBeenCalled();
  });

  it("reports a failed read with the database message", async () => {
    stubServerClient({ selectError: { message: "permission denied" } });

    await expect(getAutomatedSearches()).rejects.toThrow(
      "Failed to load automated search settings: permission denied",
    );
  });

  it("returns the four defaults when nothing has been saved", async () => {
    stubServerClient({ rows: [] });

    const searches = await getAutomatedSearches();

    expect(searches).toEqual(AUTOMATED_SEARCHES);
    expect(searches.map((search) => search.category)).toEqual([
      "Gaming",
      "Food",
      "Fitness",
      "Education",
    ]);
  });

  it("every default starts switched off", async () => {
    stubServerClient({ rows: [] });

    const searches = await getAutomatedSearches();

    expect(searches.every((search) => !search.enabled)).toBe(true);
  });

  it("overlays a saved row onto its category", async () => {
    stubServerClient({
      rows: [
        {
          search_category: "Food",
          search_query: "ramen recipes",
          enabled: true,
          frequency: "weekly",
          filters: {
            videoDuration: "short",
            videoDefinition: "high",
            eventType: "",
          },
        },
      ],
    });

    const searches = await getAutomatedSearches();
    const food = searches.find((search) => search.category === "Food");

    expect(food).toEqual({
      category: "Food",
      query: "ramen recipes",
      enabled: true,
      frequency: "weekly",
      filters: {
        videoDuration: "short",
        videoDefinition: "high",
        eventType: "",
      },
    });
  });

  it("leaves the other categories on their defaults", async () => {
    stubServerClient({
      rows: [
        {
          search_category: "Food",
          search_query: "ramen recipes",
          enabled: true,
          frequency: "weekly",
          filters: { ...NO_FILTERS },
        },
      ],
    });

    const searches = await getAutomatedSearches();

    expect(
      searches.filter((search) => search.enabled).map((s) => s.category),
    ).toEqual(["Food"]);
    expect(searches).toHaveLength(4);
  });

  it("reads from the automated_search_configs table", async () => {
    const { from } = stubServerClient({ rows: [] });

    await getAutomatedSearches();

    expect(from).toHaveBeenCalledWith("automated_search_configs");
  });

  it("rejects a stored row whose frequency is not one of the three", async () => {
    stubServerClient({
      rows: [
        {
          search_category: "Food",
          search_query: "ramen",
          enabled: true,
          frequency: "hourly",
          filters: { ...NO_FILTERS },
        },
      ],
    });

    await expect(getAutomatedSearches()).rejects.toThrow();
  });
});

describe("runAutomatedSearch", () => {
  it("does nothing for a search that is switched off", async () => {
    const fetchMock = stubFetch();

    const result = await runAutomatedSearch(
      makeSearch({ enabled: false }),
      ORIGIN,
    );

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a signed-out caller", async () => {
    stubServerClient({ user: null });
    stubFetch();

    await expect(runAutomatedSearch(makeSearch(), ORIGIN)).rejects.toThrow(
      "Unauthorized",
    );
  });

  it("calls the YouTube route with the search query", async () => {
    stubServerClient();
    stubAdminClient();
    const fetchMock = stubFetch({ body: { videos: [] } });

    await runAutomatedSearch(makeSearch({ query: "speedruns" }), ORIGIN);

    const url = fetchedUrl(fetchMock);
    expect(url.pathname).toBe("/api/youtube");
    expect(url.searchParams.get("q")).toBe("speedruns");
  });

  it("adds the topic id for a category that has one", async () => {
    stubServerClient();
    stubAdminClient();
    const fetchMock = stubFetch({ body: { videos: [] } });

    await runAutomatedSearch(makeSearch({ category: "Gaming" }), ORIGIN);

    expect(fetchedUrl(fetchMock).searchParams.get("topicId")).toBe(
      "/m/0bzvm2",
    );
  });

  // Gaming, Food and Fitness are all in TOPIC_IDS; Education is not, so its
  // search goes out untargeted. Pinned as current behaviour, not as desired.
  it("omits the topic id for Education, which has no topic", async () => {
    stubServerClient();
    stubAdminClient();
    const fetchMock = stubFetch({ body: { videos: [] } });

    await runAutomatedSearch(makeSearch({ category: "Education" }), ORIGIN);

    expect(fetchedUrl(fetchMock).searchParams.has("topicId")).toBe(false);
  });

  it("passes the filters that have been set", async () => {
    stubServerClient();
    stubAdminClient();
    const fetchMock = stubFetch({ body: { videos: [] } });

    await runAutomatedSearch(
      makeSearch({
        filters: {
          videoDuration: "short",
          videoDefinition: "high",
          eventType: "",
        },
      }),
      ORIGIN,
    );

    const url = fetchedUrl(fetchMock);
    expect(url.searchParams.get("videoDuration")).toBe("short");
    expect(url.searchParams.get("videoDefinition")).toBe("high");
  });

  it("leaves empty filters out of the query string", async () => {
    stubServerClient();
    stubAdminClient();
    const fetchMock = stubFetch({ body: { videos: [] } });

    await runAutomatedSearch(makeSearch(), ORIGIN);

    const url = fetchedUrl(fetchMock);
    expect(url.searchParams.has("videoDuration")).toBe(false);
    expect(url.searchParams.has("eventType")).toBe(false);
  });

  it("surfaces the error the route reports", async () => {
    stubServerClient();
    stubFetch({
      ok: false,
      status: 403,
      body: { videos: [], error: "quota exceeded" },
    });

    await expect(runAutomatedSearch(makeSearch(), ORIGIN)).rejects.toThrow(
      "quota exceeded",
    );
  });

  it("falls back to the status code when the route gives no message", async () => {
    stubServerClient();
    stubFetch({ ok: false, status: 500, body: { videos: [] } });

    await expect(runAutomatedSearch(makeSearch(), ORIGIN)).rejects.toThrow(
      "Automated search failed: 500",
    );
  });

  it("stores the videos it found", async () => {
    stubServerClient();
    const { from, insert } = stubAdminClient();
    stubFetch({ body: { videos: [VIDEO] } });

    await runAutomatedSearch(makeSearch({ query: "rice" }), ORIGIN);

    expect(from).toHaveBeenCalledWith("automated_search_results");
    expect(insert).toHaveBeenCalledWith([
      expect.objectContaining({
        search_query: "rice",
        video_id: "vid-1",
        title: "How to cook rice",
        channel: "Kitchen",
        views: "100",
      }),
    ]);
  });

  it("stamps every row of one run with the same timestamp", async () => {
    stubServerClient();
    const { insert } = stubAdminClient();
    stubFetch({ body: { videos: [VIDEO, { ...VIDEO, id: "vid-2" }] } });

    await runAutomatedSearch(makeSearch(), ORIGIN);

    const rows = insert.mock.calls[0][0] as { stored_at: string }[];
    expect(rows).toHaveLength(2);
    expect(rows[0].stored_at).toBe(rows[1].stored_at);
  });

  it("writes nothing when the search found no videos", async () => {
    stubServerClient();
    const { insert } = stubAdminClient();
    stubFetch({ body: { videos: [] } });

    await runAutomatedSearch(makeSearch(), ORIGIN);

    expect(insert).not.toHaveBeenCalled();
  });

  it("reports a failed write with the database message", async () => {
    stubServerClient();
    stubAdminClient({ insertError: { message: "duplicate key" } });
    stubFetch({ body: { videos: [VIDEO] } });

    await expect(runAutomatedSearch(makeSearch(), ORIGIN)).rejects.toThrow(
      "Failed to save automated search results: duplicate key",
    );
  });

  it("returns the videos to the caller", async () => {
    stubServerClient();
    stubAdminClient();
    stubFetch({ body: { videos: [VIDEO] } });

    const result = await runAutomatedSearch(makeSearch(), ORIGIN);

    expect(result).toEqual({ videos: [VIDEO] });
  });
});

describe("runEnabledAutomatedSearches", () => {
  it("runs only the searches that are due", async () => {
    stubServerClient();
    stubAdminClient();
    const fetchMock = stubFetch({ body: { videos: [] } });

    const results = await runEnabledAutomatedSearches(
      ORIGIN,
      [
        makeSearch({ category: "Gaming", enabled: true }),
        makeSearch({ category: "Food", enabled: false }),
      ],
      {},
      new Date("2026-11-21T12:00:00Z"),
    );

    expect(results.map((result) => result.category)).toEqual(["Gaming"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("skips a search that ran too recently", async () => {
    stubServerClient();
    stubAdminClient();
    const fetchMock = stubFetch({ body: { videos: [] } });

    const results = await runEnabledAutomatedSearches(
      ORIGIN,
      [makeSearch({ category: "Gaming", frequency: "weekly" })],
      { Gaming: "2026-11-20T12:00:00Z" },
      new Date("2026-11-21T12:00:00Z"),
    );

    expect(results).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns each result against its category", async () => {
    stubServerClient();
    stubAdminClient();
    stubFetch({ body: { videos: [VIDEO] } });

    const results = await runEnabledAutomatedSearches(
      ORIGIN,
      [makeSearch({ category: "Fitness" })],
      {},
      new Date("2026-11-21T12:00:00Z"),
    );

    expect(results).toEqual([
      { category: "Fitness", response: { videos: [VIDEO] } },
    ]);
  });

  it("loads the saved searches when none are passed in", async () => {
    const { from } = stubServerClient({ rows: [] });
    stubAdminClient();
    stubFetch({ body: { videos: [] } });

    const results = await runEnabledAutomatedSearches(ORIGIN);

    // Every default is disabled, so nothing runs, but the configs were read.
    expect(from).toHaveBeenCalledWith("automated_search_configs");
    expect(results).toEqual([]);
  });

  it("refuses a signed-out caller when it has to load the searches", async () => {
    mockGetRole.mockResolvedValue(null);
    stubServerClient();

    await expect(runEnabledAutomatedSearches(ORIGIN)).rejects.toThrow(
      "Unauthorized",
    );
  });
});
