import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'fs';
import { join } from 'path';
import { createRequire } from 'module';
import { scanText, checkInline } from '../schema/inline.js';
import { makeProject, runCli } from './helpers.js';

const found = (text) => scanText(text).map((f) => `${f.property}: ${f.value}`);

test('flags literal sizes and colours in a JSX style object', () => {
  assert.deepEqual(
    found('<div style={{ padding: "1rem", borderRadius: "4px", color: "#333", marginTop: 8 }} />'),
    ['padding: 1rem', 'border-radius: 4px', 'color: #333', 'margin-top: 8 (pixels)'],
  );
});

test('accepts tokens, layout maths and properties outside the token contract', () => {
  assert.deepEqual(
    found(`<div style={{
      padding: "0 var(--space-md)",
      fontSize: "calc(var(--font-size-sm) * 1.1)",
      background: "color-mix(in srgb, var(--accent) 50%, transparent)",
      border: "1px solid var(--border-default)",
      width: "40%", height: "100%", gap: 0, cursor: "help", zIndex: 2,
    }} />`),
    [],
  );
});

test('checks only the colour inside a shorthand', () => {
  assert.deepEqual(found('<i style={{ border: "1px solid #ccc", borderBottom: "1px dotted var(--x)" }} />'), [
    'border: #ccc',
  ]);
});

test('reads markup style strings too', () => {
  assert.deepEqual(found('<img style="position:absolute;bottom:-6px;color:#fff;padding:12px" />'), [
    'color: #fff',
    'padding: 12px',
  ]);
});

test('skips values it cannot read statically', () => {
  assert.deepEqual(found('<div style={{ padding: pad, color: `${c}` }} /><header style={styleStr} />'), []);
});

test('a template literal does not hide the other values in the attribute', () => {
  assert.deepEqual(found('<div style={{ padding: `${x}px`, color: "#333" }} />'), ['color: #333']);
});

test('a directory argument is scanned, and a pattern matching nothing is an error', () => {
  const project = makeProject({ 'src/a.tsx': '<div style={{ padding: "1rem" }} />' });
  try {
    assert.equal(checkInline({ files: ['src'], cwd: project.dir }).failures.length, 1);
    assert.throws(() => checkInline({ files: ['srcc/**/*.tsx'], cwd: project.dir }), /No files match/);
  } finally {
    project.cleanup();
  }
});

test('a baseline tolerates existing findings and fails on new ones', () => {
  const project = makeProject({
    'src/a.tsx': '<div style={{ padding: "1rem" }} />',
    'src/b.tsx': '<div style={{ padding: "var(--space-md)" }} />',
  });
  try {
    const opts = { files: ['src/**/*.tsx'], baseline: 'inline-baseline.json', cwd: project.dir };
    assert.equal(checkInline(opts).failures.length, 1);

    checkInline({ ...opts, writeBaseline: true });
    assert.deepEqual(JSON.parse(readFileSync(join(project.dir, 'inline-baseline.json'), 'utf8')), { 'src/a.tsx': 1 });
    assert.equal(checkInline(opts).failures.length, 0);

    // A second literal in the baselined file, and a first one in a clean file.
    const project2 = makeProject({
      'src/a.tsx': '<div style={{ padding: "1rem", gap: "2px" }} />',
      'src/b.tsx': '<div style={{ color: "#000" }} />',
      'inline-baseline.json': { 'src/a.tsx': 1 },
    });
    try {
      const failures = checkInline({ ...opts, cwd: project2.dir }).failures.map((f) => f.file);
      assert.deepEqual(failures, ['src/a.tsx', 'src/b.tsx']);
      assert.throws(() => checkInline({ files: opts.files, writeBaseline: true, cwd: project2.dir }), /needs --baseline/);
    } finally {
      project2.cleanup();
    }
  } finally {
    project.cleanup();
  }
});

test('a file below its baseline count is reported as improved', () => {
  const project = makeProject({
    'src/a.tsx': '<div style={{ padding: "var(--space-md)" }} />',
    'inline-baseline.json': { 'src/a.tsx': 2 },
  });
  try {
    const { failures, improved } = checkInline({ files: ['src/**/*.tsx'], baseline: 'inline-baseline.json', cwd: project.dir });
    assert.deepEqual(failures, []);
    assert.deepEqual(improved, ['src/a.tsx']);
  } finally {
    project.cleanup();
  }
});

test('inline checks exactly the properties the Stylelint config checks', () => {
  const require = createRequire(import.meta.url);
  const [props] = require('../lint/stylelint.config.cjs').rules['scale-unlimited/declaration-strict-value'];
  for (const property of props) {
    const value = property === 'font-family' ? 'Georgia' : property.includes('color') || ['fill', 'stroke', 'box-shadow'].includes(property) ? '#123456' : '13px';
    const key = property.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    assert.equal(scanText(`<i style={{ ${key}: "${value}" }} />`).length, 1, `${property} not checked by inline`);
  }
});

test('ignores node_modules and build output', () => {
  const project = makeProject({
    'node_modules/x/a.tsx': '<div style={{ padding: "1rem" }} />',
    'dist/a.html': '<div style="padding: 1rem"></div>',
    'src/ok.tsx': '<div />',
  });
  try {
    assert.equal(checkInline({ cwd: project.dir }).failures.length, 0);
  } finally {
    project.cleanup();
  }
});

test('the CLI exits non-zero on a finding and names the line', () => {
  const project = makeProject({ 'page.astro': '---\n---\n<p style="font-size: 14px">x</p>\n' });
  try {
    const result = runCli(project.dir, ['inline', 'page.astro']);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /3: font-size: "14px"/);
  } finally {
    project.cleanup();
  }
});
