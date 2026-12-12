import { useId, useRef, useState, type CSSProperties } from 'react';
import { menuKeyHandler } from '../../../lib/menuKeys';
import { useShell, type QuickToggle } from '../../../store/shell';
import { useWindows } from '../../../store/windows';
import { Symbolic } from '../../icons/Symbolic';
import type { SymbolicName } from '../../icons/symbolicSet';
import { useSystemActions } from '../../shell/systemActions';
import { volumeIcon } from './status';
import menu from './ShellPopover.module.css';
import styles from './QuickSettings.module.css';

interface TileProps {
  icon: SymbolicName;
  title: string;
  subtitle?: string;
  pressed: boolean;
  onToggle: () => void;
}

/** A quick toggle: a pill that fills with the accent while it's on. */
function Tile({ icon, title, subtitle, pressed, onToggle }: TileProps) {
  return (
    <button type="button" className={styles.tile} aria-pressed={pressed} onClick={onToggle}>
      <Symbolic name={icon} />
      <span className={styles.tileText}>
        <span className={styles.tileTitle}>{title}</span>
        {subtitle && <span className={styles.tileSubtitle}>{subtitle}</span>}
      </span>
    </button>
  );
}

interface SliderProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
}

/** GNOME's slider: a thin trough, the accent up to a round handle. */
function Slider({ label, value, onChange }: SliderProps) {
  return (
    <input
      type="range"
      className={styles.range}
      min={0}
      max={100}
      step={1}
      value={value}
      aria-label={label}
      aria-valuetext={`${value}%`}
      style={{ '--value': value } as CSSProperties}
      onChange={(event) => onChange(Number(event.target.value))}
    />
  );
}

/**
 * GNOME's Quick Settings: Settings, Lock and Power at the top, then volume and
 * brightness, then the quick toggles. Power holds the way back to the 3D desk.
 */
export function QuickSettings() {
  const shell = useShell();
  const leave = useSystemActions().find((action) => action.id === 'leave');
  const [powerOpen, setPowerOpen] = useState(false);
  const powerId = useId();
  const unmuteTo = useRef(50);

  const toggle = (name: QuickToggle) => () => shell.toggle(name);
  const close = (): void => shell.setPanel(null);

  return (
    <div className={styles.panel}>
      <div className={styles.system}>
        <button
          type="button"
          className={styles.round}
          aria-label="Settings"
          title="Settings"
          onClick={() => {
            close();
            useWindows.getState().open('system');
          }}
        >
          <Symbolic name="emblem-system" />
        </button>
        <button type="button" className={styles.round} aria-label="Lock" title="Lock" onClick={shell.lock}>
          <Symbolic name="system-lock-screen" />
        </button>
        <button
          type="button"
          className={styles.round}
          aria-label="Power Off / Log Out"
          title="Power Off / Log Out"
          aria-expanded={powerOpen}
          aria-controls={powerId}
          onClick={() => setPowerOpen((open) => !open)}
        >
          <Symbolic name="system-shutdown" />
        </button>
      </div>

      {powerOpen && (
        <div id={powerId} className={styles.submenu} role="menu" aria-label="Power Off" onKeyDown={menuKeyHandler()}>
          <p className={styles.submenuTitle} aria-hidden="true">
            <Symbolic name="system-shutdown" /> Power Off
          </p>
          <button type="button" role="menuitem" className={menu.item} onClick={shell.lock}>
            Suspend
          </button>
          {leave && (
            <button
              type="button"
              role="menuitem"
              className={menu.item}
              onClick={() => {
                close();
                leave.onSelect?.();
              }}
            >
              {leave.label}
            </button>
          )}
        </div>
      )}

      <div className={styles.sliderRow}>
        <button
          type="button"
          className={styles.sliderIcon}
          aria-label={shell.volume > 0 ? 'Mute' : 'Unmute'}
          onClick={() => {
            if (shell.volume > 0) {
              unmuteTo.current = shell.volume;
              shell.setVolume(0);
            } else {
              shell.setVolume(unmuteTo.current);
            }
          }}
        >
          <Symbolic name={volumeIcon(shell.volume)} />
        </button>
        <Slider label="Volume" value={shell.volume} onChange={shell.setVolume} />
      </div>
      <div className={styles.sliderRow}>
        <span className={styles.sliderIcon} aria-hidden="true">
          <Symbolic name="display-brightness" />
        </span>
        <Slider label="Screen brightness" value={shell.brightness} onChange={shell.setBrightness} />
      </div>

      <div className={styles.tiles}>
        <Tile
          icon={shell.wired ? 'network-wired' : 'network-wired-disconnected'}
          title="Wired"
          subtitle={shell.wired ? 'Connected' : undefined}
          pressed={shell.wired}
          onToggle={toggle('wired')}
        />
        <Tile
          icon={shell.wifi ? 'network-wireless' : 'network-wireless-disabled'}
          title="Wi-Fi"
          pressed={shell.wifi}
          onToggle={toggle('wifi')}
        />
        <Tile
          icon={shell.bluetooth ? 'bluetooth-active' : 'bluetooth-disabled'}
          title="Bluetooth"
          pressed={shell.bluetooth}
          onToggle={toggle('bluetooth')}
        />
        <Tile
          icon={shell.nightLight ? 'night-light' : 'night-light-disabled'}
          title="Night Light"
          pressed={shell.nightLight}
          onToggle={toggle('nightLight')}
        />
        <Tile
          icon="dark-mode"
          title="Dark Style"
          pressed={shell.colorScheme === 'dark'}
          onToggle={() => shell.setColorScheme(shell.colorScheme === 'dark' ? 'light' : 'dark')}
        />
        <Tile
          icon="notifications-disabled"
          title="Do Not Disturb"
          pressed={shell.doNotDisturb}
          onToggle={toggle('doNotDisturb')}
        />
      </div>
    </div>
  );
}
