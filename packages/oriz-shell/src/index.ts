export * from './client.js';
export { cn } from './lib/utils.js';
export * from './ui/alert.js';
export { Badge, badgeVariants } from './ui/badge.js';
export * from './ui/breadcrumb.js';
export { Button, buttonVariants } from './ui/button.js';
export * from './ui/card.js';
export * from './ui/input.js';
export * from './ui/label.js';
export * from './ui/native-select.js';
export * from './ui/progress.js';

export type NavItem = { label: string; href: string };

/** Root legal pages shared by every oriz.in site. */
export const LEGAL_LINKS: readonly NavItem[] = [
  { label: 'Privacy policy', href: '/legal/privacy/' },
  { label: 'Terms of use', href: '/legal/terms/' },
  { label: 'Cookie policy', href: '/legal/cookies/' },
];
