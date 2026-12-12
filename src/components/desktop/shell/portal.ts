import { createContext, useContext } from 'react';

/**
 * Where the desktop's menus, popovers and dialogs render: inside the shell (so
 * they take its light or dark style and accent) but outside `<main>`, which
 * goes inert under Activities.
 */
export const ShellPortalContext = createContext<HTMLElement | null>(null);

export const useShellPortal = (): HTMLElement => useContext(ShellPortalContext) ?? document.body;
