import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from '../icons/Icon';
import ui from './adw.module.css';

export type ButtonVariant = 'default' | 'flat' | 'suggested' | 'destructive' | 'osd';

interface Look {
  variant?: ButtonVariant;
  /** .pill: the large rounded buttons on status and detail pages. */
  pill?: boolean;
  /** .circular: an icon in a circle. */
  circular?: boolean;
  icon?: IconName;
  children?: ReactNode;
}

const VARIANT: Record<ButtonVariant, string> = {
  default: '',
  flat: ui.flat ?? '',
  suggested: ui.primary ?? '',
  destructive: ui.destructive ?? '',
  osd: ui.osd ?? '',
};

const classes = ({ variant = 'default', pill, circular }: Look, extra?: string): string =>
  [ui.button, VARIANT[variant], pill && ui.pill, circular && ui.circular, extra].filter(Boolean).join(' ');

/** GtkButton with libadwaita's style classes. Icon-only buttons need an aria-label. */
export function Button({
  variant,
  pill,
  circular,
  icon,
  children,
  className,
  ...rest
}: Look & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={classes({ variant, pill, circular }, className)} {...rest}>
      {icon && <Icon name={icon} size={16} strokeWidth={2} />}
      {children}
    </button>
  );
}

/** A Button that navigates: external links open in a new tab. */
export function LinkButton({
  variant,
  pill,
  circular,
  icon,
  children,
  className,
  href,
  ...rest
}: Look & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const external = !rest.download && /^https?:/.test(href);
  return (
    <a
      className={classes({ variant, pill, circular }, className)}
      href={href}
      target={external ? '_blank' : undefined}
      rel={external ? 'noreferrer' : undefined}
      {...rest}
    >
      {icon && <Icon name={icon} size={16} strokeWidth={2} />}
      {children}
    </a>
  );
}
