import path from 'node:path';
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

// src/core/ is shared by the page, the CLI and the tests, so it must stay plain TypeScript.
// The lint config enforces that. These tests lint small snippets as if they lived in src/core/
// and check the boundary rules fire, so the rule can't be dropped or narrowed by accident.

const root = path.resolve(__dirname, '../..');
const BOUNDARY_RULES = ['no-restricted-imports', 'no-restricted-globals'];
let eslint: ESLint;

beforeAll(() => { eslint = new ESLint({ cwd: root }); });

async function boundaryErrors(code: string, file: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: path.join(root, file) });
  return result.messages
    .filter((m) => m.severity === 2 && m.ruleId !== null && BOUNDARY_RULES.includes(m.ruleId))
    .map((m) => m.ruleId as string);
}

// Loading the Next.js lint config takes a few seconds, more on a busy machine.
describe('src/core/ stays plain TypeScript', { timeout: 60_000 }, () => {
  it.each([
    ['React', "import { useState } from 'react';\nexport const x = useState;"],
    ['React DOM', "import { createPortal } from 'react-dom';\nexport const x = createPortal;"],
    ['Next.js', "import Link from 'next/link';\nexport const x = Link;"],
    ['Node with node: prefix', "import fs from 'node:fs';\nexport const x = fs;"],
    ['Node without prefix', "import { readFileSync } from 'fs';\nexport const x = readFileSync;"],
    ['Node subpath', "import { readFile } from 'fs/promises';\nexport const x = readFile;"],
    ['the page components', "import FileDrop from '@/components/FileDrop';\nexport const x = FileDrop;"],
    ['the browser helpers', "import { downloadFile } from '@/lib/browser';\nexport const x = downloadFile;"],
    ['the CLI, by relative path', "import * as cli from '../cli/report';\nexport const x = cli;"],
    ['the app, by relative path', "import Home from '../app/page';\nexport const x = Home;"],
  ])('rejects an import of %s', async (_, code) => {
    expect(await boundaryErrors(code, 'src/core/probe.ts')).toEqual(['no-restricted-imports']);
  });

  it.each([
    ['localStorage', "export const x = () => localStorage.getItem('k');"],
    ['window', 'export const x = () => window.location.href;'],
    ['document', "export const x = () => document.title;"],
    ['navigator', 'export const x = () => navigator.language;'],
    ['process', 'export const x = () => process.env.HOME;'],
    ['Buffer', "export const x = () => Buffer.from('a');"],
  ])('rejects the %s global', async (_, code) => {
    expect(await boundaryErrors(code, 'src/core/probe.ts')).toEqual(['no-restricted-globals']);
  });

  it('allows core modules, types and papaparse', async () => {
    const code = [
      "import Papa from 'papaparse';",
      "import { parseDate } from './dates';",
      "import type { Report } from './types';",
      'export const x = (r: Report) => [Papa, parseDate, r, new TextDecoder()];',
    ].join('\n');
    expect(await boundaryErrors(code, 'src/core/probe.ts')).toEqual([]);
  });

  it('leaves the page and the CLI free to use React, Node and the browser', async () => {
    const page = "import { useState } from 'react';\nexport const x = () => [useState, localStorage];";
    const cli = "import fs from 'node:fs';\nexport const x = () => [fs, process.argv];";
    expect(await boundaryErrors(page, 'src/components/Probe.tsx')).toEqual([]);
    expect(await boundaryErrors(cli, 'src/cli/probe.ts')).toEqual([]);
  });
});
