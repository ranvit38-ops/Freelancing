import { expect, it } from 'vitest';
import { PLANS } from './plans';
import { productJsonLd } from './structured-data';

it('describes the product with the prices the pricing page shows', () => {
  const text = productJsonLd('https://lab.test');
  const data = JSON.parse(text);
  expect(data).toMatchObject({ '@type': 'SoftwareApplication', name: 'Labhinge', url: 'https://lab.test/' });
  expect(data.offers.map((o: { price: string }) => Number(o.price))).toEqual(Object.values(PLANS).map((p) => p.monthly));
  expect(text).not.toContain('<');
});
