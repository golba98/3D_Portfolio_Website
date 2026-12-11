import { APPS, getApp } from '../apps/registry';
import { findProject } from '../data/projects';
import type { AppDefinition, AppId } from '../types/apps';
import type { Project } from '../types/content';
import { searchProjects } from './projectSearch';

export type SearchTarget = { kind: 'app'; id: AppId } | { kind: 'project'; id: string };

export function searchPortfolio(query: string) {
  const normalized = query.trim().toLowerCase();
  const words = normalized.split(/\s+/).filter(Boolean);
  const apps = APPS.filter((app) => {
    const text = [app.title, app.description, ...app.keywords].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const projects = words.length ? searchProjects(query) : [];
  return { apps, projects, best: bestResult(normalized, apps, projects) };
}

function bestResult(query: string, apps: readonly AppDefinition[], projects: readonly Project[]): SearchTarget | null {
  if (!query) return null;
  const named = apps.find((app) => app.title.toLowerCase().startsWith(query));
  if (named) return { kind: 'app', id: named.id };
  const project = projects.find((p) => p.title.toLowerCase() === query) ?? projects[0];
  if (project) return { kind: 'project', id: project.id };
  const app = apps[0];
  return app ? { kind: 'app', id: app.id } : null;
}

export function searchTargetTitle(target: SearchTarget): string {
  return target.kind === 'project' ? (findProject(target.id)?.title ?? '') : getApp(target.id).title;
}
