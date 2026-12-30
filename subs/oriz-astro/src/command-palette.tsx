import { OrizCommandPalette } from '@chirag127/oriz-search';
import type { ComponentProps } from 'react';

// Astro resolves this shipped local entry rather than a transitive package from the host root.
export default function CommandPalette(props: ComponentProps<typeof OrizCommandPalette>) {
  return <OrizCommandPalette {...props} />;
}
