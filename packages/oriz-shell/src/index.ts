export * from './client.js';
export { useIsMobile } from './hooks/use-mobile.js';
export { cn } from './lib/utils.js';
export * from './ui/accordion.js';
export * from './ui/alert.js';
export { Badge, badgeVariants } from './ui/badge.js';
export * from './ui/breadcrumb.js';
export { Button, buttonVariants } from './ui/button.js';
export * from './ui/card.js';
export * from './ui/command.js';
export * from './ui/command-palette.js';
export * from './ui/dialog.js';
export * from './ui/dropdown-menu.js';
export * from './ui/input.js';
export * from './ui/label.js';
export * from './ui/native-select.js';
export * from './ui/progress.js';
export * from './ui/separator.js';
export * from './ui/sheet.js';
export * from './ui/sidebar.js';
export * from './ui/skeleton.js';
export * from './ui/tabs.js';
export * from './ui/textarea.js';
export * from './ui/tooltip.js';

export type NavItem = { label: string; href: string };

/** Root legal pages shared by every oriz.in site. */
export const LEGAL_LINKS: readonly NavItem[] = [
  { label: 'Privacy policy', href: '/legal/privacy/' },
  { label: 'Terms of use', href: '/legal/terms/' },
  { label: 'Cookie policy', href: '/legal/cookies/' },
];
