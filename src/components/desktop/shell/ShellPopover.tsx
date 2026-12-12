import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { TRANSITION } from '../../../config/motion';
import { useFocusTrap } from '../../../hooks/useFocusTrap';
import { useShellPortal } from './portal';
import styles from './ShellPopover.module.css';

/** Gap between the top bar and a menu, and the closest a menu comes to the screen's sides. */
const GAP = 4;
const MARGIN = 6;

interface ShellPopoverProps {
  open: boolean;
  onClose: () => void;
  /** The top-bar button it drops from. Pressing it again is left to the button. */
  anchor: RefObject<HTMLElement | null>;
  id: string;
  label: string;
  role?: 'dialog' | 'menu';
  /** Line up with the button's centre (calendar, Quick Settings) or its left edge (menus). */
  align?: 'center' | 'start' | 'end';
  /** Drop below the button (the top bar's menus) or rise above it (the dock's). */
  placement?: 'below' | 'above';
  className?: string;
  children: ReactNode;
}

/**
 * A GNOME Shell top-bar menu: drops below its button, keeps keyboard focus
 * inside, and closes on Escape (focus back on the button) or a click outside.
 */
export function ShellPopover({ open, ...rest }: ShellPopoverProps) {
  const portal = useShellPortal();
  return createPortal(<AnimatePresence>{open && <Popover {...rest} />}</AnimatePresence>, portal);
}

function Popover({
  onClose,
  anchor,
  id,
  label,
  role = 'dialog',
  align = 'center',
  placement = 'below',
  className,
  children,
}: Omit<ShellPopoverProps, 'open'>) {
  const root = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(0);
  const [top, setTop] = useState(0);
  useFocusTrap(root, true);

  useLayoutEffect(() => {
    const place = (): void => {
      const button = anchor.current?.getBoundingClientRect();
      const menu = root.current;
      if (!button || !menu) return;
      const width = menu.offsetWidth;
      const wanted =
        align === 'start'
          ? button.left
          : align === 'end'
            ? button.right - width
            : button.left + button.width / 2 - width / 2;
      setLeft(Math.round(Math.min(Math.max(MARGIN, wanted), window.innerWidth - width - MARGIN)));
      setTop(Math.round(placement === 'below' ? button.bottom + GAP : button.top - GAP * 2 - menu.offsetHeight));
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchor, align, placement]);

  const latestClose = useRef(onClose);
  useLayoutEffect(() => {
    latestClose.current = onClose;
  });
  useEffect(() => {
    const onPointer = (event: PointerEvent): void => {
      const target = event.target as Node;
      if (root.current?.contains(target) || anchor.current?.contains(target)) return;
      latestClose.current();
    };
    // Escape closes the menu even if focus has dropped out of it (its item went away).
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || (document.activeElement && document.activeElement !== document.body)) return;
      latestClose.current();
      anchor.current?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [anchor]);

  return (
    <motion.div
      ref={root}
      id={id}
      className={`${styles.popover} ${className ?? ''}`}
      role={role}
      aria-label={label}
      aria-modal={role === 'dialog' ? true : undefined}
      style={{ left, top, transformOrigin: placement === 'below' ? '50% 0' : '50% 100%' }}
      initial={{ opacity: 0, y: placement === 'below' ? -6 : 6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: placement === 'below' ? -6 : 6, scale: 0.98 }}
      transition={TRANSITION.popover}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
        anchor.current?.focus({ preventScroll: true });
      }}
    >
      {children}
    </motion.div>
  );
}
