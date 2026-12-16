// The properties that must take a design token, and the values that never
// need one. Shared by the Stylelint config (CSS files) and `design-system
// inline` (style attributes in markup and JSX), so the two cannot disagree
// about what counts as a hardcoded value.

// `border` and `background` are deliberately absent: Stylelint's
// `expandShorthand` splits them and checks the longhands below, so
// `border: 1px solid var(--x)` passes while `border: 1px solid #ccc` is caught
// on its colour. The inline checker handles them through COLOR_SHORTHANDS.
const COLOR_PROPS = [
  'color',
  'background-color',
  'border-color',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
  'outline-color',
  'box-shadow',
  'text-decoration-color',
  'fill',
  'stroke',
];

const SPACING_PROPS = [
  'margin',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'margin-block',
  'margin-inline',
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'padding-block',
  'padding-inline',
  'gap',
  'row-gap',
  'column-gap',
];

const RADIUS_PROPS = ['border-radius'];

const TYPE_PROPS = ['font-size', 'font-family'];

// Shorthands that may carry a colour among other parts. Only their colour is
// checked, because a width or a line style is not a token decision.
const COLOR_SHORTHANDS = [
  'background',
  'border',
  'border-top',
  'border-right',
  'border-bottom',
  'border-left',
  'outline',
  'text-decoration',
];

// Values that are not design decisions and so never need a token. Zero, auto
// and percentages are layout maths; the keywords are CSS plumbing.
//
// NOTE: this must stay a flat array. The hash form keyed by property regex is
// documented by the Stylelint plugin but does not match in v1.10.x, so every
// key silently falls through and the whole list stops working. Exact-string
// keys do work if per-property sets are ever needed.
const IGNORED_VALUES = [
  // color-mix is only allowed when it is mixing tokens, not raw colours.
  '/^color-mix\\(.*var\\(--.*\\)$/',
  'transparent',
  'inherit',
  'currentColor',
  'currentcolor',
  'none',
  'initial',
  'unset',
  'revert',
  'auto',
  '0',
  '/^-?\\d+(\\.\\d+)?%$/',
  '/^-?\\d+(\\.\\d+)?fr$/',
];

module.exports = {
  COLOR_PROPS,
  SPACING_PROPS,
  RADIUS_PROPS,
  TYPE_PROPS,
  COLOR_SHORTHANDS,
  IGNORED_VALUES,
};
