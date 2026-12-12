import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type RefObject,
} from 'react';
import { motion } from 'framer-motion';
import { canStepBackTo, desktopHash } from '../../app/desktopRoute';
import { findProject, projects, projectsSection } from '../../data/projects';
import { Button } from '../../components/adw/Button';
import { HeaderBar, HeaderButton, HeaderLink } from '../../components/adw/HeaderBar';
import { SearchEntry } from '../../components/adw/SearchEntry';
import { StatusPage } from '../../components/adw/StatusPage';
import { ToolbarView } from '../../components/adw/ToolbarView';
import { ViewSwitcher, type View } from '../../components/adw/ViewSwitcher';
import { Symbolic } from '../../components/icons/Symbolic';
import { SPRING, springTransition } from '../../config/motion';
import { useElementWidth } from '../../hooks/useElementWidth';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { projectCategories, searchProjects } from '../../lib/projectSearch';
import type { AppProps } from '../../types/apps';
import type { Project, ProjectCategory } from '../../types/content';
import { EarlierProjects } from './EarlierProjects';
import { ProjectDetail } from './ProjectDetail';
import { Repositories } from './Repositories';
import { initialSelection, type Selection } from './selection';
import { CategoryIcon, SoftwareMark } from './SoftwareMark';
import styles from './Software.module.css';

type Tab = '' | 'repos' | 'earlier';

const TABS: readonly View<Tab>[] = [
  { id: '', label: 'Explore', icon: 'web-browser' },
  { id: 'repos', label: 'Repositories', icon: 'package-x-generic' },
  { id: 'earlier', label: 'Earlier', icon: 'document-open-recent' },
];

/** Below this width the detail page stacks its header. */
const COMPACT_WIDTH = 760;

/** GNOME Software: an Explore page, other views in the header's view switcher, and detail pages. */
export function Software({ arg, openApp }: AppProps) {
  const selection = initialSelection(arg);
  const project = selection && selection !== 'repos' && selection !== 'earlier' ? findProject(selection) : undefined;
  const tab: Tab | null = project ? null : selection === 'repos' || selection === 'earlier' ? selection : '';
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ProjectCategory>();
  const body = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const width = useElementWidth(body);
  const lastProject = useRef<string | null>(null);
  const catalogTop = useRef(0);

  useLayoutEffect(() => {
    const scroller = body.current;
    if (project) {
      lastProject.current = project.id;
      scroller?.scrollTo(0, 0);
      scroller?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    } else if (lastProject.current) {
      scroller?.scrollTo(0, catalogTop.current);
      const card = scroller?.querySelector<HTMLElement>(`[data-project-id="${CSS.escape(lastProject.current)}"]`);
      (card ?? search.current)?.focus({ preventScroll: true });
      lastProject.current = null;
    }
  }, [project]);

  const select = (next: Selection): void => {
    if (!project) catalogTop.current = body.current?.scrollTop ?? 0;
    openApp('projects', next);
  };

  const browse = (): void => {
    if (canStepBackTo('#/desktop/projects') && project) history.back();
    else openApp('projects', '');
  };

  const findInCatalog = (): void => {
    if (tab !== '') openApp('projects', '');
    requestAnimationFrame(() => search.current?.focus());
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
      event.preventDefault();
      findInCatalog();
    } else if (
      event.altKey &&
      event.key === 'ArrowLeft' &&
      project &&
      !(event.target as HTMLElement).closest('input')
    ) {
      event.preventDefault();
      browse();
    }
  };

  const header = project ? (
    <HeaderBar
      title={project.title}
      start={<HeaderButton icon="back" label="Back" onClick={browse} />}
      end={project.github && <HeaderLink icon="github" label="View source on GitHub" href={project.github} />}
    />
  ) : (
    <HeaderBar
      title={
        <ViewSwitcher
          views={TABS}
          current={tab}
          label="Views"
          onSelect={(id) => (id === '' ? browse() : openApp('projects', id))}
        />
      }
      start={<HeaderButton icon="search" label="Search" onClick={findInCatalog} />}
    />
  );

  return (
    <div className={styles.software} onKeyDown={onKeyDown}>
      <ToolbarView top={header} bodyRef={body}>
        {project ? (
          <ProjectDetail key={project.id} project={project} compact={width > 0 && width < COMPACT_WIDTH} software />
        ) : tab === 'repos' ? (
          <Repositories />
        ) : tab === 'earlier' ? (
          <EarlierProjects />
        ) : (
          <Explore
            unavailable={Boolean(arg && !selection)}
            query={query}
            category={category}
            onQuery={setQuery}
            onCategory={setCategory}
            onSelect={select}
            searchRef={search}
          />
        )}
      </ToolbarView>
    </div>
  );
}

interface ExploreProps {
  unavailable: boolean;
  query: string;
  category: ProjectCategory | undefined;
  onQuery: (query: string) => void;
  onCategory: (category: ProjectCategory | undefined) => void;
  onSelect: (id: string) => void;
  searchRef: RefObject<HTMLInputElement | null>;
}

