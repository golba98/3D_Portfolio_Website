export interface CalendarDay {
  date: Date;
  /** In the month being shown (the rest are the neighbouring months' days, dimmed). */
  inMonth: boolean;
  today: boolean;
}

/** GNOME's calendar always shows six weeks, so its height doesn't jump between months. */
const WEEKS = 6;

export const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export const sameDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** The first of the month `offset` months after `date`'s. */
export const addMonths = (date: Date, offset: number): Date =>
  new Date(date.getFullYear(), date.getMonth() + offset, 1);

/** The same day `days` later (by calendar date, so daylight-saving changes don't matter). */
export const addDays = (date: Date, days: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** Six Sunday-first weeks covering the month that `shown` falls in. */
export function monthGrid(shown: Date, today: Date): CalendarDay[][] {
  const first = new Date(shown.getFullYear(), shown.getMonth(), 1);
  const start = addDays(first, -first.getDay());
  return Array.from({ length: WEEKS }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => {
      const date = addDays(start, week * 7 + day);
      return { date, inMonth: date.getMonth() === first.getMonth(), today: sameDay(date, today) };
    }),
  );
}
