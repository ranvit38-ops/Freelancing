import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { API_ERRORS } from './api-error';
import { openApiSpec } from './openapi';

const spec = openApiSpec('https://example.com');
const operations = Object.entries(spec.paths).flatMap(([path, methods]) =>
  Object.entries(methods).map(([method, op]) => ({ path, method, op })),
);

describe('openApiSpec', () => {
  it.each(operations)('$method $path is a real route', ({ path, method }) => {
    const file = fileURLToPath(new URL(`../app${path.replace(/\{(\w+)\}/g, '[$1]')}/route.ts`, import.meta.url));
    expect(existsSync(file), file).toBe(true);
    expect(readFileSync(file, 'utf8')).toMatch(new RegExp(`export (async )?function ${method.toUpperCase()}\\b`));
  });

  it.each(operations)('$method $path declares exactly the parameters in its address', ({ path, op }) => {
    const inPath = (op.parameters ?? []).filter((p) => p.in === 'path');
    expect(inPath.map((p) => p.name).sort()).toEqual([...path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort());
    expect(inPath.every((p) => p.required)).toBe(true);
  });

  it.each(operations)('$method $path documents 401 when it needs a login', ({ op }) => {
    expect('401' in op.responses).toBe(op.security === undefined);
  });

  it('has a unique id for every operation', () => {
    const ids = operations.map(({ op }) => op.operationId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('points every $ref at something that exists', () => {
    const refs = [...JSON.stringify(spec).matchAll(/"\$ref":"#\/([^"]+)"/g)].map((m) => m[1]!);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      const target = ref.split('/').reduce<unknown>((at, key) => (at as Record<string, unknown> | undefined)?.[key], spec);
      expect(target, ref).toBeDefined();
    }
  });

  it('gives every JSON error the shared shape, with the codes the API uses', () => {
    for (const { op } of operations) {
      for (const [status, response] of Object.entries(op.responses)) {
        const body = response.content?.['application/json'];
        if (Number(status) >= 400 && body) expect(body.schema).toEqual({ $ref: '#/components/schemas/Error' });
      }
    }
    expect(spec.components.schemas.Error.properties.code.enum).toEqual(Object.values(API_ERRORS).map((e) => e.code));
  });
});
