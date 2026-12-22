import { afterEach, describe, expect, it } from 'vitest';
import { legalIdentity } from './legal';

const keys = ['LABHINGE_LEGAL_NAME', 'LABHINGE_CONTACT_EMAIL', 'LABHINGE_GOVERNING_LAW', 'LABHINGE_COPYRIGHT_AGENT'] as const;
afterEach(() => keys.forEach((k) => delete process.env[k]));

describe('legalIdentity', () => {
  it('names nobody and invents no address when nothing is set', () => {
    const id = legalIdentity();
    expect(id.configured).toBe(false);
    expect(id.contact).toBeNull();
    expect(id.law).toBeNull();
    expect(id.copyrightAgent).toBeNull();
    expect(id.name).toMatch(/operator/);
  });

  it('uses what the deployment sets', () => {
    process.env.LABHINGE_LEGAL_NAME = 'Labhinge LLC';
    process.env.LABHINGE_CONTACT_EMAIL = 'hello@labhinge.example';
    process.env.LABHINGE_GOVERNING_LAW = 'Illinois';
    process.env.LABHINGE_COPYRIGHT_AGENT = 'A. Agent, 1 Main St, Springfield IL 62701, +1 555 0100';
    expect(legalIdentity()).toEqual({
      name: 'Labhinge LLC',
      contact: 'hello@labhinge.example',
      law: 'Illinois',
      copyrightAgent: 'A. Agent, 1 Main St, Springfield IL 62701, +1 555 0100',
      configured: true,
    });
  });

  it('refuses a contact that is not an email address', () => {
    process.env.LABHINGE_LEGAL_NAME = 'Labhinge LLC';
    process.env.LABHINGE_CONTACT_EMAIL = 'call us';
    expect(legalIdentity().contact).toBeNull();
    expect(legalIdentity().configured).toBe(false);
  });
});
