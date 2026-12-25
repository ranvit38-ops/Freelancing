import { PLANS } from './plans';

/** What the product is, for search engines (schema.org JSON-LD). Only facts the site itself shows. */
export function productJsonLd(base: string): string {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Labhinge',
    url: `${base}/`,
    description:
      'Lab record software for university research groups. Students record each experiment in one place, and whoever runs the lab sees what is missing and what changed.',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Any, in a web browser',
    keywords: ['lab record software', 'lab notebook software', 'research lab management'],
    image: `${base}/opengraph-image`,
    softwareHelp: { '@type': 'CreativeWork', url: `${base}/guide` },
    offers: Object.values(PLANS).map((p) => ({
      '@type': 'Offer',
      name: p.name,
      price: String(p.monthly),
      priceCurrency: 'USD',
      url: `${base}/pricing`,
    })),
  };
  // Inside a <script>, "</script>" in any text would end it early.
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
