import { HOME_PATH, formatPath, getNode } from '../data/filesystem';
import { useRecent } from '../store/recent';
import type { AppId } from '../types/apps';
import type { FsNode, FsPath } from '../types/filesystem';

export interface FileHit {
  path: FsPath;
  node: FsNode;
}

function* walk(node: FsNode, path: FsPath): Generator<FileHit> {
  if (node.kind !== 'dir') return;
  for (const child of node.children) {
    const childPath = [...path, child.name];
    yield { path: childPath, node: child };
    yield* walk(child, childPath);
  }
}

/**
 * Files and folders under `root` (Home by default) whose names contain every
 * word of the query, as GNOME's Files search provider finds them: names
 * starting with the query first, then shallower paths.
 */
export function searchFiles(query: string, limit = 5, root: FsPath = HOME_PATH): FileHit[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const start = getNode(root);
  if (words.length === 0 || !start) return [];
  const whole = words.join(' ');
  return [...walk(start, root)]
    .filter(({ node }) => words.every((word) => node.name.toLowerCase().includes(word)))
    .map((hit) => ({ hit, prefix: hit.node.name.toLowerCase().startsWith(whole) ? 0 : 1 }))
    .sort((a, b) => a.prefix - b.prefix || a.hit.path.length - b.hit.path.length)
    .slice(0, limit)
    .map(({ hit }) => hit);
}

/** Where a hit lives, for the result's second line: "~/Projects". */
export const hitLocation = (hit: FileHit): string => formatPath(hit.path.slice(0, -1));

/**
 * What opening a hit does: folders open in Files, files open their app (or
 * their link), and plain text opens in Files with a preview.
 */
export function openFileHit(hit: FileHit, openApp: (id: AppId, arg?: string) => void): void {
  const { node, path } = hit;
  if (node.kind === 'file') useRecent.getState().add(path);
  if (node.kind === 'file' && node.opens) openApp(node.opens.app, node.opens.arg);
  else if (node.kind === 'file' && node.href) window.open(node.href, '_blank', 'noopener,noreferrer');
  else openApp('files', path.join('/'));
}
