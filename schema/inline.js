// Hardcoded values in style attributes.
//
// Stylelint only reads stylesheets, so `style={{ padding: "12px" }}` in a
// component, or `style="color:#333"` in markup, passes lint and is still a
// value no token controls. This scans markup and JSX for style attributes and
// applies the same property list as the Stylelint config (lint/properties.cjs).
//
// It is a scanner, not a parser: it reads `style={{ ... }}` object literals
// with no nested braces and `style="..."` strings. A value it cannot read
// statically (a variable, a template literal) is skipped rather than guessed.

import { readFileSync, writeFileSync, existsSync, globSync, statSync } from 'fs';
import { createRequire } from 'module';
import { basename, join, relative, resolve } from 'path';

const require = createRequire(import.meta.url);
const {
  COLOR_PROPS,
  SPACING_PROPS,
  RADIUS_PROPS,
  TYPE_PROPS,
  COLOR_SHORTHANDS,
  IGNORED_VALUES,
} = require('../lint/properties.cjs');

const DEFAULT_GLOB = '**/*.{jsx,tsx,astro,html,vue,svelte}';
const SKIP_DIRS = new Set(['node_modules', 'dist', '.astro', '.git']);

const COLOR = new Set(COLOR_PROPS);
const SIZE = new Set([...SPACING_PROPS, ...RADIUS_PROPS, 'font-size']);
const SHORTHAND = new Set(COLOR_SHORTHANDS);
const FONT_FAMILY = 'font-family';

