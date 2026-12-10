import type { ComponentType, MouseEventHandler, ReactNode } from 'react';

/** Minimal props required by links rendered inside the shell (compatible with `next/link` and plain `<a>`). */
export interface ShellLinkProps {
  href: string;
  className?: string;
  children?: ReactNode;
  'aria-current'?: 'page' | undefined;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}

/** Custom link component (such as `next/link`) or the native `'a'` tag. */
export type LinkComponent = ComponentType<ShellLinkProps> | 'a';
