import { useId, type ReactNode } from 'react';
import ui from './adw.module.css';

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  labelledBy?: string;
}

/** GtkSwitch. */
export function Switch({ checked, onChange, label, labelledBy }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      className={ui.switch}
      aria-checked={checked}
      aria-label={label}
      aria-labelledby={labelledBy}
      onClick={() => onChange(!checked)}
    />
  );
}

interface SwitchRowProps {
  title: ReactNode;
  subtitle?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** AdwSwitchRow: a row with a switch at the end. */
export function SwitchRow({ title, subtitle, checked, onChange }: SwitchRowProps) {
  const id = useId();
  return (
    <li className={ui.actionRow}>
      <span className={ui.rowText}>
        <span id={id} className={ui.rowTitle}>
          {title}
        </span>
        {subtitle && <span className={ui.rowSubtitle}>{subtitle}</span>}
      </span>
      <span className={ui.rowSuffix}>
        <Switch checked={checked} onChange={onChange} labelledBy={id} />
      </span>
    </li>
  );
}
