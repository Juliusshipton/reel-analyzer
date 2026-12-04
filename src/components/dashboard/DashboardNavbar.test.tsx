import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const { mockUsePathname } = vi.hoisted(() => ({ mockUsePathname: vi.fn() }));

vi.mock("next/navigation", () => ({ usePathname: mockUsePathname }));

import DashboardNavbar from "@/components/dashboard/DashboardNavbar";

const ADMIN_ONLY = "Automated Search";

const ALWAYS_VISIBLE = [
  "Home",
  "YouTube Video Search",
  "Video Import",
  "Calendar",
  "Data Assistant",
  "Saved Videos",
];

beforeEach(() => {
  vi.clearAllMocks();
  mockUsePathname.mockReturnValue("/dashboard");
});

afterEach(cleanup);

describe("DashboardNavbar", () => {
  describe("what an Admin sees", () => {
    it("shows the Automated Search link", () => {
      render(<DashboardNavbar isAdmin />);

      expect(screen.getByRole("link", { name: ADMIN_ONLY })).toBeInTheDocument();
    });

    it("shows every navigation item", () => {
      render(<DashboardNavbar isAdmin />);

      expect(screen.getAllByRole("link")).toHaveLength(
        ALWAYS_VISIBLE.length + 1,
      );
    });
  });

  describe("what a non-Admin sees", () => {
    // The page itself also checks the role; hiding the link keeps a user from
    // being sent somewhere that would only bounce them back.
    it("hides the Automated Search link", () => {
      render(<DashboardNavbar isAdmin={false} />);

      expect(
        screen.queryByRole("link", { name: ADMIN_ONLY }),
      ).not.toBeInTheDocument();
    });

    it("still shows every other navigation item", () => {
      render(<DashboardNavbar isAdmin={false} />);

      for (const label of ALWAYS_VISIBLE) {
        expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
      }
      expect(screen.getAllByRole("link")).toHaveLength(ALWAYS_VISIBLE.length);
    });

    it("does not link to the automated searches route by any label", () => {
      render(<DashboardNavbar isAdmin={false} />);

      const hrefs = screen
        .getAllByRole("link")
        .map((link) => link.getAttribute("href"));
      expect(hrefs).not.toContain("/dashboard/automated-searches");
    });
  });

  describe("marking the current page", () => {
    it("marks the link whose route matches exactly", () => {
      mockUsePathname.mockReturnValue("/dashboard/calendar");
      render(<DashboardNavbar isAdmin />);

      expect(screen.getByRole("link", { name: "Calendar" })).toHaveAttribute(
        "aria-current",
        "page",
      );
    });

    it("marks only one link at a time", () => {
      mockUsePathname.mockReturnValue("/dashboard/calendar");
      render(<DashboardNavbar isAdmin />);

      const current = screen
        .getAllByRole("link")
        .filter((link) => link.getAttribute("aria-current") === "page");
      expect(current).toHaveLength(1);
    });

    // Home points at /dashboard, which prefixes every other route, so it is
    // deliberately excluded from the startsWith check.
    it("does not mark Home as current on a sub-page", () => {
      mockUsePathname.mockReturnValue("/dashboard/calendar");
      render(<DashboardNavbar isAdmin />);

      expect(
        screen.getByRole("link", { name: "Home" }),
      ).not.toHaveAttribute("aria-current");
    });

    it("marks Home as current on the dashboard root", () => {
      mockUsePathname.mockReturnValue("/dashboard");
      render(<DashboardNavbar isAdmin />);

      expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute(
        "aria-current",
        "page",
      );
    });

    it("marks a section as current on a nested route beneath it", () => {
      mockUsePathname.mockReturnValue("/dashboard/saved-videos/abc123");
      render(<DashboardNavbar isAdmin />);

      expect(
        screen.getByRole("link", { name: "Saved Videos" }),
      ).toHaveAttribute("aria-current", "page");
    });

    it("marks nothing on a route outside the navigation", () => {
      mockUsePathname.mockReturnValue("/onboarding");
      render(<DashboardNavbar isAdmin />);

      const current = screen
        .getAllByRole("link")
        .filter((link) => link.getAttribute("aria-current") === "page");
      expect(current).toHaveLength(0);
    });
  });
});
