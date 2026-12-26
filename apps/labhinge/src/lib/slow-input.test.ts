import { expect, it } from 'vitest';
import { parseEmails } from './bulk-input';
import { csvCell } from './csv';

// One pasted line each. Both used to take minutes, and one server answers everyone.
it('a line built to stall the server does not', () => {
  const started = Date.now();
  csvCell(`${'1'.repeat(200_000)}x`);
  parseEmails(`x@${'>'.repeat(200_000)}a`);
  expect(Date.now() - started).toBeLessThan(1000);
  expect(csvCell('-1.5e-3')).toBe('-1.5e-3');
  expect(csvCell('-5.')).toBe('-5.');
});
