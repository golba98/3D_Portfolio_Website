import ui from './adw.module.css';

/** AdwAvatar showing initials. */
export function Avatar({ initials, size, label }: { initials: string; size: number; label?: string }) {
  return (
    <span
      className={ui.avatar}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {initials}
    </span>
  );
}
