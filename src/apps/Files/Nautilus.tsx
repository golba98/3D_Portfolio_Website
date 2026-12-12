import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { formatPath, getNode, HOME, HOME_PATH, isSamePath } from '../../data/filesystem';
import { HeaderButton } from '../../components/adw/HeaderBar';
import { SearchEntry } from '../../components/adw/SearchEntry';
import { SplitView } from '../../components/adw/SplitView';
import { StatusPage } from '../../components/adw/StatusPage';
import { Symbolic } from '../../components/icons/Symbolic';
import type { SymbolicName } from '../../components/icons/symbolicSet';
import { useElementWidth } from '../../hooks/useElementWidth';
import { searchFiles, type FileHit } from '../../lib/fileSearch';
import { bandBox, itemsInBand, type Box } from '../../lib/rubberBand';
import { useRecent } from '../../store/recent';
import type { AppProps } from '../../types/apps';
import type { FsFile, FsNode, FsPath } from '../../types/filesystem';
import { crumbsFor, iconFor, initialPath, initialPreview } from './places';
import phone from './Files.module.css';
import styles from './Nautilus.module.css';

/** Sidebar places that aren't folders. */
type Place = 'recent' | 'trash';
type Location = FsPath | Place;
type View = 'grid' | 'list';

interface SidebarRow {
  label: string;
  location: Location;
  icon: SymbolicName;
}

const PLACE_NAMES: Record<Place, string> = { recent: 'Recent', trash: 'Trash' };

const SIDEBAR: readonly (readonly SidebarRow[])[] = [
  [{ label: 'Recent', location: 'recent', icon: 'document-open-recent' }],
  [
    { label: 'Home', location: HOME_PATH, icon: 'user-home' },
    ...HOME.children
      .filter((child) => child.kind === 'dir')
      .map((child): SidebarRow => ({ label: child.name, location: [...HOME_PATH, child.name], icon: 'folder' })),
    { label: 'Trash', location: 'trash', icon: 'user-trash' },
  ],
];

/** Below this window width the sidebar hides behind a button. */
const SPLIT_MIN_WIDTH = 560;
/** A press that moves less than this is a click, not a rubber band. */
const BAND_SLOP = 4;
const VIEW_KEY = 'files-view';

const sameLocation = (a: Location, b: Location): boolean =>
  typeof a === 'string' || typeof b === 'string' ? a === b : isSamePath(a, b);

const keyOf = (hit: FileHit): string => hit.path.join('/');

function savedView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

/** GLib's g_format_size: decimal units. */
function formatSize(node: FsNode): string {
  if (node.kind === 'dir') return node.children.length === 1 ? '1 item' : `${node.children.length} items`;
  if (node.binary) return '—';
  const bytes = new TextEncoder().encode(node.content).length;
  if (bytes < 1000) return bytes === 1 ? '1 byte' : `${bytes} bytes`;
  return bytes < 1e6 ? `${(bytes / 1000).toFixed(1)} kB` : `${(bytes / 1e6).toFixed(1)} MB`;
}

function formatType(node: FsNode): string {
  if (node.kind === 'dir') return 'Folder';
  const ext = node.name.split('.').pop()?.toLowerCase();
  if (ext === 'pdf') return 'PDF document';
  if (ext === 'md') return 'Markdown';
  return node.binary ? 'Document' : 'Text';
}

/** What Nautilus's floating bar says about the selection. */
function selectionSummary(hits: readonly FileHit[]): string {
  const [only] = hits;
  if (hits.length !== 1 || !only) return `${hits.length} items selected`;
  const { node } = only;
  if (node.kind === 'dir') return `“${node.name}” selected (containing ${formatSize(node)})`;
  return node.binary ? `“${node.name}” selected` : `“${node.name}” selected (${formatSize(node)})`;
}

function folderEntries(folder: FsPath | null): FileHit[] {
  const node = folder && getNode(folder);
  if (!folder || node?.kind !== 'dir') return [];
  return node.children.map((child) => ({ path: [...folder, child.name], node: child }));
}

