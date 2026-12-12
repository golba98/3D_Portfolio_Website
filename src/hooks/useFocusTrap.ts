import { useLayoutEffect, type RefObject } from 'react';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'textarea:not([disabled])',
  'select:not([disabled])',
  '[tabindex]',
]
  .map((selector) => `${selector}:not([tabindex="-1"])`)
  .join(', ');

/** Tab stops: not inside an inert subtree and not hidden. */
const tabStops = (root: HTMLElement): HTMLElement[] =>
  Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.closest('[inert]') && el.getClientRects().length > 0,
  );

/**
 * Keeps Tab / Shift+Tab inside `container` while `active`, and restores focus
 * afterwards. With `trap` off (a non-modal dialog) it only moves focus in and
 * back out.
 */
export function useFocusTrap(container: RefObject<HTMLElement | null>, active: boolean, trap = true): void {
  useLayoutEffect(() => {
    const dialog = container.current;
    if (!active || !dialog) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const firstControl = dialog.querySelector<HTMLElement>('[data-initial-focus]') ?? tabStops(dialog)[0];
    firstControl?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent): void => {
      if (!trap || event.key !== 'Tab' || !container.current) return;
      const items = tabStops(container.current);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (
        previous?.isConnected &&
        (document.activeElement === document.body || dialog.contains(document.activeElement))
      ) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [container, active, trap]);
}
