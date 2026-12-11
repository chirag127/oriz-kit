import type { APIRoute } from 'astro';
import { GROUPS } from '../nav';

export const GET: APIRoute = () => {
  const lines = [
    '# Oriz Docs',
    '',
    '> Docs for the oriz.in GitHub JSON data API. Data lives as JSON files in public GitHub repos, served by a CDN. No backend, no API key.',
    '',
  ];
  for (const g of GROUPS) {
    lines.push(`## ${g.label}`, '');
    for (const p of g.items) lines.push(`- [${p.label}](https://oriz.in${p.href}): ${p.blurb}`);
    lines.push('');
  }
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
