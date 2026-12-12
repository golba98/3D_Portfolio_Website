import type { KeyboardEvent } from 'react';

const MENU_ITEMS = '[role^="menuitem"]:not([disabled]), [role="option"]:not([aria-disabled="true"])';

/**
 * Arrow-key movement through a menu or a row of buttons: Up/Down (or
 * Left/Right) step through the items, wrapping; Home/End jump to the ends.
 * Returns an onKeyDown handler for the container.
 */
export function menuKeyHandler(axis: 'vertical' | 'horizontal' = 'vertical', items: string = MENU_ITEMS) {
  const next = axis === 'vertical' ? 'ArrowDown' : 'ArrowRight';
  const previous = axis === 'vertical' ? 'ArrowUp' : 'ArrowLeft';
  return (event: KeyboardEvent<HTMLElement>): void => {
    if (![next, previous, 'Home', 'End'].includes(event.key)) return;
    const list = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(items)).filter(
      (item) => !item.matches(':disabled'),
    );
    if (list.length === 0) return;
    event.preventDefault();
    const current = list.findIndex((item) => item === document.activeElement);
    const index =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? list.length - 1
          : (current + (event.key === next ? 1 : -1) + list.length) % list.length;
    list[index]?.focus();
  };
}
