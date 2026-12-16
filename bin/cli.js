#!/usr/bin/env node

const command = process.argv[2];
const args = process.argv.slice(3);

function parseFlags(args, { positional = false } = {}) {
  const flags = { files: [] };
  const takesValue = {
    '--source': 'source',
    '--output': 'output',
    '--filename': 'filename',
    '--level': 'level',
    '--baseline': 'baseline',
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '--watch' || arg === '-w') {
      flags.watch = true;
      continue;
    }

    if (arg === '--strict') {
      flags.strict = true;
      continue;
    }

    if (arg === '--js') {
      flags.js = true;
      continue;
    }

    if (arg === '--check') {
      flags.check = true;
      continue;
    }

    if (arg === '--write-baseline') {
      flags.writeBaseline = true;
      continue;
    }

    if (arg in takesValue) {
      const value = args[i + 1];
      if (value === undefined || value.startsWith('-')) {
        throw new Error(`${arg} requires a value`);
      }
      flags[takesValue[arg]] = value;
      i++;
      continue;
    }

    if (positional && !arg.startsWith('-')) {
      flags.files.push(arg);
      continue;
    }

    throw new Error(`Unknown option: ${arg}`);
  }

  return flags;
}

function usage() {
  console.log('Usage: design-system <command>');
  console.log('');
  console.log('Commands:');
  console.log('  init                Scaffold tokens, DESIGN.md, and lint config');
  console.log('  build               Compile tokens to CSS custom properties');
  console.log('    --source <dir>    Token source directory (default: tokens)');
  console.log('    --output <dir>    Output directory (default: dist)');
  console.log('    --filename <name> Output filename (default: tokens.css)');
  console.log('    --js              Also emit tokens.js and tokens.d.ts');
  console.log('    --check           Fail if the built output is stale; write nothing');
  console.log('    --watch, -w       Rebuild on token file changes');
  console.log('  validate            Check token files for schema, value and reference errors');
  console.log('    --source <dir>    Token source directory (default: tokens)');
  console.log('    --strict          Also fail on pre-2025.10 value forms');
  console.log('  contrast            Check declared colour pairs against WCAG 2.1');
  console.log('    --source <dir>    Token source directory (default: tokens)');
  console.log('    --level <AA|AAA>  Override the level each pair declares');
  console.log('  index               Write a Markdown index of semantic tokens for agents');
  console.log('    --source <dir>    Token source directory (default: tokens)');
  console.log('    --output <file>   Index file (default: TOKENS.md)');
  console.log('    --check           Fail if the index is stale; write nothing');
  console.log('  inline [files...]   Find hardcoded values in style attributes (JSX, markup)');
  console.log('    --baseline <file> Allow the per-file counts recorded in <file>');
  console.log('    --write-baseline  Record the current counts in the baseline file');
}

try {
  switch (command) {
    case 'init': {
      const { init } = await import('./init.js');
      await init();
      break;
    }
    case 'build': {
      const flags = parseFlags(args);
      const { build, watchTokens } = await import('../build/build.js');
      await build(flags);
      if (flags.watch) watchTokens(flags);
      break;
    }
    case 'validate': {
      const flags = parseFlags(args);
      const { runValidate } = await import('../schema/validate.js');
      process.exitCode = runValidate(flags);
      break;
    }
    case 'contrast': {
      const flags = parseFlags(args);
      const { runContrast } = await import('../schema/contrast.js');
      process.exitCode = runContrast(flags);
      break;
    }
    case 'index': {
      const flags = parseFlags(args);
      const { writeIndex } = await import('../schema/index.js');
      writeIndex(flags);
      break;
    }
    case 'inline': {
      const flags = parseFlags(args, { positional: true });
      const { runInline } = await import('../schema/inline.js');
      process.exitCode = runInline(flags);
      break;
    }
    case 'help':
    case '--help':
    case '-h':
      usage();
      break;
    default:
      if (command) console.error(`Unknown command: ${command}\n`);
      usage();
      process.exitCode = command ? 1 : 0;
      break;
  }
} catch (err) {
  console.error(err.message || err);
  process.exit(1);
}
