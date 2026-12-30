import type { NavItem } from '@chirag127/oriz-core';

export const ORIZ_LICENSE = 'MIT';
export const ORIZ_SOURCE_URL = 'https://github.com/chirag127';
export const ORIZ_HOME_URL = 'https://oriz.in/';
export const LEGAL_LINKS: readonly NavItem[] = [
  { label: 'Privacy policy', href: '/legal/privacy/' },
  { label: 'Terms of use', href: '/legal/terms/' },
  { label: 'Cookies', href: '/legal/cookies/' },
];
export const ORIZ_CATEGORIES: readonly NavItem[] = ['read', 'watch', 'play', 'learn', 'tools', 'apps', 'find', 'shop', 'social', 'money', 'health', 'work', 'civic', 'causes', 'travel', 'home', 'tech', 'personal'].map((slug) => ({ label: slug.charAt(0).toUpperCase() + slug.slice(1), href: `${ORIZ_HOME_URL}${slug}/` }));
export const orizFooter = { home: { label: 'Oriz home', href: ORIZ_HOME_URL }, legal: LEGAL_LINKS, license: ORIZ_LICENSE, sourceHref: ORIZ_SOURCE_URL, copyright: 'Oriz' };
export const orizSite = { siteUrl: ORIZ_HOME_URL, lang: 'en-IN', ogImage: `${ORIZ_HOME_URL}pwa-512.png`, organization: { '@context': 'https://schema.org', '@type': 'Organization', name: 'Oriz', url: ORIZ_HOME_URL } };
