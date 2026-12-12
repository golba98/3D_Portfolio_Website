import { createContext, type ReactNode, type SVGProps } from 'react';
import type { IconName } from './Icon';

export type SubstituteProps = Omit<SVGProps<SVGSVGElement>, 'name'> & { size: number; label?: string };

/**
 * Draws another icon set's counterpart of a stroke icon, or null to keep the
 * stroke one. The GNOME desktop provides Adwaita's; elsewhere there is none, so
 * the 3D room and the phone never load that set.
 */
export type IconSubstitute = (name: IconName, props: SubstituteProps) => ReactNode;

export const IconSubstituteContext = createContext<IconSubstitute | null>(null);