/** GNOME Files (Nautilus) on the desktop: places, a path bar, grid and list views, and selection. */
export function Nautilus({ arg, openApp }: AppProps) {
  const root = useRef<HTMLDivElement>(null);
  const width = useElementWidth(root);
  const collapsed = width > 0 && width < SPLIT_MIN_WIDTH;
  const [showPlaces, setShowPlaces] = useState(false);
  const [location, setLocation] = useState<Location>(() => initialPath(arg));
  const [back, setBack] = useState<Location[]>([]);
  const [forward, setForward] = useState<Location[]>([]);
  const [preview, setPreview] = useState<FsFile | null>(() => initialPreview(arg));
  const [view, setView] = useState<View>(savedView);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [focus, setFocus] = useState(0);
  const [anchor, setAnchor] = useState(0);
  const [band, setBand] = useState<Box | null>(null);
  const recent = useRecent((state) => state.paths);
  const addRecent = useRecent((state) => state.add);
  const scroller = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const drag = useRef<{ x: number; y: number; boxes: Box[]; base: readonly string[]; id: number } | null>(null);
  const pointerType = useRef('mouse');

  const folder = typeof location === 'string' ? null : location;
  const found = searching && query.trim() !== '';
  const entries: FileHit[] = found
    ? searchFiles(query, Infinity, folder ?? HOME_PATH)
    : location === 'recent'
      ? recent.flatMap((path) => {
          const node = getNode(path);
          return node ? [{ path, node }] : [];
        })
      : folderEntries(folder);
  const selectedSet = new Set(selected);
  const selectedHits = entries.filter((hit) => selectedSet.has(keyOf(hit)));

  useEffect(() => {
    if (searching) search.current?.focus();
  }, [searching]);

  const resetView = (): void => {
    setSelected([]);
    setFocus(0);
    setAnchor(0);
    setPreview(null);
  };

  const closeSearch = (): void => {
    setSearching(false);
    setQuery('');
  };

  const navigate = (next: Location): void => {
    setShowPlaces(false);
    closeSearch();
    if (sameLocation(next, location)) return;
    setBack((b) => [...b, location]);
    setForward([]);
    setLocation(next);
    resetView();
  };

  const goBack = (): void => {
    const previous = back[back.length - 1];
    if (!previous) return;
    closeSearch();
    setBack(back.slice(0, -1));
    setForward((f) => [location, ...f]);
    setLocation(previous);
    resetView();
  };

  const goForward = (): void => {
    const next = forward[0];
    if (!next) return;
    closeSearch();
    setForward(forward.slice(1));
    setBack((b) => [...b, location]);
    setLocation(next);
    resetView();
  };

  const open = (hit: FileHit): void => {
    const { node, path } = hit;
    if (node.kind === 'dir') return navigate(path);
    addRecent(path);
    if (node.opens) openApp(node.opens.app, node.opens.arg);
    else if (node.href) window.open(node.href, '_blank', 'noopener,noreferrer');
    else setPreview(node);
  };

  const changeView = (next: View): void => {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // Private mode: the choice lasts until the window closes.
    }
  };

  const range = (from: number, to: number): string[] =>
    entries.slice(Math.min(from, to), Math.max(from, to) + 1).map(keyOf);

  const toggle = (index: number): void => {
    const hit = entries[index];
    if (!hit) return;
    const key = keyOf(hit);
    setSelected(selectedSet.has(key) ? selected.filter((k) => k !== key) : [...selected, key]);
    setAnchor(index);
  };

  /** Moves keyboard focus; plain arrows select the item, Shift extends, Ctrl only moves. */
  const moveFocus = (index: number, mode: 'replace' | 'extend' | 'none'): void => {
    const hit = entries[index];
    if (!hit) return;
    setFocus(index);
    list.current?.querySelectorAll<HTMLElement>('[role="option"]')[index]?.focus();
    if (mode === 'replace') {
      setSelected([keyOf(hit)]);
      setAnchor(index);
    } else if (mode === 'extend') setSelected(range(anchor, index));
  };

  /** Items per row in the grid, read from where the items wrapped. */
  const columns = (): number => {
    const items = list.current?.querySelectorAll<HTMLElement>('[role="option"]');
    const first = items?.[0];
    if (view === 'list' || !items || !first) return 1;
    let count = 0;
    for (const item of items) {
      if (item.offsetTop !== first.offsetTop) break;
      count++;
    }
    return Math.max(1, count);
  };

  const onListKey = (event: ReactKeyboardEvent<HTMLUListElement>): void => {
    const last = entries.length - 1;
    if (last < 0) return;
    const step: Record<string, number> = { ArrowUp: -columns(), ArrowDown: columns() };
    if (view === 'grid') Object.assign(step, { ArrowLeft: -1, ArrowRight: 1 });
    const move = step[event.key];
    const target =
      move !== undefined
        ? Math.min(last, Math.max(0, focus + move))
        : event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? last
            : null;
    const mod = event.ctrlKey || event.metaKey;
    if (target !== null) {
      event.preventDefault();
      moveFocus(target, event.shiftKey ? 'extend' : mod ? 'none' : 'replace');
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const hit = entries[focus];
      if (hit) open(hit);
    } else if (event.key === ' ') {
      event.preventDefault();
      toggle(focus);
    } else if (mod && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      setSelected(entries.map(keyOf));
    } else if (event.key === 'Escape' && selected.length > 0) {
      event.preventDefault();
      event.stopPropagation();
      setSelected([]);
    }
  };

  // Rubber-band selection: mouse and pen only, so touch still scrolls.
  const contentPoint = (event: ReactPointerEvent): { x: number; y: number } => {
    const el = scroller.current;
    const box = el?.getBoundingClientRect();
    if (!el || !box) return { x: 0, y: 0 };
    return { x: event.clientX - box.left + el.scrollLeft, y: event.clientY - box.top + el.scrollTop };
  };

  const startBand = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const el = scroller.current;
    if (!el || event.button !== 0 || event.pointerType === 'touch') return;
    if ((event.target as HTMLElement).closest('[role="option"], button, a, input')) return;
    const origin = el.getBoundingClientRect();
    const boxes = [...el.querySelectorAll<HTMLElement>('[role="option"]')].map((item) => {
      const r = item.getBoundingClientRect();
      const dx = el.scrollLeft - origin.left;
      const dy = el.scrollTop - origin.top;
      return { left: r.left + dx, top: r.top + dy, right: r.right + dx, bottom: r.bottom + dy };
    });
    const additive = event.ctrlKey || event.metaKey || event.shiftKey;
    drag.current = { ...contentPoint(event), boxes, base: additive ? selected : [], id: event.pointerId };
    if (!additive) setSelected([]);
    el.setPointerCapture(event.pointerId);
    event.preventDefault();
    list.current?.focus({ preventScroll: true });
  };

  const moveBand = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const start = drag.current;
    if (!start || event.pointerId !== start.id) return;
    const { x, y } = contentPoint(event);
    if (!band && Math.hypot(x - start.x, y - start.y) < BAND_SLOP) return;
    const box = bandBox(start.x, start.y, x, y);
    setBand(box);
    const hits = itemsInBand(box, start.boxes).flatMap((i) => (entries[i] ? [keyOf(entries[i])] : []));
    setSelected([...new Set([...start.base, ...hits])]);
  };

  const endBand = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    setBand(null);
  };

  const onRootKey = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const mod = event.ctrlKey || event.metaKey;
    // In a text field, Alt+arrows move the caret by word (macOS).
    if (event.altKey && (event.target as HTMLElement).closest('input, textarea')) return;
    if (event.altKey && event.key === 'ArrowLeft') goBack();
    else if (event.altKey && event.key === 'ArrowRight') goForward();
    else if (event.altKey && event.key === 'ArrowUp' && folder && folder.length > 0) navigate(folder.slice(0, -1));
    else if (mod && event.key.toLowerCase() === 'f') setSearching(true);
    else if (mod && event.key === '1') changeView('list');
    else if (mod && event.key === '2') changeView('grid');
    else return;
    event.preventDefault();
  };

  const placeName = typeof location === 'string' ? PLACE_NAMES[location] : null;
  const { crumbs, underHome } = folder ? crumbsFor(folder) : { crumbs: [], underHome: false };
  const pathBar = (
    <nav className={phone.pathBar} aria-label={`Location: ${placeName ?? formatPath(folder ?? HOME_PATH)}`}>
      {placeName ? (
        <span className={`${phone.crumb} ${styles.placeCrumb}`} aria-current="location">
          <Symbolic name={location === 'recent' ? 'document-open-recent' : 'user-trash'} />
          {placeName}
        </span>
      ) : (
        crumbs.map((crumb, i) => (
          <span key={crumb.path.join('/')} className={phone.crumbWrap}>
            {i > 0 && (
              <span className={phone.crumbSep} aria-hidden="true">
                /
              </span>
            )}
            <button
              type="button"
              className={phone.crumb}
              aria-current={i === crumbs.length - 1 ? 'location' : undefined}
              onClick={() => navigate(crumb.path)}
            >
              {i === 0 && underHome && <Symbolic name="user-home" />}
              {crumb.name}
            </button>
          </span>
        ))
      )}
    </nav>
  );

  const searchBar = (
    <SearchEntry
      ref={search}
      className={styles.search}
      label={folder ? 'Search current folder' : 'Search everywhere'}
      placeholder={folder ? 'Search current folder' : 'Search everywhere'}
      value={query}
      onChange={(value) => {
        setQuery(value);
        setSelected([]);
        setFocus(0);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) {
          event.preventDefault();
          event.stopPropagation();
          closeSearch();
        } else if (event.key === 'ArrowDown' || event.key === 'Enter') {
          event.preventDefault();
          if (event.key === 'Enter' && entries[0]) open(entries[0]);
          else moveFocus(0, 'replace');
        }
      }}
    />
  );

  const sidebar = SIDEBAR.map((group, g) => (
    <ul key={g} className={styles.places}>
      {group.map((row) => (
        <li key={row.label}>
          <button
            type="button"
            className={styles.place}
            aria-current={sameLocation(row.location, location) && !found ? 'location' : undefined}
            onClick={() => navigate(row.location)}
          >
            <Symbolic name={row.icon} />
            <span>{row.label}</span>
          </button>
        </li>
      ))}
    </ul>
  ));

  const empty = found ? (
    <StatusPage icon="system-search" title="No Results Found" description="Try a different search." />
  ) : location === 'recent' ? (
    <StatusPage icon="document-open-recent" title="No Recent Files" />
  ) : location === 'trash' ? (
    <StatusPage icon="user-trash" title="Trash is Empty" />
  ) : (
    <StatusPage icon="folder" title="Folder is Empty" />
  );

  const listLabel = found
    ? `Search results for “${query.trim()}”`
    : (placeName ?? `Contents of ${formatPath(folder ?? HOME_PATH)}`);

  const content = (
    <div className={styles.body} data-preview={preview !== null}>
      <div className={styles.pane}>
        <div
          ref={scroller}
          className={styles.scroller}
          onPointerDown={startBand}
          onPointerMove={moveBand}
          onPointerUp={endBand}
          onPointerCancel={endBand}
        >
          {entries.length === 0 ? (
            empty
          ) : (
            <>
              {view === 'list' && (
                <div className={styles.columns} aria-hidden="true">
                  <span>Name</span>
                  <span>Size</span>
                  <span>Type</span>
                </div>
              )}
              <ul
                ref={list}
                role="listbox"
                aria-multiselectable="true"
                aria-label={listLabel}
                aria-orientation={view === 'list' ? 'vertical' : undefined}
                className={view === 'grid' ? styles.grid : styles.list}
                tabIndex={-1}
                onKeyDown={onListKey}
              >
                {entries.map((hit, i) => {
                  const { node } = hit;
                  const key = keyOf(hit);
                  return (
                    <li
                      key={key}
                      role="option"
                      aria-selected={selectedSet.has(key)}
                      aria-label={node.kind === 'dir' ? `${node.name}, folder` : node.name}
                      tabIndex={i === focus ? 0 : -1}
                      className={styles.item}
                      title={found ? formatPath(hit.path) : undefined}
                      onPointerDown={(event) => {
                        pointerType.current = event.pointerType;
                      }}
                      onFocus={() => setFocus(i)}
                      onClick={(event) => {
                        if (pointerType.current === 'touch') return open(hit);
                        if (event.ctrlKey || event.metaKey) return toggle(i);
                        if (event.shiftKey) return setSelected(range(anchor, i));
                        setSelected([key]);
                        setAnchor(i);
                      }}
                      onDoubleClick={() => open(hit)}
                    >
                      <img
                        className={styles.icon}
                        src={iconFor(node)}
                        alt=""
                        width={view === 'grid' ? 96 : 32}
                        height={view === 'grid' ? 96 : 32}
                        draggable={false}
                      />
                      <span className={styles.name}>
                        {node.name}
                        {found && view === 'list' && (
                          <span className={styles.where}>{formatPath(hit.path.slice(0, -1))}</span>
                        )}
                      </span>
                      {view === 'list' && (
                        <>
                          <span className={styles.detail}>{formatSize(node)}</span>
                          <span className={styles.detail}>{formatType(node)}</span>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {band && (
            <div
              className={styles.band}
              style={{
                transform: `translate(${band.left}px, ${band.top}px)`,
                width: band.right - band.left,
                height: band.bottom - band.top,
              }}
            />
          )}
        </div>
        {selectedHits.length > 0 && (
          <p className={styles.floatingBar} aria-hidden="true">
            {selectionSummary(selectedHits)}
          </p>
        )}
      </div>
      {preview && (
        <aside className={phone.preview} aria-label={`Preview of ${preview.name}`}>
          <header className={phone.previewHeader}>
            <h3>{preview.name}</h3>
            <HeaderButton icon="close" label="Close preview" onClick={() => setPreview(null)} />
          </header>
          <pre className={phone.previewText}>{preview.content}</pre>
        </aside>
      )}
    </div>
  );

  return (
    <div className={styles.app} onKeyDown={onRootKey}>
      <SplitView
        ref={root}
        collapsed={collapsed}
        showContent={!showPlaces}
        onBack={() => setShowPlaces(true)}
        backLabel="Show sidebar"
        backIcon="sidebar"
        gestureBack={false}
        sidebarLabel="Places"
        sidebarWidth={220}
        sidebarHeader={{ title: 'Files' }}
        sidebar={sidebar}
        contentHeader={{
          title: searching ? searchBar : pathBar,
          start: (
            <>
              <HeaderButton icon="back" label="Back" onClick={goBack} disabled={back.length === 0} />
              <HeaderButton icon="chevron" label="Forward" onClick={goForward} disabled={forward.length === 0} />
            </>
          ),
          end: (
            <>
              <HeaderButton
                icon="search"
                label="Search"
                aria-pressed={searching}
                onClick={() => (searching ? closeSearch() : setSearching(true))}
              />
              <HeaderButton
                icon="file"
                symbolic={view === 'grid' ? 'view-list' : 'view-grid'}
                label={view === 'grid' ? 'Show List' : 'Show Grid'}
                onClick={() => changeView(view === 'grid' ? 'list' : 'grid')}
              />
            </>
          ),
        }}
        content={content}
      />
    </div>
  );
}
