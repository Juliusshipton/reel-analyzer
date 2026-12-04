import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { CalendarEvent } from "@/types/event";

const { mockAdd, mockUpdate, mockDelete } = vi.hoisted(() => ({
  mockAdd: vi.fn(),
  mockUpdate: vi.fn(),
  mockDelete: vi.fn(),
}));

vi.mock("@/lib/calendar/actions", () => ({
  addCalendarEvent: mockAdd,
  updateCalendarEvent: mockUpdate,
  deleteCalendarEvent: mockDelete,
}));

import { ContentCalendar } from "./ContentCalendar";

/**
 * The calendar opens on today's date, so the clock is fixed to 21 Nov 2026 to
 * make "today" a day that has events on it. Times are written in local time:
 * vitest.config.ts pins TZ to America/Los_Angeles so they are stable.
 */
const TODAY = new Date("2026-11-21T09:00:00");

const MORNING: CalendarEvent = {
  id: "evt-morning",
  eventDate: new Date("2026-11-21T08:00:00"),
  title: "Morning Shoot",
  description: "B-roll at the park",
};

const AFTERNOON: CalendarEvent = {
  id: "evt-afternoon",
  eventDate: new Date("2026-11-21T14:00:00"),
  title: "Afternoon Edit",
  description: "Rough cut",
};

/** 8pm local is already the next day in UTC — the toISOString() trap. */
const EVENING: CalendarEvent = {
  id: "evt-evening",
  eventDate: new Date("2026-11-21T20:00:00"),
  title: "Evening Upload",
  description: "Schedule the post",
};

const OTHER_DAY: CalendarEvent = {
  id: "evt-other",
  eventDate: new Date("2026-11-30T20:00:00"),
  title: "Month End Review",
  description: "Check the numbers",
};

const EVENTS = [AFTERNOON, MORNING, OTHER_DAY, EVENING];

function setup(events: CalendarEvent[] | undefined = EVENTS) {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  render(<ContentCalendar events={events} />);
  return user;
}

/** The event buttons in the side panel, in render order. */
function eventButtons() {
  const titles = EVENTS.map((event) => event.title);
  return screen
    .getAllByRole("button")
    .filter((button) =>
      titles.some((title) => button.textContent?.includes(title)),
    );
}

/** The open add or edit form, so queries do not reach the calendar behind it. */
function dialog() {
  const form = document.querySelector("form");
  if (!form) {
    throw new Error("No add or edit form is open.");
  }
  return form as HTMLElement;
}

