import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockCreateClient } = vi.hoisted(() => ({ mockCreateClient: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({ createClient: mockCreateClient }));

import { getCurrentUserRole } from "@/lib/auth/roles";

/**
 * Stands in for auth.getUser() followed by
 * from("user_roles").select(...).eq(...).maybeSingle().
 */
function stubSupabase({
  user = { id: "user-123" } as { id: string } | null,
  userError = null as { message: string } | null,
  roleRow = null as { role: string } | null,
  roleError = null as { code?: string; message: string } | null,
} = {}) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: roleRow, error: roleError });
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ eq });
  const from = vi.fn().mockReturnValue({ select });
  mockCreateClient.mockResolvedValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user },
        error: userError,
      }),
    },
    from,
  });
  return { from, select, eq, maybeSingle };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getCurrentUserRole", () => {
  describe("when nobody is signed in", () => {
    it("returns null rather than throwing", async () => {
      stubSupabase({ user: null });

      expect(await getCurrentUserRole()).toBeNull();
    });

    it("does not look up a role", async () => {
      const { from } = stubSupabase({ user: null });

      await getCurrentUserRole();

      expect(from).not.toHaveBeenCalled();
    });
  });

  describe("when the auth check itself fails", () => {
    // A failed auth call is different from being signed out: something is
    // wrong, and quietly treating it as "no user" would hide it.
    it("raises the error instead of returning null", async () => {
      stubSupabase({ userError: { message: "network unreachable" } });

      await expect(getCurrentUserRole()).rejects.toThrow(
        "Failed to verify the current user: network unreachable",
      );
    });
  });

  describe("reading the role", () => {
    it("returns Admin for a user whose row says Admin", async () => {
      stubSupabase({ roleRow: { role: "Admin" } });

      const identity = await getCurrentUserRole();

      expect(identity?.role).toBe("Admin");
    });

    it("returns User for a user whose row says User", async () => {
      stubSupabase({ roleRow: { role: "User" } });

      const identity = await getCurrentUserRole();

      expect(identity?.role).toBe("User");
    });

    it("returns the user alongside the role", async () => {
      stubSupabase({ user: { id: "user-abc" }, roleRow: { role: "Admin" } });

      const identity = await getCurrentUserRole();

      expect(identity?.user).toEqual({ id: "user-abc" });
    });

    it("looks the role up by the signed-in user's id", async () => {
      const { from, select, eq } = stubSupabase({
        user: { id: "user-abc" },
        roleRow: { role: "User" },
      });

      await getCurrentUserRole();

      expect(from).toHaveBeenCalledWith("user_roles");
      expect(select).toHaveBeenCalledWith("role");
      expect(eq).toHaveBeenCalledWith("user_id", "user-abc");
    });
  });

  describe("defaulting to the lesser privilege", () => {
    // Everything that is not exactly "Admin" has to come back as "User".
    // Getting this backwards would hand out administrator access by accident.
    it("returns User when the account has no role row at all", async () => {
      stubSupabase({ roleRow: null });

      expect((await getCurrentUserRole())?.role).toBe("User");
    });

    it("returns User for a role value nobody recognises", async () => {
      stubSupabase({ roleRow: { role: "Superuser" } });

      expect((await getCurrentUserRole())?.role).toBe("User");
    });

    it("does not treat a lowercase admin as Admin", async () => {
      stubSupabase({ roleRow: { role: "admin" } });

      expect((await getCurrentUserRole())?.role).toBe("User");
    });

    it("returns User for an empty role value", async () => {
      stubSupabase({ roleRow: { role: "" } });

      expect((await getCurrentUserRole())?.role).toBe("User");
    });
  });

  describe("when the user_roles table is missing", () => {
    // The migration may not have been applied yet. Rather than break the whole
    // dashboard, the code falls back to the lesser privilege and logs.
    it("falls back to User when PostgREST reports the table is absent", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      stubSupabase({
        roleError: { code: "PGRST205", message: "Could not find the table" },
      });

      expect((await getCurrentUserRole())?.role).toBe("User");
    });

    it("recognises the missing table from the message when there is no code", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      stubSupabase({
        roleError: {
          message: "Could not find the table 'public.user_roles' in the schema cache",
        },
      });

      expect((await getCurrentUserRole())?.role).toBe("User");
    });

    it("logs which migration needs applying", async () => {
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});
      stubSupabase({
        roleError: { code: "PGRST205", message: "Could not find the table" },
      });

      await getCurrentUserRole();

      expect(logged).toHaveBeenCalledWith(
        expect.stringContaining("20261201_add_user_roles.sql"),
      );
    });

    it("still returns the signed-in user", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      stubSupabase({
        user: { id: "user-abc" },
        roleError: { code: "PGRST205", message: "Could not find the table" },
      });

      expect((await getCurrentUserRole())?.user).toEqual({ id: "user-abc" });
    });
  });

  describe("when the role lookup fails for another reason", () => {
    it("raises the error rather than silently granting User", async () => {
      stubSupabase({
        roleError: { code: "42501", message: "permission denied" },
      });

      await expect(getCurrentUserRole()).rejects.toThrow(
        "Failed to load the current user's role: permission denied",
      );
    });

    it("raises an error that carries no code", async () => {
      stubSupabase({ roleError: { message: "connection reset" } });

      await expect(getCurrentUserRole()).rejects.toThrow(
        "Failed to load the current user's role: connection reset",
      );
    });
  });
});
