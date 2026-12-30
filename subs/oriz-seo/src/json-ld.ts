import type { JsonLdObject } from './meta.js';

const CONTEXT = 'https://schema.org';

export interface BreadcrumbItem {
  readonly name: string;
  readonly url: string;
}

export interface ArticleSchemaInput {
  readonly headline: string;
  readonly description: string;
  readonly url: string;
  readonly datePublished: string;
  readonly dateModified?: string;
  readonly authorName: string;
  readonly authorUrl?: string;
  readonly publisherName?: string;
  readonly image?: string;
}

export interface SoftwareApplicationSchemaInput {
  readonly name: string;
  readonly description: string;
  readonly url: string;
  /** schema.org category, for example `UtilitiesApplication` (default) or `BusinessApplication`. */
  readonly applicationCategory?: string;
  readonly operatingSystem?: string;
  readonly price?: string;
  readonly priceCurrency?: string;
  readonly image?: string;
}

export interface WebApplicationSchemaInput extends SoftwareApplicationSchemaInput {
  readonly browserRequirements?: string;
}

export interface WebSiteSchemaInput {
  readonly name: string;
  readonly url: string;
  readonly description?: string;
  readonly inLanguage?: string;
  /** Search page URL with a `{search_term_string}` placeholder, for example `https://oriz.in/search/?q={search_term_string}`. */
  readonly searchUrlTemplate?: string;
}

export interface FaqItem {
  readonly question: string;
  /** Plain text or simple HTML, as shown on the page. */
  readonly answer: string;
}

export interface HowToStepInput {
  readonly text: string;
  readonly name?: string;
  readonly url?: string;
  readonly image?: string;
}

export interface HowToSchemaInput {
  readonly name: string;
  readonly description?: string;
  readonly url?: string;
  readonly image?: string;
  /** ISO 8601 duration, for example `PT2M`. */
  readonly totalTime?: string;
  readonly tools?: readonly string[];
  readonly supplies?: readonly string[];
  readonly steps: readonly HowToStepInput[];
}

export interface DatasetSchemaInput {
  readonly name: string;
  readonly description: string;
  readonly url: string;
  readonly creatorName?: string;
  readonly license?: string;
  readonly dateModified?: string;
  readonly distributionUrl?: string;
  readonly encodingFormat?: string;
}

export interface ProfilePageSchemaInput {
  readonly name: string;
  readonly url: string;
  readonly description?: string;
  readonly sameAs?: readonly string[];
}

export function breadcrumbListJsonLd(items: readonly BreadcrumbItem[], siteUrl?: string | URL): JsonLdObject {
  const base = siteUrl ? (siteUrl instanceof URL ? siteUrl : new URL(siteUrl)) : undefined;
  return {
    '@context': CONTEXT,
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: base ? new URL(item.url, base).href : item.url,
    })),
  };
}

export function webSiteJsonLd(input: WebSiteSchemaInput): JsonLdObject {
  const record: Record<string, unknown> = {
    '@context': CONTEXT,
    '@type': 'WebSite',
    name: input.name,
    url: input.url,
  };
  if (input.description) {
    record.description = input.description;
  }
  if (input.inLanguage) {
    record.inLanguage = input.inLanguage;
  }
  if (input.searchUrlTemplate !== undefined) {
    if (!input.searchUrlTemplate.includes('{search_term_string}')) {
      throw new Error('webSiteJsonLd: searchUrlTemplate must contain {search_term_string}');
    }
    record.potentialAction = {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: input.searchUrlTemplate },
      'query-input': 'required name=search_term_string',
    };
  }
  return record;
}

export function articleJsonLd(input: ArticleSchemaInput): JsonLdObject {
  const author: Record<string, unknown> = {
    '@type': 'Person',
    name: input.authorName,
  };
  if (input.authorUrl) {
    author.url = input.authorUrl;
  }
  const record: Record<string, unknown> = {
    '@context': CONTEXT,
    '@type': 'Article',
    headline: input.headline,
    description: input.description,
    url: input.url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': input.url },
    datePublished: input.datePublished,
    dateModified: input.dateModified ?? input.datePublished,
    author,
  };
  if (input.publisherName) {
    record.publisher = { '@type': 'Organization', name: input.publisherName };
  }
  if (input.image) {
    record.image = input.image;
  }
  return record;
}

