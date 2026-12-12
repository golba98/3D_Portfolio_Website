import { getNode, HOME_PATH, isSamePath } from '../../data/filesystem';
import type { FsFile, FsNode, FsPath } from '../../types/filesystem';

/** Adwaita's full-colour icons, like Nautilus's grid view. */
export function iconFor(node: FsNode): string {
  if (node.kind === 'dir') return '/icons/files/folder.svg';
  return node.binary ? '/icons/files/x-office-document.svg' : '/icons/files/text-x-generic.svg';
}

export const ROOT_NAME = 'Computer';

/** A folder's name as a back button shows it: its last segment, "Home", or "Computer" for the root. */
export function folderName(path: FsPath): string {
  return isSamePath(path, HOME_PATH) ? 'Home' : (path[path.length - 1] ?? ROOT_NAME);
}

/** Files deep links arrive as "home/jordan/Projects", or name a file to preview in its folder. */
export function initialPath(arg?: string): FsPath {
  if (!arg) return HOME_PATH;
  const path = arg.split('/').filter(Boolean);
  const node = getNode(path);
  if (node?.kind === 'dir') return path;
  return node ? path.slice(0, -1) : HOME_PATH;
}

export function initialPreview(arg?: string): FsFile | null {
  const node = arg ? getNode(arg.split('/').filter(Boolean)) : null;
  return node?.kind === 'file' && !node.binary ? node : null;
}

export interface Crumb {
  name: string;
  path: FsPath;
}

/** The path bar's crumbs: from Home, or from the root outside it. */
export function crumbsFor(path: FsPath): { crumbs: Crumb[]; underHome: boolean } {
  const underHome = isSamePath(path.slice(0, HOME_PATH.length), HOME_PATH);
  const crumbs = underHome
    ? path.slice(HOME_PATH.length - 1).map((name, i) => ({
        name: i === 0 ? 'Home' : name,
        path: path.slice(0, HOME_PATH.length + i),
      }))
    : ['', ...path].map((name, i) => ({ name: i === 0 ? ROOT_NAME : name, path: path.slice(0, i) }));
  return { crumbs, underHome };
}
