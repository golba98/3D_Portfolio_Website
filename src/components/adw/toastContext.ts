import { createContext, useContext } from 'react';

export const ToastContext = createContext<((message: string) => void) | null>(null);

/** Shows a toast in the window, or null where there's no overlay (the phone keeps its inline feedback). */
export const useToast = (): ((message: string) => void) | null => useContext(ToastContext);
