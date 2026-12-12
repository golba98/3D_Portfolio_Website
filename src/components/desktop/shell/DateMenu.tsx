import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { WEEKDAY_INITIALS, WEEKDAY_NAMES, addDays, addMonths, monthGrid, sameDay } from '../../../lib/calendar';
import { formatLongDate, formatMonthTitle, formatWeekday } from '../../../lib/format';
import { useShell } from '../../../store/shell';
import { Symbolic } from '../../icons/Symbolic';
import styles from './DateMenu.module.css';

const dayLabel = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

/**
 * The clock's menu: notifications on the left (there are none), today and a
 * month calendar on the right, like GNOME's date menu.
 */
export function DateMenu({ now }: { now: Date }) {
  const doNotDisturb = useShell((s) => s.doNotDisturb);
  const toggle = useShell((s) => s.toggle);
  const [selected, setSelected] = useState(now);
  const [shown, setShown] = useState(() => addMonths(now, 0));
  const grid = useRef<HTMLDivElement>(null);
  const dndId = useId();
  const weeks = monthGrid(shown, now);

  // A new month replaces the focused button: focus the day as soon as it exists, before the next key.
  const focusDay = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!focusDay.current) return;
    grid.current?.querySelector<HTMLElement>(`[data-day="${focusDay.current}"]`)?.focus({ preventScroll: true });
    focusDay.current = null;
  });

  const select = (date: Date, focus: boolean): void => {
    setSelected(date);
    if (date.getMonth() !== shown.getMonth() || date.getFullYear() !== shown.getFullYear())
      setShown(addMonths(date, 0));
    if (focus) focusDay.current = date.toDateString();
  };

  const onGridKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    const moves: Record<string, () => Date> = {
      ArrowLeft: () => addDays(selected, -1),
      ArrowRight: () => addDays(selected, 1),
      ArrowUp: () => addDays(selected, -7),
      ArrowDown: () => addDays(selected, 7),
      Home: () => addDays(selected, -selected.getDay()),
      End: () => addDays(selected, 6 - selected.getDay()),
      PageUp: () => new Date(selected.getFullYear(), selected.getMonth() - 1, Math.min(selected.getDate(), 28)),
      PageDown: () => new Date(selected.getFullYear(), selected.getMonth() + 1, Math.min(selected.getDate(), 28)),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    select(move(), true);
  };

  const monthTitle = formatMonthTitle(shown, now);
  // The one day Tab lands on: the selected day if it's in view, else today, else the 1st.
  const inView = (date: Date): boolean =>
    date.getMonth() === shown.getMonth() && date.getFullYear() === shown.getFullYear();
  const tabStop = inView(selected) ? selected : inView(now) ? now : shown;

  return (
    <div className={styles.menu}>
      <section className={styles.messages} aria-label="Notifications">
        <div className={styles.placeholderBox}>
          <div className={styles.placeholder}>
            <Symbolic name="preferences-system-notifications" size={64} />
            <p>No Notifications</p>
          </div>
        </div>
        <div className={styles.messageFooter}>
          <span id={dndId}>Do Not Disturb</span>
          <button
            type="button"
            role="switch"
            className={styles.switch}
            aria-checked={doNotDisturb}
            aria-labelledby={dndId}
            onClick={() => toggle('doNotDisturb')}
          />
        </div>
      </section>
      <div className={styles.side}>
        <button
          type="button"
          className={styles.today}
          aria-label={`Today, ${dayLabel.format(now)}`}
          data-initial-focus
          onClick={() => {
            setShown(addMonths(now, 0));
            setSelected(now);
          }}
        >
          <span className={styles.weekday}>{formatWeekday(now)}</span>
          <span className={styles.date}>{formatLongDate(now)}</span>
        </button>
        <div className={styles.calendar}>
          <div className={styles.monthBar}>
            <button
              type="button"
              className={styles.pager}
              aria-label="Previous month"
              onClick={() => setShown(addMonths(shown, -1))}
            >
              <Symbolic name="pan-start" />
            </button>
            <span className={styles.month} aria-live="polite">
              {monthTitle}
            </span>
            <button
              type="button"
              className={styles.pager}
              aria-label="Next month"
              onClick={() => setShown(addMonths(shown, 1))}
            >
              <Symbolic name="pan-end" />
            </button>
          </div>
          <div ref={grid} className={styles.grid} role="grid" aria-label={monthTitle} onKeyDown={onGridKey}>
            <div className={styles.row} role="row">
              {WEEKDAY_INITIALS.map((initial, i) => (
                <span key={i} className={styles.heading} role="columnheader" aria-label={WEEKDAY_NAMES[i]}>
                  {initial}
                </span>
              ))}
            </div>
            {weeks.map((week) => (
              <div key={week[0]!.date.toDateString()} className={styles.row} role="row">
                {week.map(({ date, inMonth, today }) => {
                  const isSelected = sameDay(date, selected);
                  return (
                    <span key={date.toDateString()} role="gridcell" aria-selected={isSelected}>
                      <button
                        type="button"
                        className={styles.day}
                        data-day={date.toDateString()}
                        data-other-month={!inMonth || undefined}
                        data-today={today || undefined}
                        data-selected={isSelected || undefined}
                        aria-current={today ? 'date' : undefined}
                        aria-label={dayLabel.format(date)}
                        tabIndex={sameDay(date, tabStop) && inMonth ? 0 : -1}
                        onClick={() => select(date, false)}
                      >
                        {date.getDate()}
                      </button>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