function applicationJsonLd(
  type: 'SoftwareApplication' | 'WebApplication',
  input: SoftwareApplicationSchemaInput,
): Record<string, unknown> {
  const record: Record<string, unknown> = {
    '@context': CONTEXT,
    '@type': type,
    name: input.name,
    description: input.description,
    url: input.url,
    applicationCategory: input.applicationCategory ?? 'UtilitiesApplication',
    operatingSystem: input.operatingSystem ?? 'Any',
    offers: {
      '@type': 'Offer',
      price: input.price ?? '0',
      priceCurrency: input.priceCurrency ?? 'USD',
    },
  };
  if (input.image) {
    record.image = input.image;
  }
  return record;
}

/** SoftwareApplication with a free offer (price `0`) unless `price` is set. */
export function softwareApplicationJsonLd(input: SoftwareApplicationSchemaInput): JsonLdObject {
  return applicationJsonLd('SoftwareApplication', input);
}

/** WebApplication (a browser tool) with a free offer unless `price` is set. */
export function webApplicationJsonLd(input: WebApplicationSchemaInput): JsonLdObject {
  const record = applicationJsonLd('WebApplication', input);
  record.browserRequirements = input.browserRequirements ?? 'Requires JavaScript.';
  return record;
}

/** FAQPage. Use it only when the questions and answers are visible on the page. */
export function faqPageJsonLd(items: readonly FaqItem[]): JsonLdObject {
  if (items.length === 0) {
    throw new Error('faqPageJsonLd: at least one question is required');
  }
  return {
    '@context': CONTEXT,
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };
}

export function howToJsonLd(input: HowToSchemaInput): JsonLdObject {
  if (input.steps.length === 0) {
    throw new Error('howToJsonLd: at least one step is required');
  }
  const record: Record<string, unknown> = {
    '@context': CONTEXT,
    '@type': 'HowTo',
    name: input.name,
  };
  if (input.description) record.description = input.description;
  if (input.url) record.url = input.url;
  if (input.image) record.image = input.image;
  if (input.totalTime) record.totalTime = input.totalTime;
  if (input.tools && input.tools.length > 0) {
    record.tool = input.tools.map((name) => ({ '@type': 'HowToTool', name }));
  }
  if (input.supplies && input.supplies.length > 0) {
    record.supply = input.supplies.map((name) => ({ '@type': 'HowToSupply', name }));
  }
  record.step = input.steps.map((step, index) => {
    const node: Record<string, unknown> = { '@type': 'HowToStep', position: index + 1, text: step.text };
    if (step.name) node.name = step.name;
    if (step.url) node.url = step.url;
    if (step.image) node.image = step.image;
    return node;
  });
  return record;
}

export function datasetJsonLd(input: DatasetSchemaInput): JsonLdObject {
  const record: Record<string, unknown> = {
    '@context': CONTEXT,
    '@type': 'Dataset',
    name: input.name,
    description: input.description,
    url: input.url,
  };
  if (input.creatorName) {
    record.creator = { '@type': 'Organization', name: input.creatorName };
  }
  if (input.license) {
    record.license = input.license;
  }
  if (input.dateModified) {
    record.dateModified = input.dateModified;
  }
  if (input.distributionUrl) {
    record.distribution = [
      {
        '@type': 'DataDownload',
        contentUrl: input.distributionUrl,
        encodingFormat: input.encodingFormat ?? 'application/json',
      },
    ];
  }
  return record;
}

export function profilePageJsonLd(input: ProfilePageSchemaInput): JsonLdObject {
  const mainEntity: Record<string, unknown> = {
    '@type': 'Person',
    name: input.name,
    url: input.url,
  };
  if (input.sameAs && input.sameAs.length > 0) {
    mainEntity.sameAs = [...input.sameAs];
  }
  const record: Record<string, unknown> = {
    '@context': CONTEXT,
    '@type': 'ProfilePage',
    url: input.url,
    mainEntity,
  };
  if (input.description) {
    record.description = input.description;
  }
  return record;
}

/** Combines several nodes into one `@graph` document with a single `@context`. */
export function jsonLdGraph(nodes: readonly JsonLdObject[]): JsonLdObject {
  return {
    '@context': CONTEXT,
    '@graph': nodes.map((node) => {
      const { '@context': _context, ...rest } = node;
      return rest;
    }),
  };
}
