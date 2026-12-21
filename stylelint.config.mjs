/**
 * The token rules for hand-written CSS, as eslint.config.mjs has them for
 * class names: a colour, a type size or a face is defined once, as a token
 * (a custom property in globals.css), and everything else names the token.
 * A literal is allowed only where a custom property is defined.
 */

/** A colour written out, anywhere but a custom property's definition. */
const RAW_COLOUR = [
  '/#[0-9a-fA-F]{3,8}\\b/',
  '/\\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\\(\\s*[0-9.]/',
];

const NOT_A_TOKEN = '/^(?!--)/';

/** @type {import('stylelint').Config} */
export default {
  extends: ['stylelint-config-recommended'],
  overrides: [{ files: ['**/*.astro'], customSyntax: 'postcss-html' }],
  ignoreFiles: ['dist/**', 'node_modules/**', '.astro/**', 'public/**'],
  rules: {
    // Tailwind 4's own at-rules.
    'at-rule-no-unknown': [
      true,
      { ignoreAtRules: ['theme', 'utility', 'source', 'custom-variant', 'variant', 'apply', 'reference', 'plugin', 'config'] },
    ],
    // `--spacing(…)` and `--alpha(…)` are Tailwind functions.
    'function-no-unknown': [true, { ignoreFunctions: ['/^--/', 'theme'] }],
    // `@import 'tailwindcss' source(none)`, `@apply` with Tailwind's classes,
    // and `&` at the top of a `@utility`, which is its root.
    'import-notation': null,
    'at-rule-prelude-no-invalid': null,
    'nesting-selector-no-missing-scoping-root': null,

    // Colours: a token, through `hsl(var(--…))`. Named colours too (`white`).
    'declaration-property-value-disallowed-list': [
      { [NOT_A_TOKEN]: RAW_COLOUR },
      { message: (property) => `${property}: use a colour token (hsl(var(--…))), not a literal. Add the token to globals.css first.` },
    ],
    'color-named': ['never', { message: 'Use a colour token (hsl(var(--…))), not a named colour.' }],

    // Type: the scale and the faces in the @theme, nothing approximated.
    'declaration-property-value-allowed-list': [
      {
        'font-size': ['/^var\\(--text-[a-z0-9-]+\\)$/', 'inherit', '100%'],
        'font-family': ['/^var\\(--font-[a-z0-9-]+\\)/', 'inherit'],
      },
      { message: (property) => `${property}: name a size or face from the @theme in globals.css (var(--text-…), var(--font-…)).` },
    ],

    // Breakpoints: Tailwind's, by name, so `lg:` in a class and a media query
    // here change at the same width. Container queries measure their own box.
    // `theme()` is resolved by Tailwind at build time; the validator cannot read it.
    'media-query-no-invalid': null,
    'media-feature-name-value-allowed-list': [
      { '/^(min-|max-)?width$/': ['/^theme\\(--breakpoint-[a-z0-9]+\\)$/'] },
      { message: () => 'Use a named breakpoint, @media (width >= theme(--breakpoint-lg)), not a width.' },
    ],

    // A rule that has to win says so by where it sits, not by force.
    'declaration-no-important': true,
  },
};
