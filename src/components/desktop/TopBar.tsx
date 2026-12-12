import { useId, useRef } from 'react';
import { customisation } from '../../config/customisation';
import { useNow } from '../../hooks/useNow';
import { formatTopBarClock } from '../../lib/format';
import { useShell, type ShellPanel } from '../../store/shell';
import { useWindows } from '../../store/windows';
import { Symbolic } from '../icons/Symbolic';
import { PlacesMenu } from './PlacesMenu';
import { DateMenu } from './shell/DateMenu';
import { QuickSettings } from './shell/QuickSettings';
import { ShellPopover } from './shell/ShellPopover';
import { statusIcons } from './shell/status';
import styles from './TopBar.module.css';

/**
 * GNOME's top bar: Activities (the workspace indicator) and the Places menu,
 * the clock (calendar and notifications), and the system indicators (Quick
 * Settings). With one menu open, pointing at another button switches to it.
 */
export function TopBar() {
  const now = useNow();
  const overviewOpen = useWindows((s) => s.overviewOpen);
  const setOverview = useWindows((s) => s.setOverview);
  const panel = useShell((s) => s.panel);
  const setPanel = useShell((s) => s.setPanel);
  const doNotDisturb = useShell((s) => s.doNotDisturb);
  const wired = useShell((s) => s.wired);
  const volume = useShell((s) => s.volume);
  const icons = statusIcons({ wired, volume });
  const clock = useRef<HTMLButtonElement>(null);
  const system = useRef<HTMLButtonElement>(null);
  const calendarId = useId();
  const quickSettingsId = useId();

  const toggle = (name: ShellPanel) => setPanel(panel === name ? null : name);
  const slideTo = (name: ShellPanel) => () => {
    if (panel !== null && panel !== name) setPanel(name);
  };

  return (
    <header className={styles.topbar} data-black={customisation.blackTopBar} data-overview={overviewOpen}>
      <div className={styles.left}>
        <button
          type="button"
          className={styles.workspaces}
          aria-label="Activities"
          aria-pressed={overviewOpen}
          onClick={() => {
            setPanel(null);
            setOverview(!overviewOpen);
          }}
        >
          <span className={styles.activeWorkspace} aria-hidden="true" />
          <span className={styles.workspace} aria-hidden="true" />
        </button>
        {customisation.placesMenu && <PlacesMenu />}
      </div>

      <button
        ref={clock}
        type="button"
        className={`${styles.button} ${styles.clock}`}
        aria-haspopup="dialog"
        aria-expanded={panel === 'calendar'}
        aria-controls={panel === 'calendar' ? calendarId : undefined}
        onClick={() => toggle('calendar')}
        onPointerEnter={slideTo('calendar')}
      >
        {doNotDisturb && <span className={styles.clockPad} aria-hidden="true" />}
        <time dateTime={now.toISOString()}>{formatTopBarClock(now)}</time>
        {doNotDisturb && <Symbolic name="notifications-disabled" label="Do Not Disturb is on" />}
      </button>
      <ShellPopover
        open={panel === 'calendar'}
        onClose={() => setPanel(null)}
        anchor={clock}
        id={calendarId}
        label="Calendar and notifications"
        className={styles.calendarPopover}
      >
        <DateMenu now={now} />
      </ShellPopover>

      <button
        ref={system}
        type="button"
        className={`${styles.button} ${styles.status}`}
        aria-label="System menu"
        aria-haspopup="dialog"
        aria-expanded={panel === 'quick-settings'}
        aria-controls={panel === 'quick-settings' ? quickSettingsId : undefined}
        onClick={() => toggle('quick-settings')}
        onPointerEnter={slideTo('quick-settings')}
      >
        {icons.map((name) => (
          <Symbolic key={name} name={name} />
        ))}
      </button>
      <ShellPopover
        open={panel === 'quick-settings'}
        onClose={() => setPanel(null)}
        anchor={system}
        id={quickSettingsId}
        label="Quick Settings"
        align="end"
        className={styles.quickSettingsPopover}
      >
        <QuickSettings />
      </ShellPopover>
    </header>
  );
}
