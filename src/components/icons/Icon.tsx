import { useContext, type SVGProps } from 'react';
import { IconSubstituteContext } from './iconSubstitute';
import { ICON_PATHS } from './paths';

export type IconName = keyof typeof ICON_PATHS;

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  size?: number;
  /** Accessible label. Omit for decorative icons (the default). */
  label?: string;
}

/** A stroke icon; on the GNOME desktop its Adwaita symbolic counterpart, where there is one. */
export function Icon({ name, size = 16, label, strokeWidth = 1.8, ...rest }: IconProps) {
  const substitute = useContext(IconSubstituteContext)?.(name, { size, label, ...rest });
  if (substitute) return substitute;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      {...rest}
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
