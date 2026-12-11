import { afterEach, describe, expect, it, vi } from 'vitest';
import { canStepBackTo, desktopHash, returnTo, writeRoute } from '../../src/app/desktopRoute';
import { useWindows } from '../../src/store/windows';

function fakeBrowser(hash: string, state: unknown = null) {
  const entries = [{ hash, state }];
  let index = 0;
  const hashOf = (url: string): string => url.slice(url.indexOf('#'));
  const current = () => entries[index]!;
  vi.stubGlobal('location', {
    pathname: '/',
    search: '',
    get hash() {
      return current().hash;
    },
  });
  vi.stubGlobal('history', {
    get state() {
      return current().state;
    },
    pushState(next: unknown, _title: string, url: string) {
      entries.splice(index + 1, Infinity, { hash: hashOf(url), state: next });
      index += 1;
    },
    replaceState(next: unknown, _title: string, url: string) {
      entries[index] = { hash: hashOf(url), state: next };
    },
    back() {
      index = Math.max(0, index - 1);
    },
  });
  return { hashes: () => entries.map((entry) => entry.hash), index: () => index };
}

afterEach(() => {
  vi.unstubAllGlobals();
  useWindows.setState({ windows: [], focusedId: null, topZ: 1, overviewOpen: false, snapPreview: null });
});

describe('desktop routes', () => {
  it('builds one canonical hash per destination', () => {
    expect(desktopHash()).toBe('#/desktop');
    expect(desktopHash('about')).toBe('#/desktop/about');
    expect(desktopHash('about', 'ignored')).toBe('#/desktop/about');
    expect(desktopHash('projects', 'a b/c')).toBe('#/desktop/projects/a%20b%2Fc');
  });

  it('steps back onto an entry this page pushed, so Back never lands on a duplicate', () => {
    const browser = fakeBrowser('#/desktop');
    writeRoute('#/desktop/about');
    expect(canStepBackTo('#/desktop')).toBe(true);
    returnTo('#/desktop', true);
    expect(browser.hashes()).toEqual(['#/desktop', '#/desktop/about']);
    expect(browser.index()).toBe(0);
  });

  it('replaces the entry when the one below belongs to an earlier page load', () => {
    const browser = fakeBrowser('#/desktop/about', { previousHash: '#/desktop', pageLoad: 'before-a-reload' });
    expect(canStepBackTo('#/desktop')).toBe(false);
    returnTo('#/desktop', true);
    expect(browser.hashes()).toEqual(['#/desktop']);
  });

  it('pushes when asked to keep the current entry', () => {
    const browser = fakeBrowser('#/desktop/about', null);
    returnTo('#/desktop', false);
    expect(browser.hashes()).toEqual(['#/desktop/about', '#/desktop']);
  });
});

describe('window history', () => {
  it('walks back down the entries as windows close, keeping Forward', () => {
    vi.stubGlobal('window', { innerWidth: 1440, innerHeight: 900 });
    const browser = fakeBrowser('#/desktop');
    const { open, close } = useWindows.getState();
    open('about');
    open('terminal');
    expect(browser.hashes()).toEqual(['#/desktop', '#/desktop/about', '#/desktop/terminal']);

    close('terminal');
    expect(location.hash).toBe('#/desktop/about');
    close('about');
    expect(location.hash).toBe('#/desktop');
    expect(browser.index()).toBe(0);
    expect(browser.hashes()).toHaveLength(3);
  });

  it('ignores focus for a window that has already closed', () => {
    vi.stubGlobal('window', { innerWidth: 1440, innerHeight: 900 });
    const browser = fakeBrowser('#/desktop');
    useWindows.getState().focus('about');
    expect(useWindows.getState().focusedId).toBeNull();
    expect(browser.hashes()).toEqual(['#/desktop']);
  });
});
