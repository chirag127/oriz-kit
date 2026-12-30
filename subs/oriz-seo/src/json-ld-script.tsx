// Server component: no "use client", no hooks, no browser APIs. It renders static HTML at build time.
import type { ReactElement } from 'react';
import { jsonLdGraph } from './json-ld.js';
import { type JsonLdObject, serializeJsonLd } from './meta.js';

export interface JsonLdProps {
  /** One node, or several nodes that are combined into one `@graph` document. */
  readonly data: JsonLdObject | readonly JsonLdObject[];
  readonly id?: string;
  readonly nonce?: string;
}

function isNodeList(data: JsonLdProps['data']): data is readonly JsonLdObject[] {
  return Array.isArray(data);
}

/**
 * Renders one `<script type="application/ld+json">`. `<`, `>` and `&` are escaped, so a value cannot
 * close the tag. Next.js Metadata has no JSON-LD field; put this in the page or layout body.
 */
export function JsonLd({ data, id, nonce }: JsonLdProps): ReactElement {
  const payload = isNodeList(data) ? jsonLdGraph(data) : data;
  return (
    <script
      type="application/ld+json"
      id={id}
      nonce={nonce}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: serializeJsonLd escapes <, > and &, so the JSON cannot end the script tag.
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(payload) }}
    />
  );
}
