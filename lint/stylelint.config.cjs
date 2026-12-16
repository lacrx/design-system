// Shared Stylelint config: forces every visual value through a design token.
//
// The property list (lint/properties.cjs) is the enforcement half of the rules
// written into a consuming project's CLAUDE.md by `design-system init` (see
// templates/claude-md-design.md). A rule documented there is enforced here, and
// `design-system inline` applies the same list to style attributes.

const {
  COLOR_PROPS,
  SPACING_PROPS,
  RADIUS_PROPS,
  TYPE_PROPS,
  IGNORED_VALUES,
} = require('./properties.cjs');

module.exports = {
  plugins: ['stylelint-declaration-strict-value'],
  rules: {
    'scale-unlimited/declaration-strict-value': [
      [...COLOR_PROPS, ...SPACING_PROPS, ...RADIUS_PROPS, ...TYPE_PROPS],
      {
        ignoreValues: IGNORED_VALUES,
        // By default ANY function counts as an acceptable substitute for a
        // token, so `color: rgb(0 0 0)` would pass. Colours must come from a
        // variable; the size properties keep functions because calc() and
        // clamp() on top of tokens are legitimate.
        //
        // NOTE: exact property keys work here, regex keys do not (see
        // properties.cjs).
        ignoreFunctions: Object.fromEntries([['', true], ...COLOR_PROPS.map((p) => [p, false])]),
        expandShorthand: true,
        disableFix: true,
        // Placeholders are ${types}, ${value} and ${property}. The `{{ x }}`
        // form is not interpolated and ships the literal braces to the user.
        message:
          'Use a design token (CSS custom property) instead of "${value}" for ${property}',
      },
    ],

    // Ban named colors (red, blue, etc.)
    'color-named': 'never',
  },
};
