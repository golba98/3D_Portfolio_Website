import { useLayoutEffect, useRef, useState } from 'react';
import { canStepBackTo } from '../../app/desktopRoute';
import { findProject, projects, projectsSection } from '../../data/projects';
import { HeaderLink } from '../../components/adw/HeaderBar';
import { SplitView } from '../../components/adw/SplitView';
import { useAppFrame } from '../../components/adw/frame';
import { useElementWidth } from '../../hooks/useElementWidth';
import type { AppProps } from '../../types/apps';
import { EarlierProjects } from './EarlierProjects';
import type { ProjectCategory } from '../../types/content';
import { ProjectCatalog } from './ProjectCatalog';
import { ProjectDetail } from './ProjectDetail';
import { Repositories } from './Repositories';
import { initialSelection, titleFor, type Selection } from './selection';
import { Software } from './Software';
import styles from './Projects.module.css';

const SPLIT_MIN_WIDTH = 640;

/** Projects on the desktop is laid out like GNOME Software; the phone keeps its split view. */
export default function Projects(props: AppProps) {
  return useAppFrame()?.kind === 'mobile' ? <PhoneProjects {...props} /> : <Software {...props} />;
}

/** A navigation split view, like GNOME Builder's or Settings'. */
function PhoneProjects({ arg, openApp }: AppProps) {
  const root = useRef<HTMLDivElement>(null);
  const width = useElementWidth(root);
  const collapsed = width > 0 && width < SPLIT_MIN_WIDTH;
  const selection = initialSelection(arg);
  const contentRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ProjectCategory>();

  // Start with the gallery; an explicit launch argument opens a project directly.
  const shown = selection;
  const project = shown ? findProject(shown) : undefined;

  const lastProject = useRef<string | null>(null);
  const catalogTop = useRef(0);
  const sidebarRef = useRef<HTMLElement>(null);
  const sidebarCatalog = collapsed ? sidebarRef : contentRef;
  // A ref, so crossing the split width doesn't re-run the effect below.
  const collapsedNow = useRef(collapsed);
  useLayoutEffect(() => {
    collapsedNow.current = collapsed;
  }, [collapsed]);
  useLayoutEffect(() => {
    if (shown) {
      lastProject.current = shown;
      contentRef.current?.scrollTo(0, 0);
      contentRef.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    } else if (lastProject.current) {
      (collapsedNow.current ? sidebarRef : contentRef).current?.scrollTo(0, catalogTop.current);
      const card = root.current?.querySelector<HTMLElement>(`[data-project-id="${CSS.escape(lastProject.current)}"]`);
      (card ?? root.current?.querySelector('input'))?.focus({ preventScroll: true });
      lastProject.current = null;
    }
  }, [shown]);
  const select = (next: Selection): void => {
    if (!shown) catalogTop.current = sidebarCatalog.current?.scrollTop ?? 0;
    openApp('projects', next);
  };
  const browse = (): void => {
    if (canStepBackTo('#/desktop/projects') && shown) history.back();
    else openApp('projects', '');
  };

  const renderDetail = (value: Selection) => {
    if (value === 'earlier') return <EarlierProjects />;
    if (value === 'repos') return <Repositories />;
    const found = findProject(value);
    return found ? <ProjectDetail key={found.id} project={found} compact={width > 0 && width < 760} /> : null;
  };

  const navRow = (id: Selection, title: string, subtitle: string) => (
    <li key={id}>
      <button
        type="button"
        className={styles.navItem}
        aria-current={shown === id ? 'page' : undefined}
        onClick={() => select(id)}
      >
        <span className={styles.navTitle}>{title}</span>
        <span className={styles.navSub}>{subtitle}</span>
      </button>
    </li>
  );

  const catalog = (
    <ProjectCatalog
      unavailable={Boolean(arg && !selection)}
      query={query}
      category={category}
      onQuery={setQuery}
      onCategory={setCategory}
      onSelect={select}
      collapsed={collapsed}
    />
  );

  const sidebar = (
    <>
      {collapsed ? (
        catalog
      ) : (
        <>
          <button
            type="button"
            className={styles.browseButton}
            aria-current={shown === null ? 'page' : undefined}
            onClick={browse}
          >
            Browse projects <span>{projects.length}</span>
          </button>
          <p className={styles.sidebarLabel}>{projectsSection.heading}</p>
          <ul>{projects.map((p) => navRow(p.id, p.title, p.role))}</ul>
        </>
      )}
      <p className={styles.sidebarLabel}>More</p>
      <ul>
        {navRow('repos', 'All Repositories', 'Public code on GitHub')}
        {navRow('earlier', 'Earlier Projects', 'Previous versions and CV work')}
      </ul>
    </>
  );

  return (
    <SplitView
      ref={root}
      collapsed={collapsed}
      showContent={selection !== null}
      onBack={browse}
      backLabel="All projects"
      sidebarLabel="Projects"
      sidebarWidth={260}
      sidebarHeader={{ title: 'Projects' }}
      sidebarRef={sidebarRef}
      sidebar={sidebar}
      contentHeader={{
        title: shown ? titleFor(shown) : 'Explore the work',
        end: project?.github ? (
          <HeaderLink icon="github" label="View source on GitHub" href={project.github} />
        ) : undefined,
      }}
      content={shown ? renderDetail(shown) : catalog}
      contentRef={contentRef}
    />
  );
}
