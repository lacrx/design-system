import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { collectIndex, renderIndex, cssVariable } from '../schema/index.js';
import { validate } from '../schema/validate.js';
import { makeProject, runCli, repoRoot, PRIMITIVES } from './helpers.js';

const SEMANTIC = {
  bg: { $type: 'color', primary: { $value: '{color.blue.500}', $description: 'Page background' } },
  text: {
    $type: 'color',
    accent: {
      $value: '{color.blue.700}',
      $description: 'Links',
      // The string form contrast.js also accepts.
      $extensions: { 'com.lacrx.contrast': { on: 'bg.primary' } },
    },
  },
  fontSize: { $type: 'dimension', bodyLg: { $value: '{space.md}' } },
};

test('names variables the way the CSS build does', () => {
  assert.equal(cssVariable(['bg', 'primary']), '--bg-primary');
  assert.equal(cssVariable(['fontSize', 'sm']), '--font-size-sm');
  assert.equal(cssVariable(['space', '2xl']), '--space-2xl');
  assert.equal(cssVariable(['status', 'error-surface']), '--status-error-surface');
});

test('every indexed variable exists in the built stylesheet', async () => {
  const project = makeProject({});
  try {
    const source = join(repoRoot, 'examples', 'full');
    assert.equal(runCli(project.dir, ['build', '--source', source, '--output', project.dir]).status, 0);
    const css = readFileSync(join(project.dir, 'tokens.css'), 'utf8');
    const { groups } = collectIndex({ source });
    for (const rows of groups.values()) {
      for (const { variable } of rows) {
        assert.match(css, new RegExp(`^\\s*${variable}:`, 'm'), `${variable} not in tokens.css`);
      }
    }
    assert.ok(groups.has('button'), 'component tokens missing from the index');
  } finally {
    project.cleanup();
  }
});

test('lists roles with their use, contrast pair and theme note; scales by value; no colour primitive', () => {
  const project = makeProject({
    'tokens/primitives.json': PRIMITIVES,
    'tokens/semantic.json': SEMANTIC,
    'tokens/components/card.json': {
      card: { $type: 'dimension', gap: { $value: '{space.md}', $description: 'Gap between card rows' } },
    },
    'tokens/themes/dark.json': { bg: { $type: 'color', primary: { $value: '{color.blue.700}' } } },
  });
  try {
    const { groups, scales } = collectIndex({ source: join(project.dir, 'tokens') });
    const markdown = renderIndex(groups, scales);
    assert.match(markdown, /\| `--bg-primary` \| color \| Page background; changes per theme \|/);
    assert.match(markdown, /`--text-accent` \| color \| Links; text on `--bg-primary` \|/);
    assert.match(markdown, /`--font-size-body-lg` \| dimension \| _\(no description\)_ \|/);
    assert.match(markdown, /`--card-gap` \| dimension \| Gap between card rows \|/);
    assert.ok(markdown.indexOf('## bg') < markdown.indexOf('## card'), 'semantic roles must come first');
    assert.match(markdown, /- \*\*space\*\*: `--space-md` 16px/);
    assert.doesNotMatch(markdown, /--color-blue/);
  } finally {
    project.cleanup();
  }
});

test('--check passes on a fresh index and fails once tokens change', () => {
  const project = makeProject({ 'tokens/primitives.json': PRIMITIVES, 'tokens/semantic.json': SEMANTIC });
  try {
    assert.equal(runCli(project.dir, ['index']).status, 0);
    assert.equal(runCli(project.dir, ['index', '--check']).status, 0);

    const changed = { ...SEMANTIC, bg: { ...SEMANTIC.bg, primary: { $value: '{color.blue.700}', $description: 'Page' } } };
    const edited = makeProject({ 'tokens/primitives.json': PRIMITIVES, 'tokens/semantic.json': changed });
    try {
      runCli(edited.dir, ['index']);
      const written = readFileSync(join(edited.dir, 'TOKENS.md'), 'utf8');
      const changedAgain = { ...changed, bg: { ...changed.bg, primary: { $value: '{color.blue.500}', $description: 'P' } } };
      writeFileSync(join(edited.dir, 'tokens', 'semantic.json'), JSON.stringify(changedAgain));
      const stale = runCli(edited.dir, ['index', '--check']);
      assert.equal(stale.status, 1);
      assert.match(stale.stderr, /stale/);
      assert.equal(readFileSync(join(edited.dir, 'TOKENS.md'), 'utf8'), written, '--check wrote the file');
    } finally {
      edited.cleanup();
    }
  } finally {
    project.cleanup();
  }
});

test('validate warns about a semantic token with no description', () => {
  const project = makeProject({ 'tokens/primitives.json': PRIMITIVES, 'tokens/semantic.json': SEMANTIC });
  try {
    const { errors, warnings } = validate({ source: join(project.dir, 'tokens') });
    assert.deepEqual(errors, []);
    assert.deepEqual(warnings.filter((w) => /description/.test(w)), [
      'semantic.json: fontSize.bodyLg has no $description saying what the role is for',
    ]);
  } finally {
    project.cleanup();
  }
});
