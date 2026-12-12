import { Symbolic } from '../../components/icons/Symbolic';
import type { SymbolicName } from '../../components/icons/symbolicSet';
import type { ProjectCategory } from '../../types/content';
import styles from './Software.module.css';

const CATEGORY_ICONS: Record<ProjectCategory, SymbolicName> = {
  'Developer tools': 'applications-engineering',
  'Web apps': 'web-browser',
  Research: 'applications-science',
  Games: 'applications-games',
  Systems: 'applications-system',
};

/** A category's glyph, or the app grid for "All". */
export function CategoryIcon({ category, size = 16 }: { category: ProjectCategory | undefined; size?: number }) {
  return <Symbolic name={category ? CATEGORY_ICONS[category] : 'view-app-grid'} size={size} />;
}

/** A project's icon: its category's glyph on a tinted tile, as GNOME Software shows apps. */
export function SoftwareMark({ category, size }: { category: ProjectCategory; size: number }) {
  return (
    <span
      className={styles.mark}
      data-category={category}
      style={{ width: size, height: size, borderRadius: size * 0.22 }}
      aria-hidden="true"
    >
      <CategoryIcon category={category} size={Math.round(size * 0.5)} />
    </span>
  );
}
