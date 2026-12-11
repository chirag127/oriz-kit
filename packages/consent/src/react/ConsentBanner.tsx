'use client';

// The fixed consent card was replaced by the in-flow ConsentBar (0.3.0). The old names stay, so existing
// imports keep working and get the bar.
export { ConsentBar as ConsentBanner, type ConsentBarProps as ConsentBannerProps } from './ConsentBar.js';
