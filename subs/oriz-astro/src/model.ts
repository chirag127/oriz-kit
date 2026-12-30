import type { ComponentType } from 'react';
import type { HeaderProps, LinkCardItem as CoreLinkCardItem, TaskItem as CoreTaskItem, TaskPanelProps as CoreTaskPanelProps, LandingHeroProps as CoreLandingHeroProps } from '@chirag127/oriz-core';
export * from '@chirag127/oriz-core';
export type IconComponent = ComponentType<{ className?: string }>;
export type LinkCardItem = CoreLinkCardItem<IconComponent>;
export type TaskItem = CoreTaskItem<IconComponent>;
export type TaskPanelProps = CoreTaskPanelProps<IconComponent>;
export type LandingHeroProps = CoreLandingHeroProps<IconComponent>;

/** Search options that can safely cross an Astro hydration boundary. */
export type AstroSearchConfig = {
  /** Runtime Pagefind directory, including the deployment's base path when needed. */
  bundlePath?: string;
  placeholder?: string;
};

export type AstroHeaderProps = HeaderProps & {
  /** Defaults to the built-in page palette. False removes both its opener and its client island. */
  search?: boolean | AstroSearchConfig;
};
