import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockCreateClient, mockGetRole } = vi.hoisted(() => ({
  mockCreateClient: vi.fn(),
  mockGetRole: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: mockCreateClient }));
vi.mock("@/lib/auth/roles", () => ({ getCurrentUserRole: mockGetRole }));

/** Saving automated searches is Admin-only, so default to an Admin. */
const ADMIN = { user: { id: "user-123" }, role: "Admin" as const };
const PLAIN_USER = { user: { id: "user-456" }, role: "User" as const };

import { saveAutomatedSearches } from "@/lib/video/automatedSearchActions";

const CATEGORIES = ["Gaming", "Food", "Fitness", "Education"] as const;

const NO_FILTERS = {
  videoDuration: "",
  videoDefinition: "",
  eventType: "",
};

/** A complete, valid payload: one entry per category. */
function validInput(
  overrides: Partial<Record<(typeof CATEGORIES)[number], unknown>> = {},
) {
  return CATEGORIES.map((category) => ({
    category,
    query: category,
    enabled: false,
    frequency: "daily",
    filters: { ...NO_FILTERS },
    ...(overrides[category] as object | undefined),
  }));
}

function stubSupabase({
  user = { id: "user-123" } as { id: string } | null,
  upsertError = null as { message: string } | null,
} = {}) {
  const upsert = vi.fn().mockResolvedValue({ error: upsertError });
  const from = vi.fn().mockReturnValue({ upsert });
  mockCreateClient.mockResolvedValue({
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user } }) },
    from,
  });
  return { from, upsert };
}

const INVALID = "Automated search settings are invalid. Review the fields and try again.";
const INCOMPLETE = "All four automated searches must be included exactly once.";

beforeEach(() => {
  vi.clearAllMocks();
  mockGetRole.mockResolvedValue(ADMIN);
});

