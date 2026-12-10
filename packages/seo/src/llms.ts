export interface LlmsEntry {
  readonly label: string;
  readonly href: string;
  readonly summary?: string;
}

export interface LlmsSection {
  readonly heading: string;
  readonly entries: readonly LlmsEntry[];
}

export interface LlmsDocument {
  readonly name: string;
  readonly tagline: string;
  readonly siteUrl: string | URL;
  readonly intro?: readonly string[];
  readonly sections: readonly LlmsSection[];
  readonly optional?: readonly LlmsEntry[];
}

/**
 * Formats an `llms.txt` document following the llmstxt.org proposal.
 * Relative entry hrefs are resolved against `doc.siteUrl`.
 */
export function buildLlmsTxt(doc: LlmsDocument): string {
  const base = doc.siteUrl instanceof URL ? doc.siteUrl : new URL(doc.siteUrl);
  const abs = (href: string): string => new URL(href, base).href;
  const formatEntry = (entry: LlmsEntry): string => {
    const summary = entry.summary?.trim();
    return `- [${entry.label}](${abs(entry.href)})${summary ? `: ${summary}` : ''}`;
  };

  const lines: string[] = [`# ${doc.name}`, '', `> ${doc.tagline}`];

  if (doc.intro && doc.intro.length > 0) {
    lines.push('', ...doc.intro);
  }

  for (const section of doc.sections) {
    if (section.entries.length === 0) {
      continue;
    }
    lines.push('', `## ${section.heading}`, '');
    for (const entry of section.entries) {
      lines.push(formatEntry(entry));
    }
  }

  if (doc.optional && doc.optional.length > 0) {
    lines.push('', '## Optional', '');
    for (const entry of doc.optional) {
      lines.push(formatEntry(entry));
    }
  }

  return `${lines.join('\n')}\n`;
}

/**
 * Returns a plain-text HTTP Response suitable for an Astro `src/pages/llms.txt.ts` route.
 */
export function createLlmsTxtResponse(doc: LlmsDocument): Response {
  return new Response(buildLlmsTxt(doc), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
