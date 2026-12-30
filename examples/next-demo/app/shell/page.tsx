import { OrizCardGrid, OrizPageFrame, shellClasses } from '@chirag127/oriz-react';
import { buildMetadata } from '@chirag127/oriz-seo';
import { orizFooter } from '@chirag127/oriz-brand';
import { BookOpenIcon, CalculatorIcon, FileTextIcon, WrenchIcon } from 'lucide-react';
import { site } from '@/lib/site';

export const metadata = buildMetadata({
  site,
  page: {
    title: 'Oriz shell parts (React)',
    description: 'The React versions of the Oriz header, sidebar, link cards, table of contents and footer.',
    path: 'shell',
  },
});

const nav = [
  { label: 'Shell', href: '/shell/' },
  { label: 'Guide', href: '/guide/' },
];
const tools = [
  { label: 'Home', href: '/' },
  { label: 'Getting started', href: '/guide/' },
];
const sidebar = {
  items: [{ label: 'Shell parts', href: '/shell/' }],
  groups: [
    {
      label: 'Demo',
      items: [
        { label: 'Home', href: '/' },
        { label: 'Getting started', href: '/guide/' },
      ],
    },
    {
      label: 'Tools (opens and closes)',
      collapsible: true,
      items: tools,
    },
  ],
};
const toc = [
  { id: 'header', label: 'Header' },
  { id: 'cards', label: 'Cards' },
  { id: 'footer', label: 'Footer' },
];
const cards = [
  {
    title: 'Home',
    href: '/',
    description: 'Layout and metadata demonstration.',
    icon: FileTextIcon,
    arrow: true,
  },
  {
    title: 'Getting started',
    href: '/guide/',
    description: 'Using the demo packages.',
    icon: CalculatorIcon,
    badge: 'Guide',
    arrow: true,
  },
  { title: 'Header', href: '#header', description: 'Navigation and theme controls.', icon: BookOpenIcon, arrow: true },
  { title: 'Footer', href: '#footer', description: 'Shared footer and license.', icon: WrenchIcon },
];

export default function ShellPage() {
  return (
    <div className={shellClasses.frame.body}>
      <OrizPageFrame
        currentPath="/shell/"
        header={{ name: 'Oriz kit demo', section: 'Kit demo', homeHref: '/', nav, tools }}
        sidebar={sidebar}
        toc={toc}
        footer={{ ...orizFooter, name: 'Oriz kit demo', blurb: 'React shell parts.', sectionTitle: 'Demo', links: nav, tools }}
      >
        <h1 className="text-3xl font-bold tracking-tight">Oriz shell parts (React)</h1>
        <p className="mt-3 text-lg text-muted-foreground">
          Same HTML and classes as the Astro parts in @chirag127/oriz-astro.
        </p>
        <h2 id="header" className="mt-10 text-xl font-semibold">
          Header
        </h2>
        <p className="mt-2">Ghost nav items, one search button and one theme button of the same height.</p>
        <h2 id="cards" className="mt-10 text-xl font-semibold">
          Cards
        </h2>
        <div className="mt-4">
          <OrizCardGrid items={cards} cols={2} />
        </div>
        <h2 id="footer" className="mt-10 text-xl font-semibold">
          Footer
        </h2>
        <p className="mt-2">Original Oriz code is licensed under MIT; third-party notices still apply.</p>
      </OrizPageFrame>
    </div>
  );
}
