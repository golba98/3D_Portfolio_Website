import type { ReactNode } from 'react';
import ui from './adw.module.css';

interface PreferencesGroupProps {
  title?: ReactNode;
  description?: ReactNode;
  /** A widget at the end of the header (a button, say). */
  suffix?: ReactNode;
  /** Rows (ActionRow, SwitchRow) go in a boxed list; set false for other content. */
  boxed?: boolean;
  children: ReactNode;
}

/** AdwPreferencesGroup: a titled boxed list of rows. */
export function PreferencesGroup({ title, description, suffix, boxed = true, children }: PreferencesGroupProps) {
  return (
    <section className={ui.section}>
      {(title || suffix) && (
        <div className={ui.groupHeader}>
          <div>
            {title && <h2 className={ui.groupTitle}>{title}</h2>}
            {description && <p className={ui.groupDescription}>{description}</p>}
          </div>
          {suffix}
        </div>
      )}
      {boxed ? <ul className={ui.list}>{children}</ul> : children}
    </section>
  );
}