/** Opens the add-event form and fills every field. */
async function fillAddForm(
  user: ReturnType<typeof userEvent.setup>,
  values = {
    title: "New Event",
    date: "2026-12-01",
    time: "09:30",
    description: "Something new",
  },
) {
  await user.click(screen.getByRole("button", { name: "Add Event" }));
  const form = dialog();
  await user.type(form.querySelector("[name=title]")!, values.title);
  await user.type(form.querySelector("[name=date]")!, values.date);
  await user.type(form.querySelector("[name=time]")!, values.time);
  await user.type(
    form.querySelector("[name=description]")!,
    values.description,
  );
  return form;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockAdd.mockResolvedValue(undefined);
  mockUpdate.mockResolvedValue(undefined);
  mockDelete.mockResolvedValue(undefined);
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(TODAY);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ContentCalendar", () => {
  describe("listing the selected day", () => {
    it("lists only the events falling on the selected day", () => {
      setup();

      const titles = eventButtons().map((button) => button.textContent);

      expect(titles).toHaveLength(3);
      expect(titles.join()).not.toContain("Month End Review");
    });

    it("orders the day's events by time", () => {
      setup();

      const titles = eventButtons().map((button) => button.textContent);

      expect(titles[0]).toContain("Morning Shoot");
      expect(titles[1]).toContain("Afternoon Edit");
      expect(titles[2]).toContain("Evening Upload");
    });

    it("shows the selected date in the panel heading", () => {
      setup();

      expect(screen.getByText(/Sat, Nov 21, 2026/)).toBeInTheDocument();
    });

    it("shows no event buttons on a day with no events", () => {
      setup([OTHER_DAY]);

      expect(eventButtons()).toHaveLength(0);
    });
  });

  describe("when no events are supplied at all", () => {
    // Regression: the dashboard passes events, but the tab pages render
    // <ContentCalendar /> bare. Before the default, that crashed on
    // events.length.
    it("renders an empty calendar instead of crashing", () => {
      // Rendered bare, with no events prop at all.
      render(<ContentCalendar />);

      expect(
        screen.getByRole("heading", { name: /content creation calendar/i }),
      ).toBeInTheDocument();
      expect(eventButtons()).toHaveLength(0);
    });

    it("disables the export button when there is nothing to export", () => {
      render(<ContentCalendar />);

      expect(
        screen.getByRole("button", { name: /export calendar/i }),
      ).toBeDisabled();
    });
  });

  describe("the details dialog", () => {
    it("opens an event's details when clicked", async () => {
      const user = setup();

      await user.click(eventButtons()[0]);

      // The dialog renders title, date, time and description as sibling text
      // nodes in one box, so assert against the box rather than a lone node.
      const details = screen
        .getByRole("button", { name: "Close" })
        .closest("div.max-w-md")!;
      expect(details).toHaveTextContent("Morning Shoot");
      expect(details).toHaveTextContent("B-roll at the park");
    });

    it("closes the details dialog", async () => {
      const user = setup();
      await user.click(eventButtons()[0]);

      await user.click(screen.getByRole("button", { name: "Close" }));

      expect(
        screen.queryByRole("button", { name: "Close" }),
      ).not.toBeInTheDocument();
    });
  });

  describe("the add form", () => {
    it("offers all four fields when adding an event", async () => {
      const user = setup();

      await user.click(screen.getByRole("button", { name: "Add Event" }));

      const form = dialog();
      for (const field of ["title", "date", "time", "description"]) {
        expect(form.querySelector(`[name=${field}]`)).toBeInTheDocument();
      }
    });

    it("uses a date picker for date and a time picker for time", async () => {
      const user = setup();

      await user.click(screen.getByRole("button", { name: "Add Event" }));

      const form = dialog();
      expect(form.querySelector("[name=date]")).toHaveAttribute("type", "date");
      expect(form.querySelector("[name=time]")).toHaveAttribute("type", "time");
    });

    it("requires every field except the description", async () => {
      const user = setup();

      await user.click(screen.getByRole("button", { name: "Add Event" }));

      const form = dialog();
      expect(form.querySelector("[name=title]")).toBeRequired();
      expect(form.querySelector("[name=date]")).toBeRequired();
      expect(form.querySelector("[name=time]")).toBeRequired();
      expect(form.querySelector("[name=description]")).not.toBeRequired();
    });

    it("saves a new event through the server action", async () => {
      const user = await setupAndFill();

      await user.click(screen.getByRole("button", { name: /^Save$/ }));

      await waitFor(() => expect(mockAdd).toHaveBeenCalledTimes(1));
      expect(mockAdd).toHaveBeenCalledWith({
        title: "New Event",
        description: "Something new",
        eventDate: new Date("2026-12-01T09:30").toISOString(),
      });
    });

    it("closes the form once the save succeeds", async () => {
      const user = await setupAndFill();

      await user.click(screen.getByRole("button", { name: /^Save$/ }));

      await waitFor(() =>
        expect(document.querySelector("form")).toBeNull(),
      );
    });

    it("keeps the form open and reports the problem when the save fails", async () => {
      mockAdd.mockRejectedValue(new Error("row-level security violation"));
      const user = await setupAndFill();

      await user.click(screen.getByRole("button", { name: /^Save$/ }));

      expect(
        await screen.findByText("row-level security violation"),
      ).toBeInTheDocument();
      expect(document.querySelector("form")).not.toBeNull();
    });
  });

  describe("the edit form", () => {
    it("fills the edit form with the event's current values", async () => {
      const user = setup();
      await user.click(eventButtons()[1]); // Afternoon Edit, 14:00
      await user.click(screen.getByRole("button", { name: "Edit" }));

      const form = dialog();
      expect(form.querySelector("[name=title]")).toHaveValue("Afternoon Edit");
      expect(form.querySelector("[name=time]")).toHaveValue("14:00");
      expect(form.querySelector("[name=description]")).toHaveValue(
        "Rough cut",
      );
    });

    it("fills the edit date correctly for a daytime event", async () => {
      const user = setup();
      await user.click(eventButtons()[0]); // Morning Shoot, 08:00
      await user.click(screen.getByRole("button", { name: "Edit" }));

      expect(dialog().querySelector("[name=date]")).toHaveValue("2026-11-21");
    });

    // Regression: getValue used toISOString(), which converts to UTC first.
    // An 8pm Pacific event is already the 22nd in UTC, so the form showed the
    // wrong day.
    it("fills the edit date correctly for an evening event", async () => {
      const user = setup();
      await user.click(eventButtons()[2]); // Evening Upload, 20:00
      await user.click(screen.getByRole("button", { name: "Edit" }));

      expect(dialog().querySelector("[name=date]")).toHaveValue("2026-11-21");
    });

    it("updates the event through the server action", async () => {
      const user = setup();
      await user.click(eventButtons()[1]);
      await user.click(screen.getByRole("button", { name: "Edit" }));

      await user.click(screen.getByRole("button", { name: /^Save$/ }));

      await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
      expect(mockUpdate).toHaveBeenCalledWith(
        "evt-afternoon",
        expect.objectContaining({ title: "Afternoon Edit" }),
      );
    });
  });

  describe("deleting", () => {
    it("deletes the selected event through the server action", async () => {
      const user = setup();
      await user.click(eventButtons()[0]);
      await user.click(screen.getByRole("button", { name: "Edit" }));
      await user.click(screen.getByRole("button", { name: "Delete" }));

      await user.click(screen.getByRole("button", { name: "Yes" }));

      await waitFor(() => expect(mockDelete).toHaveBeenCalledWith("evt-morning"));
    });

    it("does not delete when the confirmation is declined", async () => {
      const user = setup();
      await user.click(eventButtons()[0]);
      await user.click(screen.getByRole("button", { name: "Edit" }));
      await user.click(screen.getByRole("button", { name: "Delete" }));

      await user.click(screen.getByRole("button", { name: "No" }));

      expect(mockDelete).not.toHaveBeenCalled();
    });
  });

  describe("exporting", () => {
    it("enables the export button when there are events", () => {
      setup();

      expect(
        screen.getByRole("button", { name: /export calendar/i }),
      ).toBeEnabled();
    });

    it("downloads an .ics file named for today", async () => {
      const createObjectURL = vi.fn(() => "blob:fake");
      const revokeObjectURL = vi.fn();
      vi.stubGlobal("URL", {
        ...URL,
        createObjectURL,
        revokeObjectURL,
      });
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, "click")
        .mockImplementation(() => {});

      const user = setup();
      await user.click(
        screen.getByRole("button", { name: /export calendar/i }),
      );

      expect(createObjectURL).toHaveBeenCalledTimes(1);
      const anchor = click.mock.instances[0] as unknown as HTMLAnchorElement;
      expect(anchor.download).toBe("content-calendar-2026-11-21.ics");
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:fake");

      click.mockRestore();
      vi.unstubAllGlobals();
    });
  });
});

/** Renders the calendar and fills the add form, returning the user handle. */
async function setupAndFill() {
  const user = setup();
  await fillAddForm(user);
  return user;
}
