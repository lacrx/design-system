---
id: 2026-12-16-agent-token-index
tier: 2
status: accepted
quiet: no
paths:
  - schema/index.js
  - schema/inline.js
  - schema/validate.js
  - lint/properties.cjs
  - lint/stylelint.config.cjs
  - bin/cli.js
  - bin/init.js
  - templates/claude-md-design.md
  - package.json
  - .github/workflows/ci.yml
---

# A token index and a style-attribute check for agent-written UI

## Problem

Observed on 2026-12-16, auditing this repo and its one consumer, `urbanist.frontend`:

- `package.json` declared `engines.node >=20.0.0` and CI tested Node 20. Style Dictionary
  5.8.0, a dependency, declares `node >=22.0.0`. The floor was false.
- An agent writing UI had no short list of the roles it may use. The consumer's agents read
  `token-manifest.json`, which lists primitives next to roles. The research behind this
  change (report `2026-12-16-design-tokens-for-agent-built-frontends`) found agents pick
  primitives when both are offered, and follow a role list with descriptions far better.
- Stylelint reads stylesheets only. The consumer has about 19 hardcoded values in
  `style={{ }}` props, such as `fontSize: "0.75rem"` and `borderRadius: "3px"`, that no
  check sees.
- Nothing warned when a semantic token had no `$description`. That text is what an agent
  uses to choose between `bg.primary` and `bg.secondary`.

## Invariants

- **S1** `engines.node` SHALL be no lower than the highest floor of a runtime dependency
  (22), and CI SHALL test that floor.
- **S2** WHEN `design-system index` runs, it SHALL write every semantic and component
  token as the CSS variable the build emits, with its type and `$description`. It SHALL
  list size-scale primitives (spacing, font size, radius, shadow) with their values, and
  SHALL write no colour or font-family primitive.
- **S3** The index SHALL contain no timestamp, and IF the file differs from a fresh render,
  THEN `index --check` SHALL exit non-zero and write nothing.
- **S4** WHEN a semantic token has no `$description`, `validate` SHALL warn, and
  `validate --strict` SHALL fail. A theme override SHALL NOT need its own description.
- **S5** `design-system inline` and the Stylelint config SHALL read one property list
  (`lint/properties.cjs`). WHEN a style attribute gives a listed property a literal that is
  not an ignored keyword and holds no `var(--`, THEN `inline` SHALL report the file and
  line and exit non-zero.
- **S6** WHEN `--baseline` is given, `inline` SHALL fail only a file with more findings than
  its baseline count. A file absent from the baseline has a count of 0.
- **S7** `init` SHALL add `index:tokens` and `lint:inline` scripts.

## Blast radius

- **The index names a variable the build does not emit.** An agent then writes
  `var(--wrong)`, which renders as nothing with no error. S2's test builds the full example
  and checks every indexed name against the stylesheet, so a drift in naming fails CI.
- **`inline` misses a value.** It is a scanner, not a parser. A value held in a variable
  or a template literal is skipped. The miss is quiet by design, and the README and
  the template both say so. A false positive is loud: the command fails and names the line.
- **The description warning is noisy.** It is a warning, so a build never fails on it
  unless `--strict` is set. Both shipped examples now carry full descriptions.
- **Raising the Node floor.** A consumer on Node 20 gets an `engines` warning from npm.
  Style Dictionary already failed there, so no working setup breaks.

## Verification

| Invariant | How |
|---|---|
| S1 | `package.json` `engines`; `.github/workflows/ci.yml` matrix `['22', '24']` |
| S2 | `test/index.test.js::every indexed variable exists in the built stylesheet`, `::lists roles with their use, contrast pair and theme note; scales by value; no colour primitive`, `::names variables the way the CSS build does` |
| S3 | `test/index.test.js::--check passes on a fresh index and fails once tokens change` |
| S4 | `test/index.test.js::validate warns about a semantic token with no description`; CI runs `validate --strict` on `examples/full` |
| S5 | `test/inline.test.js::inline checks exactly the properties the Stylelint config checks`, and the flags, accepts, shorthand, markup and CLI-exit tests |
| S6 | `test/inline.test.js::a baseline tolerates existing findings and fails on new ones` |
| S7 | `test/init.test.js::wires the lint tooling the scaffolded config needs to run` |

## Rejected

- **An ESLint rule for inline styles instead of `inline`.** It needs ESLint, a parser per
  framework (JSX, Astro, Vue, Svelte) and a second copy of the property list. The consumer
  has no ESLint. A scanner over one shared list covers the literal case, which is the
  case agents write.
- **Leave every primitive out of the index.** Both consuming sites keep spacing, font size
  and radius as primitives only, with no semantic layer. Leaving them out would hide the
  very scales the lint rules demand. Colour is different: every use has a role.
- **Index from `token-manifest.json` or the built CSS.** Both have lost `$description` and
  the layer a token came from, so primitives cannot be left out reliably.
- **Put the index into CLAUDE.md directly.** CLAUDE.md is hand-written. A generated block
  in it would be paraphrased by the next edit. A separate generated file with `--check`
  stays honest.
- **Make a missing description an error.** It would break every consumer at once on
  upgrade. The warning plus `--strict` lets each project opt in.
- **An MCP server for token lookup.** The research found a static index gives most of the
  gain at a fraction of the token cost, and it works in every harness.
