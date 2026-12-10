import type { JsonLdObject } from './meta.js';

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
  readonly applicationCategory?: string;
  readonly operatingSystem?: string;
  readonly price?: string;
  readonly priceCurrency?: string;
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
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: base ? new URL(item.url, base).href : item.url,
    })),
  };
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
    '@context': 'https://schema.org',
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

export function softwareApplicationJsonLd(input: SoftwareApplicationSchemaInput): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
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
}

export function datasetJsonLd(input: DatasetSchemaInput): JsonLdObject {
  const record: Record<string, unknown> = {
    '@context': 'https://schema.org',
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
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    url: input.url,
    mainEntity,
  };
  if (input.description) {
    record.description = input.description;
  }
  return record;
}
