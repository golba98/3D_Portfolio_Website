import { describe, expect, it } from 'vitest';
import { projects } from '../../src/data/projects';
import { searchProjects } from '../../src/lib/projectSearch';
import { searchPortfolio, searchTargetTitle } from '../../src/lib/portfolioSearch';

describe('project discovery', () => {
  it('matches words across capabilities and technologies regardless of case or whitespace', () => {
    expect(searchProjects('  RUST   debugger ').map((project) => project.id)).toEqual(['hp-prime-emulator']);
    expect(searchProjects('save export').map((project) => project.id)).toEqual(['game']);
    expect(searchProjects('no-such-project')).toEqual([]);
  });

  it('combines categories and text without changing the project inventory', () => {
    expect(searchProjects('')).toEqual(projects);
    expect(searchProjects('', 'Systems').map((project) => project.id)).toEqual(['mygui', 'http-server']);
    expect(searchProjects('Rust', 'Systems')).toEqual([]);
  });

  it('keeps app launchers available while exposing individual project destinations', () => {
    expect(searchPortfolio('  ').apps).toHaveLength(6);
    expect(searchPortfolio('  ').projects).toEqual([]);
    expect(searchPortfolio('terminal').apps.map((app) => app.id)).toContain('terminal');
    expect(searchPortfolio('SyncroEdit').projects.map((project) => project.id)).toEqual(['syncroedit']);
    expect(searchPortfolio('no-such-thing')).toEqual({ apps: [], projects: [], best: null });
  });

  it('opens the app a query names on Enter, before projects that merely mention it', () => {
    expect(searchPortfolio('terminal').best).toEqual({ kind: 'app', id: 'terminal' });
    expect(searchPortfolio('  Term ').best).toEqual({ kind: 'app', id: 'terminal' });
    expect(searchPortfolio('files').best).toEqual({ kind: 'app', id: 'files' });
    expect(searchPortfolio('system').best).toEqual({ kind: 'app', id: 'system' });
    expect(searchPortfolio('SyncroEdit').best).toEqual({ kind: 'project', id: 'syncroedit' });
    expect(searchPortfolio('rust debugger').best).toEqual({ kind: 'project', id: 'hp-prime-emulator' });
    expect(searchPortfolio('').best).toBeNull();
    expect(searchPortfolio('no-such-thing').best).toBeNull();
  });

  it('names what Enter opens', () => {
    expect(searchTargetTitle({ kind: 'app', id: 'system' })).toBe('System Info');
    expect(searchTargetTitle({ kind: 'project', id: 'syncroedit' })).toBe(
      projects.find((project) => project.id === 'syncroedit')?.title,
    );
  });
});
