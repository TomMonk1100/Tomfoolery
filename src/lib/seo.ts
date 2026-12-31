/**
 * What search engines are told about a page, as schema.org data. Layout.astro
 * prints it for every page; a page adds its own things through `schema`.
 */
type Thing = Record<string, unknown>;

const SITE = 'https://tommuncie.com';
export const absolute = (path: string) => new URL(path, SITE).href;

const TOM = { '@id': absolute('/#tom') };

interface Page {
  url: string;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
  article: boolean;
  published?: Date | string;
  schema: readonly Thing[];
}

/** A picture Tom made. */
export function picture({ src, alt, width, height, caption }: { src: string; alt: string; width: number; height: number; caption?: string }): Thing {
  return { '@type': 'ImageObject', contentUrl: absolute(src), description: alt, ...(caption && { caption }), width, height, creator: TOM, creditText: 'Tom Muncie' };
}

export function pageSchema({ url, title, description, image, imageAlt, article, published, schema }: Page): string {
  const graph: Thing[] = [
    { '@type': 'WebSite', '@id': absolute('/#site'), url: absolute('/'), name: 'Tomfoolery', alternateName: ['Tom Muncie', 'tommuncie.com'], inLanguage: 'en-US', publisher: TOM },
    { '@type': 'Person', ...TOM, name: 'Tom Muncie', url: absolute('/about/'), image: absolute('/images/about-tom.webp'), homeLocation: { '@type': 'Place', name: 'Breckenridge, Texas' } },
    {
      '@type': 'WebPage', '@id': url, url, name: title, description, inLanguage: 'en-US',
      isPartOf: { '@id': absolute('/#site') },
      primaryImageOfPage: { '@type': 'ImageObject', contentUrl: image, description: imageAlt },
    },
    ...(article ? [{
      '@type': 'Article', headline: title.replace(/ — (Tomfoolery|Tom of the Past)$/, ''), description, image, author: TOM,
      mainEntityOfPage: { '@id': url },
      ...(published && { datePublished: new Date(published).toISOString() }),
    }] : []),
    ...schema,
  ];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

/** A description short enough to be shown whole in a search result. */
export function clip(text: string, max = 155): string {
  if (text.length <= max) return text;
  const sentence = text.slice(0, max).match(/^.*[.?!](?=\s)/)?.[0];
  if (sentence && sentence.length > max / 2) return sentence;
  return `${text.slice(0, max).replace(/\s+\S*$/, '').replace(/[\s,;:—-]+$/, '')}…`;
}
