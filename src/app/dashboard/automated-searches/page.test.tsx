import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const { mockGetRole, mockGetSearches, mockRedirect } = vi.hoisted(() => ({
  mockGetRole: vi.fn(),
  mockGetSearches: vi.fn(),
  // The real redirect() throws to stop rendering. Modelling that matters,
  // because the page has code after every redirect call.
  mockRedirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock("@/lib/auth/roles", () => ({ getCurrentUserRole: mockGetRole }));
vi.mock("@/lib/video/automatedSearch", () => ({
  getAutomatedSearches: mockGetSearches,
}));
vi.mock("next/navigation", () => ({ redirect: mockRedirect }));
vi.mock("@/components/dashboard/AutomatedSearchSettings", () => ({
  AutomatedSearchSettings: () => <div data-testid="settings" />,
}));
vi.mock("@/components/dashboard/DashboardHeader", () => ({
  DashboardHeader: ({ email }: { email?: string }) => (
    <header data-testid="header">{email}</header>
  ),
}));

import AutomatedSearchesPage from "@/app/dashboard/automated-searches/page";

const ADMIN = { user: { id: "user-1", email: "admin@example.com" }, role: "Admin" };
const PLAIN_USER = { user: { id: "user-2", email: "user@example.com" }, role: "User" };

beforeEach(() => {
  vi.clearAllMocks();
  mockRedirect.mockImplementation((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  });
  mockGetSearches.mockResolvedValue([]);
});

afterEach(cleanup);

describe("AutomatedSearchesPage", () => {
  describe("when nobody is signed in", () => {
    it("sends the visitor to the landing page", async () => {
      mockGetRole.mockResolvedValue(null);

      await expect(AutomatedSearchesPage()).rejects.toThrow();

      expect(mockRedirect).toHaveBeenCalledWith("/");
    });

    it("does not load the automated search settings", async () => {
      mockGetRole.mockResolvedValue(null);

      await expect(AutomatedSearchesPage()).rejects.toThrow();

      expect(mockGetSearches).not.toHaveBeenCalled();
    });
  });

  describe("when a non-Admin reaches the page directly", () => {
    // The navbar hides the link, but the URL can still be typed in, so the
    // page has to enforce the role itself.
    it("sends them back to the dashboard", async () => {
      mockGetRole.mockResolvedValue(PLAIN_USER);

      await expect(AutomatedSearchesPage()).rejects.toThrow();

      expect(mockRedirect).toHaveBeenCalledWith("/dashboard");
    });

    it("does not send them to the landing page", async () => {
      mockGetRole.mockResolvedValue(PLAIN_USER);

      await expect(AutomatedSearchesPage()).rejects.toThrow();

      expect(mockRedirect).not.toHaveBeenCalledWith("/");
    });

    it("does not load the settings before turning them away", async () => {
      mockGetRole.mockResolvedValue(PLAIN_USER);

      await expect(AutomatedSearchesPage()).rejects.toThrow();

      expect(mockGetSearches).not.toHaveBeenCalled();
    });
  });

  describe("when an Admin opens the page", () => {
    it("renders the settings", async () => {
      mockGetRole.mockResolvedValue(ADMIN);

      render(await AutomatedSearchesPage());

      expect(screen.getByTestId("settings")).toBeInTheDocument();
    });

    it("does not redirect", async () => {
      mockGetRole.mockResolvedValue(ADMIN);

      render(await AutomatedSearchesPage());

      expect(mockRedirect).not.toHaveBeenCalled();
    });

    it("loads the saved searches", async () => {
      mockGetRole.mockResolvedValue(ADMIN);

      render(await AutomatedSearchesPage());

      expect(mockGetSearches).toHaveBeenCalledTimes(1);
    });

    it("shows the Admin's email in the header", async () => {
      mockGetRole.mockResolvedValue(ADMIN);

      render(await AutomatedSearchesPage());

      expect(screen.getByTestId("header")).toHaveTextContent(
        "admin@example.com",
      );
    });

    it("titles the page", async () => {
      mockGetRole.mockResolvedValue(ADMIN);

      render(await AutomatedSearchesPage());

      expect(
        screen.getByRole("heading", { name: /automated search/i }),
      ).toBeInTheDocument();
    });
  });
});
