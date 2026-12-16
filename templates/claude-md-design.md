## Design System

All UI uses the design token system. Read `DESIGN.md` for visual direction before any UI work, and `TOKENS.md` for the roles you may use. `TOKENS.md` is generated. It lists every role with what it is for, and the spacing and size scales. It leaves out colour primitives on purpose.

### Rules
- All colors via CSS custom properties from `dist/tokens.css`. Never hardcode hex, rgb, hsl, or named CSS colors. `rgb()` and `hsl()` are not escape hatches; `color-mix()` is allowed only when mixing tokens.
- All spacing via `--space-*` tokens. Never use arbitrary px/rem values for margin, padding, or gap. `0`, `auto` and percentages need no token.
- All font sizes via `--font-size-*` tokens.
- All font families via `--font-*` tokens (e.g. `--font-display`, `--font-body`).
- All border radii via `--radius-*` tokens.
- Use semantic token names (`--bg-primary`, `--text-secondary`) in component code, not primitive names (`--color-orange-100`).
- Read existing components before creating new ones.
- New components follow existing patterns (same file structure, same prop conventions, same naming).

Every rule above is enforced by `.stylelintrc.json`. If stylelint passes and a rule is still broken, the lint config is wrong and should be fixed rather than worked around.

### Theming
- Never write a dark-mode value into component CSS. No `@media (prefers-color-scheme: dark)` blocks, no `.dark` class overrides, no second hardcoded colour.
- A colour that changes between themes is a semantic token whose override lives in `tokens/themes/dark.json`. Add it there and rebuild.
- Components read the same `--bg-primary` in both themes. If a component needs to know which theme is active, the token set is wrong.
- `data-theme="dark"` or `data-theme="light"` on `<html>` forces a theme; with neither, the OS preference wins.

### Inline styles and JS
- Component code imports tokens: `import { tokens } from './dist/tokens.js'`, then `tokens.text.primary`. Never retype a variable name as a string, and never inline a raw value.
- `tokens.*` is a `var()` reference, so it follows the active theme. `values.*` is the base theme's resolved value and does not; use it only where a CSS variable cannot go, such as a canvas fill.
- Stylelint cannot see inline styles, so `npm run lint:inline` checks `style={{ }}` and `style=""` attributes against the same property list. A value it cannot read statically, such as a variable, is skipped, not approved.

### Accessibility
- A semantic colour pair that text sits on declares itself in `$extensions` under `com.lacrx.contrast`, and `npm run contrast:tokens` must pass before a palette change ships.
- Contrast is checked in every theme. A palette edit that passes in light and fails in dark is the normal failure, not an edge case.

### Token files
- Primitives: `tokens/primitives.json` (raw values, named by what they are)
- Semantic: `tokens/semantic.json` (role-based references, named by what they do; every value must be a reference, never a literal)
- Components: `tokens/components/*.json` (optional per-component overrides)
- Themes: `tokens/themes/*.json` (role overrides per theme; references only)
- Built CSS: see `DESIGN.md` frontmatter `built:` field for location (generated, do not edit)
- Visual direction: `DESIGN.md`

### Token descriptions
- Give every semantic token a `$description` that says what the role is for. Name any neighbour it is easy to confuse with: "Card and panel background. Not the page background; use bg.primary."
- `validate` warns on a semantic token with no description.
- The description is what an agent reads in `TOKENS.md` to pick a role, so a vague one ("Secondary") produces wrong picks.

### Commands
- `npm run validate:tokens` - check token files and resolve every reference
- `npm run build:tokens` - compile tokens to CSS custom properties
- `npm run index:tokens` - regenerate `TOKENS.md`
- `npm run lint:css` and `npm run lint:inline` - reject hardcoded values in stylesheets and style attributes

After editing any token file, run validate, build and index. The build fails and writes nothing if a reference does not resolve. Before finishing UI work, run both lints.
