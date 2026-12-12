import type { ReactNode } from 'react';
import { Symbolic } from '../icons/Symbolic';
import type { SymbolicName } from '../icons/symbolicSet';
import ui from './adw.module.css';

interface StatusPageProps {
  icon?: SymbolicName;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}

/** AdwStatusPage: what an empty view shows. */
export function StatusPage({ icon, title, description, children }: StatusPageProps) {
  return (
    <div className={ui.statusPage}>
      {icon && <Symbolic name={icon} size={128} />}
      <h2 className={ui.statusTitle}>{title}</h2>
      {description && <p className={`${ui.statusDescription} ${ui.muted}`}>{description}</p>}
      {children}
    </div>
  );
}
