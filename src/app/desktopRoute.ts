import type { AppId } from '../types/apps';

// history.back() onto an entry from before a reload would reload the site.
const PAGE_LOAD = Math.random().toString(36).slice(2);

interface RouteState {
  previousHash?: string;
  pageLoad?: string;
}

export function desktopHash(app?: AppId | null, arg?: string): string {
  if (!app) return '#/desktop';
  return app === 'projects' && arg ? `#/desktop/projects/${encodeURIComponent(arg)}` : `#/desktop/${app}`;
}

export function writeRoute(hash: string, replace = false): void {
  if (location.hash === hash) return;
  const url = location.pathname + location.search + hash;
  if (replace) history.replaceState(history.state, '', url);
  else history.pushState({ previousHash: location.hash, pageLoad: PAGE_LOAD } satisfies RouteState, '', url);
}

export function canStepBackTo(hash: string): boolean {
  const state = history.state as RouteState | null;
  return state?.pageLoad === PAGE_LOAD && state.previousHash === hash;
}

// Step back if the entry below already shows `hash`: a duplicate entry would make Back do nothing.
export function returnTo(hash: string, replace: boolean): void {
  if (location.hash === hash) return;
  if (canStepBackTo(hash)) history.back();
  else writeRoute(hash, replace);
}
