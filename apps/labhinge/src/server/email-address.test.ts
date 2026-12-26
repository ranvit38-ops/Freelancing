import { expect, it } from 'vitest';
import { emailProblem } from './email-address';

const fail = (code: string) => Promise.reject(Object.assign(new Error(code), { code }));
/** A DNS where only the named domains exist. */
const dns = (mx: Record<string, string[]>, a: string[] = [], other = 'ENOTFOUND') => ({
  resolveMx: ((d: string) =>
    mx[d] ? Promise.resolve(mx[d].map((exchange) => ({ exchange, priority: 1 }))) : fail(a.includes(d) || d === 'bare.org' ? 'ENODATA' : other)) as never,
  resolve4: ((d: string) => (a.includes(d) ? Promise.resolve(['1.2.3.4']) : fail('ENODATA'))) as never,
  resolve6: (() => fail('ENODATA')) as never,
});
const web = dns({ 'gmail.com': ['mx.google.com'], 'uta.edu': ['mx.uta.edu'], 'null.org': [''] }, ['a-only.edu']);

it.each(['f@gmail.com', 'a..bcdef@gmail.com', 'my_name@gmail.com', 'abc+longlabel@gmail.com', 'x@nosuchplace.com', 'x@null.org', 'x@bare.org'])(
  'refuses %s',
  async (email) => expect(await emailProblem(email, web)).toBeTruthy(),
);
it.each(['jane.doe@gmail.com', 'Jane.Doe+lab@Gmail.com', 'f@uta.edu', 'x@a-only.edu'])('accepts %s', async (email) =>
  expect(await emailProblem(email, web)).toBeNull(),
);
it('lets people in when the lookup itself is broken', async () => {
  expect(await emailProblem('x@uta.edu', dns({}))).toBeNull();
  expect(await emailProblem('x@uta.edu', dns({}, [], 'ETIMEOUT'))).toBeNull();
});
