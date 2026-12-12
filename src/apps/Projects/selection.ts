import { findProject } from '../../data/projects';

/** What the content pane shows: a project id, or one of the two list views. */
export type Selection = string | 'earlier' | 'repos';

export function initialSelection(arg?: string): Selection | null {
  if (arg === 'earlier' || arg === 'repos') return arg;
  if (arg && findProject(arg)) return arg;
  return null;
}

export function titleFor(selection: Selection): string {
  if (selection === 'earlier') return 'Earlier Projects';
  if (selection === 'repos') return 'All Repositories';
  return findProject(selection)?.title ?? '';
}
