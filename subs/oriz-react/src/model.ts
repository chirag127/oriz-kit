import type { ComponentType } from 'react';
import type { LinkCardItem as CoreLinkCardItem, TaskItem as CoreTaskItem, TaskPanelProps as CoreTaskPanelProps, LandingHeroProps as CoreLandingHeroProps } from '@chirag127/oriz-core';

export * from '@chirag127/oriz-core';
export type IconComponent = ComponentType<{ className?: string }>;
export type LinkCardItem = CoreLinkCardItem<IconComponent>;
export type TaskItem = CoreTaskItem<IconComponent>;
export type TaskPanelProps = CoreTaskPanelProps<IconComponent>;
export type LandingHeroProps = CoreLandingHeroProps<IconComponent>;
