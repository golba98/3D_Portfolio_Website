import type { SVGProps } from 'react';
import { ICONS, type SymbolicName } from './symbolicSet';

interface SymbolicProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: SymbolicName;
  size?: number;
  /** Accessible label. Omit for decorative icons (the default). */
  label?: string;
}

/** An Adwaita symbolic icon, drawn in the current text colour. */
export function Symbolic({ name, size = 16, label, ...rest }: SymbolicProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      {...rest}
    >
      {ICONS[name].map((part, i) =>
        part.stroke ? (
          <path
            key={i}
            d={part.d}
            fill="none"
            stroke="currentColor"
            strokeWidth={part.stroke}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <path key={i} d={part.d} fillRule={part.evenOdd ? 'evenodd' : undefined} opacity={part.opacity} />
        ),
      )}
    </svg>
  );
}
