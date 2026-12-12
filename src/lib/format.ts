const timeFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

const topBarDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

/** "Sep 23  20:00" — my GNOME top bar: date shown, no weekday, 24-hour clock. */
export const formatTopBarClock = (date: Date): string => `${topBarDate.format(date)}  ${timeFormat.format(date)}`;
export const formatTime = (date: Date): string => timeFormat.format(date);

const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long' });
const monthDay = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric' });
const month = new Intl.DateTimeFormat('en-US', { month: 'long' });

/** "Saturday December 12": the lock screen's date (GNOME's `%A %B %-d`). */
export const formatLockDate = (date: Date): string => `${weekday.format(date)} ${monthDay.format(date)}`;
/** "Saturday": the calendar menu's heading. */
export const formatWeekday = (date: Date): string => weekday.format(date);
/** "December 12 2026": under it (`%B %-d %Y`). */
export const formatLongDate = (date: Date): string => `${monthDay.format(date)} ${date.getFullYear()}`;
/** "December", with the year when it isn't this year's: the calendar's month title. */
export const formatMonthTitle = (shown: Date, today: Date): string =>
  shown.getFullYear() === today.getFullYear() ? month.format(shown) : `${month.format(shown)} ${shown.getFullYear()}`;
