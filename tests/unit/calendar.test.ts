import { describe, expect, it } from 'vitest';
import { addDays, addMonths, monthGrid, sameDay } from '../../src/lib/calendar';

describe('calendar month grid', () => {
  const today = new Date(2026, 11, 12);

  it('shows six Sunday-first weeks around the month', () => {
    const grid = monthGrid(today, today);
    expect(grid).toHaveLength(6);
    expect(grid.every((week) => week.length === 7)).toBe(true);
    // December 2026 starts on a Tuesday, so the grid opens on Sunday 29 November.
    expect(grid[0]![0]!.date).toEqual(new Date(2026, 10, 29));
    expect(grid[0]![0]!.inMonth).toBe(false);
    expect(grid[0]![2]!.date).toEqual(new Date(2026, 11, 1));
    expect(grid.flat().every((day) => day.date.getDay() === grid.flat().indexOf(day) % 7)).toBe(true);
  });

  it('marks today and only today', () => {
    const days = monthGrid(today, today).flat();
    expect(days.filter((day) => day.today).map((day) => day.date)).toEqual([today]);
    expect(
      monthGrid(addMonths(today, 2), today)
        .flat()
        .some((day) => day.today),
    ).toBe(false);
  });

  it('counts days in the month being shown', () => {
    const february = monthGrid(new Date(2028, 1, 10), today).flat();
    expect(february.filter((day) => day.inMonth)).toHaveLength(29);
  });

  it('steps by calendar dates and months', () => {
    expect(addDays(new Date(2026, 11, 31), 1)).toEqual(new Date(2027, 0, 1));
    expect(addMonths(new Date(2026, 0, 31), 1)).toEqual(new Date(2026, 1, 1));
    expect(sameDay(new Date(2026, 11, 12, 23, 59), today)).toBe(true);
  });
});
