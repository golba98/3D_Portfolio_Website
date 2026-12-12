import { create } from 'zustand';
import { isSamePath } from '../data/filesystem';
import type { FsPath } from '../types/filesystem';

const LIMIT = 20;

interface RecentState {
  /** Files opened this visit, newest first: what Files' Recent shows. */
  paths: FsPath[];
  add: (path: FsPath) => void;
}

export const useRecent = create<RecentState>((set) => ({
  paths: [],
  add: (path) =>
    set((state) => ({ paths: [path, ...state.paths.filter((p) => !isSamePath(p, path))].slice(0, LIMIT) })),
}));
