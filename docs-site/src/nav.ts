export interface DocPage {
  label: string;
  href: string;
  blurb: string;
  sections: { id: string; label: string }[];
}
export interface DocGroup {
  label: string;
  items: DocPage[];
}

export const GROUPS: DocGroup[] = [
  {
    label: 'Getting started',
    items: [
      {
        label: 'Introduction',
        href: '/docs/',
        blurb: 'What the data API is and a quick start.',
        sections: [
          { id: 'quick-start', label: 'Quick start' },
          { id: 'how', label: 'How it works' },
          { id: 'why', label: 'Why no backend' },
          { id: 'faq', label: 'FAQ' },
          { id: 'next', label: 'Next steps' },
        ],
      },
      {
        label: 'Overview',
        href: '/docs/api/overview/',
        blurb: 'URLs, CDNs and limits.',
        sections: [
          { id: 'urls', label: 'URLs' },
          { id: 'limits', label: 'Limits' },
        ],
      },
    ],
  },
  {
    label: 'Reference',
    items: [
      {
        label: 'File format',
        href: '/docs/api/schema/',
        blurb: 'The JSON shape every file shares.',
        sections: [
          { id: 'sample', label: 'Sample' },
          { id: 'fields', label: 'Fields' },
        ],
      },
      {
        label: 'Fetching data',
        href: '/docs/api/fetching/',
        blurb: 'Code for the browser, Node, Python and the shell.',
        sections: [
          { id: 'js', label: 'JavaScript' },
          { id: 'python', label: 'Python' },
          { id: 'shell', label: 'Shell' },
          { id: 'tips', label: 'Tips' },
        ],
      },
      {
        label: 'Versioning',
        href: '/docs/api/versioning/',
        blurb: 'Pin a commit and handle schema changes.',
        sections: [
          { id: 'pin', label: 'Pin a commit' },
          { id: 'schema', label: 'Schema changes' },
        ],
      },
      {
        label: 'Datasets',
        href: '/docs/api/datasets/',
        blurb: 'Holidays, IFSC and AMFI NAV, refreshed daily by GitHub Actions.',
        sections: [
          { id: 'envelope', label: 'Envelope' },
          { id: 'holidays', label: 'Holidays' },
          { id: 'ifsc', label: 'IFSC' },
          { id: 'amfi-nav', label: 'AMFI NAV' },
          { id: 'failures', label: 'Failures' },
        ],
      },
    ],
  },
];

export const PAGES: DocPage[] = GROUPS.flatMap((g) => g.items);
export const NAV = PAGES.map(({ label, href }) => ({ label, href }));
export const REPO_URL = 'https://github.com/chirag127/oriz-kit';
export const EDIT_BASE = `${REPO_URL}/edit/main/docs-site/src/pages`;
