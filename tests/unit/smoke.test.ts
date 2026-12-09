import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

test('sample export has 48 non-empty lines', () => {
  const text = readFileSync(join(process.cwd(), 'public/samples/sample-export.csv'), 'utf8');
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  expect(lines).toHaveLength(48);
});