describe("saveAutomatedSearches", () => {
  describe("rejecting malformed input", () => {
    it("rejects something that is not an array", async () => {
      expect(await saveAutomatedSearches({})).toEqual({ error: INVALID });
    });

    it("rejects null", async () => {
      expect(await saveAutomatedSearches(null)).toEqual({ error: INVALID });
    });

    it("rejects an unknown category", async () => {
      const input = validInput();
      input[0] = { ...input[0], category: "Travel" as never };

      expect(await saveAutomatedSearches(input)).toEqual({ error: INVALID });
    });

    it("rejects an empty query", async () => {
      const input = validInput({ Gaming: { query: "" } });

      expect(await saveAutomatedSearches(input)).toEqual({ error: INVALID });
    });

    it("rejects a query of only spaces", async () => {
      const input = validInput({ Gaming: { query: "    " } });

      expect(await saveAutomatedSearches(input)).toEqual({ error: INVALID });
    });

    it("rejects a query longer than 200 characters", async () => {
      const input = validInput({ Gaming: { query: "x".repeat(201) } });

      expect(await saveAutomatedSearches(input)).toEqual({ error: INVALID });
    });

    it("rejects a frequency outside daily, weekly and monthly", async () => {
      const input = validInput({ Gaming: { frequency: "hourly" } });

      expect(await saveAutomatedSearches(input)).toEqual({ error: INVALID });
    });

    it("rejects an unknown filter value", async () => {
      const input = validInput({
        Gaming: { filters: { ...NO_FILTERS, videoDuration: "epic" } },
      });

      expect(await saveAutomatedSearches(input)).toEqual({ error: INVALID });
    });

    it("rejects an extra field, because the schema is strict", async () => {
      const input = validInput({ Gaming: { sneaky: true } });

      expect(await saveAutomatedSearches(input)).toEqual({ error: INVALID });
    });

    it("rejects an extra filter key", async () => {
      const input = validInput({
        Gaming: { filters: { ...NO_FILTERS, region: "US" } },
      });

      expect(await saveAutomatedSearches(input)).toEqual({ error: INVALID });
    });

    it("writes nothing when the payload is malformed", async () => {
      const { upsert } = stubSupabase();

      await saveAutomatedSearches({});

      expect(upsert).not.toHaveBeenCalled();
    });
  });

  describe("requiring all four categories", () => {
    it("rejects a payload missing a category", async () => {
      const input = validInput().slice(0, 3);

      expect(await saveAutomatedSearches(input)).toEqual({
        error: INCOMPLETE,
      });
    });

    it("rejects a payload with a category twice", async () => {
      const input = validInput();
      input[1] = { ...input[1], category: "Gaming" };

      expect(await saveAutomatedSearches(input)).toEqual({
        error: INCOMPLETE,
      });
    });

    it("rejects an empty array", async () => {
      expect(await saveAutomatedSearches([])).toEqual({ error: INCOMPLETE });
    });
  });

  describe("authentication", () => {
    it("refuses a signed-out caller", async () => {
      mockGetRole.mockResolvedValue(null);
      stubSupabase();

      expect(await saveAutomatedSearches(validInput())).toEqual({
        error: "You must be signed in to save automated searches.",
      });
    });

    it("writes nothing when signed out", async () => {
      mockGetRole.mockResolvedValue(null);
      const { upsert } = stubSupabase();

      await saveAutomatedSearches(validInput());

      expect(upsert).not.toHaveBeenCalled();
    });

    it("refuses a signed-in user who is not an Admin", async () => {
      mockGetRole.mockResolvedValue(PLAIN_USER);
      stubSupabase();

      expect(await saveAutomatedSearches(validInput())).toEqual({
        error: "Only Admins can update automated search settings.",
      });
    });

    it("writes nothing for a non-Admin", async () => {
      mockGetRole.mockResolvedValue(PLAIN_USER);
      const { upsert } = stubSupabase();

      await saveAutomatedSearches(validInput());

      expect(upsert).not.toHaveBeenCalled();
    });
  });

  describe("saving", () => {
    it("reports success", async () => {
      stubSupabase();

      expect(await saveAutomatedSearches(validInput())).toEqual({
        success: "Automated search settings saved.",
      });
    });

    it("upserts all four rows against the config table", async () => {
      const { from, upsert } = stubSupabase();

      await saveAutomatedSearches(validInput());

      expect(from).toHaveBeenCalledWith("automated_search_configs");
      const [rows] = upsert.mock.calls[0];
      expect(rows).toHaveLength(4);
      expect(rows.map((row: { search_category: string }) => row.search_category))
        .toEqual([...CATEGORIES]);
    });

    it("conflicts on search_category so saving twice updates in place", async () => {
      const { upsert } = stubSupabase();

      await saveAutomatedSearches(validInput());

      expect(upsert).toHaveBeenCalledWith(expect.anything(), {
        onConflict: "search_category",
      });
    });

    it("maps the form fields onto the column names", async () => {
      const { upsert } = stubSupabase();

      await saveAutomatedSearches(
        validInput({
          Food: {
            query: "ramen recipes",
            enabled: true,
            frequency: "weekly",
            filters: {
              videoDuration: "short",
              videoDefinition: "high",
              eventType: "completed",
            },
          },
        }),
      );

      const [rows] = upsert.mock.calls[0];
      expect(rows[1]).toMatchObject({
        search_category: "Food",
        search_query: "ramen recipes",
        enabled: true,
        frequency: "weekly",
        filters: {
          videoDuration: "short",
          videoDefinition: "high",
          eventType: "completed",
        },
      });
    });

    it("trims surrounding whitespace from the query", async () => {
      const { upsert } = stubSupabase();

      await saveAutomatedSearches(
        validInput({ Gaming: { query: "   speedruns   " } }),
      );

      const [rows] = upsert.mock.calls[0];
      expect(rows[0].search_query).toBe("speedruns");
    });

    it("stamps updated_at with an ISO timestamp", async () => {
      const { upsert } = stubSupabase();
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-11-30T21:00:00Z"));

      await saveAutomatedSearches(validInput());

      const [rows] = upsert.mock.calls[0];
      expect(rows[0].updated_at).toBe("2026-11-30T21:00:00.000Z");
      vi.useRealTimers();
    });

    it("reports a failed write with the database message", async () => {
      stubSupabase({ upsertError: { message: "permission denied" } });

      expect(await saveAutomatedSearches(validInput())).toEqual({
        error:
          "Failed to save automated search settings: permission denied",
      });
    });
  });
});