const IGNORED = IGNORED_VALUES.map((v) =>
  v.startsWith('/') ? new RegExp(v.slice(1, v.lastIndexOf('/'))) : v,
);
const isIgnored = (part) => IGNORED.some((rule) => (typeof rule === 'string' ? rule === part : rule.test(part)));
const usesToken = (part) => /var\(--/.test(part);
const looksLikeColor = (part) => /^#[0-9a-f]{3,8}$/i.test(part) || /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i.test(part);

/** camelCase JSX keys to CSS property names; quoted keys pass through. */
function cssProperty(key) {
  if (key.startsWith('--')) return key;
  return key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

/** Split a CSS value on top-level whitespace, keeping function calls whole. */
function parts(value) {
  const out = [];
  let depth = 0;
  let current = '';
  for (const ch of value.trim()) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (/\s/.test(ch) && depth === 0) {
      if (current) out.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current) out.push(current);
  return out;
}

/**
 * Why `value` is not acceptable for `property`, or null when it is.
 * `numeric` marks a bare JSX number, which React renders as pixels.
 */
function checkDeclaration(property, value, { numeric = false } = {}) {
  const v = String(value).trim();

  if (numeric) {
    if (!SIZE.has(property) || Number(v) === 0) return null;
    return `${v} (pixels)`;
  }

  if (property === FONT_FAMILY) {
    return usesToken(v) || isIgnored(v) ? null : v;
  }

  if (COLOR.has(property) || SIZE.has(property)) {
    // Each space-separated part must be a keyword or contain a token: so
    // `0 var(--space-md)`, `calc(var(--space-md) * 2)` and a color-mix() of
    // tokens pass, while `12px`, `#333` and `rgb(0 0 0)` do not. This is the
    // same line the Stylelint config draws.
    if (isIgnored(v)) return null;
    const bad = parts(v).filter((p) => !isIgnored(p) && !usesToken(p));
    return bad.length ? bad.join(' ') : null;
  }

  if (SHORTHAND.has(property)) {
    const bad = parts(v).filter(looksLikeColor);
    return bad.length ? bad.join(' ') : null;
  }

  return null;
}

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length;
}

/** Every hardcoded style-attribute value in one file's text. */
export function scanText(text) {
  const findings = [];

  // style={{ key: "value", other: 12 }}. Non-greedy up to the first `}}`, so
  // a `${x}` template literal inside does not hide the rest of the object.
  for (const match of text.matchAll(/style=\{\{([\s\S]*?)\}\}/g)) {
    const body = match[1];
    const start = match.index + match[0].indexOf(body);
    const pair = /(?:^|[,\s])(?:(["'])(--?[\w-]+)\1|([A-Za-z]\w*))\s*:\s*(?:"([^"]*)"|'([^']*)'|(-?\d+(?:\.\d+)?)(?=\s*(?:,|$)))/g;
    for (const p of body.matchAll(pair)) {
      const property = cssProperty(p[2] ?? p[3]);
      const numeric = p[6] !== undefined;
      const value = p[4] ?? p[5] ?? p[6];
      const bad = checkDeclaration(property, value, { numeric });
      if (bad) findings.push({ line: lineOf(text, start + p.index), property, value: bad });
    }
  }

  // style="prop: value; prop: value" in markup.
  for (const match of text.matchAll(/\bstyle=(["'])([^"'{}]*)\1/g)) {
    const body = match[2];
    for (const decl of body.split(';')) {
      const colon = decl.indexOf(':');
      if (colon < 0) continue;
      const property = decl.slice(0, colon).trim().toLowerCase();
      const value = decl.slice(colon + 1).trim();
      const bad = checkDeclaration(property, value);
      if (bad) findings.push({ line: lineOf(text, match.index), property, value: bad });
    }
  }

  return findings.sort((a, b) => a.line - b.line);
}

/** Expand globs relative to cwd, skipping build output and dependencies. */
function listFiles(patterns, cwd = process.cwd()) {
  const files = new Set();
  for (let pattern of patterns.length ? patterns : [DEFAULT_GLOB]) {
    const path = resolve(cwd, pattern);
    if (existsSync(path) && !/[*{]/.test(pattern)) {
      if (!statSync(path).isDirectory()) {
        files.add(relative(cwd, path));
        continue;
      }
      pattern = join(pattern, DEFAULT_GLOB);
    }
    const matched = globSync(pattern, { cwd, exclude: (name) => SKIP_DIRS.has(basename(name)) });
    if (matched.length === 0 && patterns.length) {
      throw new Error(`No files match ${pattern}`);
    }
    for (const file of matched) files.add(file);
  }
  return [...files].sort();
}

/**
 * Scan files and compare to a per-file count baseline. A file fails when it
 * has more findings than its baseline entry (0 when absent), so existing debt
 * is tolerated and every new hardcoded value is not.
 */
export function checkInline({ files = [], baseline, writeBaseline = false, cwd = process.cwd() } = {}) {
  const results = new Map();
  for (const file of listFiles(files, cwd)) {
    const findings = scanText(readFileSync(resolve(cwd, file), 'utf8'));
    if (findings.length) results.set(file, findings);
  }

  if (writeBaseline) {
    if (!baseline) throw new Error('--write-baseline needs --baseline <file>');
    const counts = Object.fromEntries([...results].map(([file, f]) => [file, f.length]));
    writeFileSync(resolve(cwd, baseline), JSON.stringify(counts, null, 2) + '\n');
    return { failures: [], improved: [], results, counts };
  }

  const allowed = baseline && existsSync(resolve(cwd, baseline))
    ? JSON.parse(readFileSync(resolve(cwd, baseline), 'utf8'))
    : {};

  const failures = [];
  for (const [file, findings] of results) {
    if (findings.length > (allowed[file] ?? 0)) failures.push({ file, findings, allowed: allowed[file] ?? 0 });
  }
  const improved = Object.entries(allowed)
    .filter(([file, count]) => (results.get(file)?.length ?? 0) < count)
    .map(([file]) => file);

  return { failures, improved, results };
}

/** CLI wrapper: prints findings and returns the process exit code. */
export function runInline(options = {}) {
  const { failures, improved, results } = checkInline(options);

  if (options.writeBaseline) {
    const total = [...results.values()].reduce((n, f) => n + f.length, 0);
    console.log(`Baseline written to ${options.baseline} (${total} finding(s) in ${results.size} file(s)).`);
    return 0;
  }

  for (const { file, findings, allowed } of failures) {
    const over = allowed ? ` (${findings.length} found, baseline allows ${allowed})` : '';
    console.error(`${file}${over}`);
    for (const f of findings) {
      console.error(`  ${f.line}: ${f.property}: "${f.value}" is hardcoded; use a design token`);
    }
  }
  if (improved.length) {
    console.log(`Fewer findings than the baseline in ${improved.length} file(s); rerun with --write-baseline to lock that in.`);
  }
  if (failures.length) {
    console.error(`\n${failures.length} file(s) with hardcoded style-attribute values.`);
    return 1;
  }
  console.log('No new hardcoded style-attribute values.');
  return 0;
}
