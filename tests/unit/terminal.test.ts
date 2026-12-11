import { expect, it, vi } from 'vitest';
import { COMMANDS, type ShellContext } from '../../src/apps/Terminal/commands';
import { HOME_PATH } from '../../src/data/filesystem';

const context = (overrides: Partial<ShellContext> = {}): ShellContext => ({
  cwd: HOME_PATH,
  setCwd: vi.fn(),
  history: [],
  openApp: vi.fn(),
  clear: vi.fn(),
  uptime: () => 0,
  columns: 80,
  ...overrides,
});

it('opens the root folder in Files as "/", which an empty argument (Home) cannot say', () => {
  const openApp = vi.fn();
  COMMANDS.open!.run(['/'], context({ openApp }));
  expect(openApp).toHaveBeenLastCalledWith('files', '/');
  COMMANDS.open!.run(['Projects'], context({ openApp }));
  expect(openApp).toHaveBeenLastCalledWith('files', `/${[...HOME_PATH, 'Projects'].join('/')}`);
});

it('downloads the CV from contact, as everywhere else on the site', () => {
  const segments = COMMANDS.contact!.run([], context()).flat();
  expect(segments).toContainEqual({ text: 'Resume.pdf', href: '/Resume.pdf', download: true });
});