function Explore({ unavailable, query, category, onQuery, onCategory, onSelect, searchRef }: ExploreProps) {
  const results = searchProjects(query, category);
  const filtering = query.trim() !== '' || category !== undefined;
  const featured = projects.filter((p) => p.featured).sort((a, b) => a.featured!.order - b.featured!.order);
  const groups = filtering
    ? [{ title: '', items: results, large: false }]
    : [
        { title: 'Featured projects', items: results.filter((p) => p.featured), large: true },
        { title: 'More projects', items: results.filter((p) => !p.featured), large: false },
      ];

  const open = (event: ReactMouseEvent<HTMLAnchorElement>, id: string): void => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onSelect(id);
  };

  return (
    <section className={styles.explore} aria-labelledby="project-catalog-title">
      <header className={styles.intro}>
        <h2 id="project-catalog-title" className={styles.introTitle}>
          Project library
        </h2>
        <p className={styles.introText}>{projectsSection.lede}</p>
      </header>
      {unavailable && (
        <p role="alert" className={styles.alert}>
          This project link is unavailable. Browse the catalog below.
        </p>
      )}
      <SearchEntry
        ref={searchRef}
        className={styles.search}
        label="Search projects"
        placeholder="Search projects, skills or tools"
        value={query}
        onChange={onQuery}
      />
      {!filtering && <FeaturedCarousel items={featured} onOpen={open} />}
      <div className={styles.categories} role="group" aria-label="Project categories">
        {[undefined, ...projectCategories].map((value) => (
          <button
            key={value ?? 'all'}
            type="button"
            className={styles.category}
            aria-pressed={category === value}
            onClick={() => onCategory(value)}
          >
            <CategoryIcon category={value} />
            <span>{value ?? 'All'}</span>
          </button>
        ))}
      </div>
      <p className={styles.count} role="status">
        {results.length} {results.length === 1 ? 'project' : 'projects'}
      </p>
      {groups.map(
        (group) =>
          group.items.length > 0 && (
            <section key={group.title || 'results'} className={styles.group} aria-label={group.title || undefined}>
              {group.title && <h3 className={styles.groupTitle}>{group.title}</h3>}
              <div className={group.large ? styles.featureGrid : styles.tileGrid}>
                {group.items.map((project) => (
                  <a
                    key={project.id}
                    href={desktopHash('projects', project.id)}
                    data-project-id={project.id}
                    className={group.large ? styles.featureTile : styles.tile}
                    aria-label={`Explore ${project.title}`}
                    onClick={(event) => open(event, project.id)}
                  >
                    {group.large && project.thumbnail ? (
                      <img
                        className={styles.featureShot}
                        src={project.thumbnail.src}
                        alt=""
                        loading="lazy"
                        onError={(event) => {
                          event.currentTarget.hidden = true;
                        }}
                      />
                    ) : (
                      <SoftwareMark category={project.category} size={64} />
                    )}
                    <span className={styles.tileText}>
                      <strong className={styles.tileTitle}>{project.title}</strong>
                      <span className={styles.tileSummary}>{project.role}</span>
                      {group.large && <span className={styles.tileCaption}>{project.category}</span>}
                    </span>
                  </a>
                ))}
              </div>
            </section>
          ),
      )}
      {results.length === 0 && (
        <StatusPage icon="system-search" title="No Projects Found" description="No projects match these filters.">
          <Button
            pill
            onClick={() => {
              onQuery('');
              onCategory(undefined);
            }}
          >
            Clear filters
          </Button>
        </StatusPage>
      )}
    </section>
  );
}

interface CarouselProps {
  items: readonly Project[];
  onOpen: (event: ReactMouseEvent<HTMLAnchorElement>, id: string) => void;
}

/** GsFeaturedCarousel: one banner at a time, with arrows and dots. */
function FeaturedCarousel({ items, onOpen }: CarouselProps) {
  const [index, setIndex] = useState(0);
  const reducedMotion = useReducedMotion();
  const count = items.length;
  if (count === 0) return null;
  const go = (next: number): void => setIndex((next + count) % count);

  return (
    <section
      className={styles.carousel}
      aria-roledescription="carousel"
      aria-label="Featured"
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        go(index + (event.key === 'ArrowLeft' ? -1 : 1));
      }}
    >
      <motion.div
        className={styles.track}
        initial={false}
        animate={{ x: `${-index * 100}%` }}
        transition={reducedMotion ? { duration: 0 } : springTransition(SPRING.overview)}
      >
        {items.map((project, i) => (
          <div
            key={project.id}
            className={styles.slide}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            inert={i !== index}
          >
            <a
              href={desktopHash('projects', project.id)}
              className={styles.banner}
              data-category={project.category}
              onClick={(event) => onOpen(event, project.id)}
            >
              <span className={styles.bannerText}>
                <SoftwareMark category={project.category} size={64} />
                <strong className={styles.bannerTitle}>{project.title}</strong>
                <span className={styles.bannerSummary}>{project.role}</span>
              </span>
              {project.image && (
                <img
                  className={styles.bannerShot}
                  src={project.image.src}
                  alt=""
                  loading="lazy"
                  onError={(event) => {
                    event.currentTarget.hidden = true;
                  }}
                />
              )}
            </a>
          </div>
        ))}
      </motion.div>
      {count > 1 && (
        <>
          <Button
            variant="osd"
            circular
            className={`${styles.arrow} ${styles.previous}`}
            aria-label="Previous featured project"
            onClick={() => go(index - 1)}
          >
            <Symbolic name="go-previous" />
          </Button>
          <Button
            variant="osd"
            circular
            className={`${styles.arrow} ${styles.next}`}
            aria-label="Next featured project"
            onClick={() => go(index + 1)}
          >
            <Symbolic name="go-next" />
          </Button>
          <span className={styles.dots} aria-hidden="true">
            {items.map((project, i) => (
              <span key={project.id} className={styles.dot} data-current={i === index} />
            ))}
          </span>
        </>
      )}
    </section>
  );
}
