import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import astro from 'eslint-plugin-astro';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

/**
 * The recurring failure in this codebase is a second, hard-coded copy of
 * something that already has a source of truth — and every instance of it so
 * far has failed *silently*: `text-2xs` used 41 times but defined nowhere,
 * `font-body` pointing at a CSS variable that did not exist, a Zod schema and
 * a lexicon describing different records.
 *
 * The design rules in docs/brand.md are only real if they are enforced, so
 * the token rules below are the point of this config.
 */

/**
 * Tailwind arbitrary values: `bg-[#hex]`, `text-[13px]`, `shadow-[0_0_…]`, and
 * v4's shorthand for a variable, `bg-(--paper)`.
 */
const ARBITRARY_VALUE = /(^|[\s:])-?[a-z][a-zA-Z-]*-(\[[^\]]+\]|\([^)]+\))/;

/** A raw colour anywhere in a class string. */
const RAW_COLOR = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;

/**
 * A colour faded on the spot: `text-foreground/80`, `border-border/60`. Text is
 * de-emphasised by size and weight, never opacity (docs/design-system.md), and
 * a translucent rule or scrim is a named token in globals.css. Fractions such
 * as `w-1/2` and `-translate-x-1/2` are not colours and do not match.
 */
const OPACITY_MODIFIER =
  /(^|[\s:])(text|bg|border(-[trblxy])?|ring|ring-offset|outline|fill|stroke|divide|decoration|shadow|from|via|to|accent|caret|placeholder)-[a-z][a-z0-9-]*\/\d+(\s|$)/;

/**
 * Tailwind's own type sizes (`text-sm`, `text-xl`…) and tracking (`tracking-wider`).
 * The system names its sizes by role (`text-meta`, `text-heading`…) and its
 * tracking (`tracking-label`, `tracking-wordmark`): a size is chosen once,
 * in the `@theme` of globals.css, rather than approximated on each screen.
 */
const DEFAULT_SCALE =
  /(^|[\s:])(text-(xs|sm|base|lg|xl|[2-9]xl)|tracking-(wide|wider|widest))(\s|$)/;

/** The server asks the questions (`POST /api/questions`): the browser draws the step it is handed. */
const SERVER_ASKS = ['question-step', 'question-selector', 'discovery-questions', 'belief-state'].map((name) => ({
  name: `@/lib/palate/${name}`,
  message: 'The server picks and scores the questions; ask `nextQuestion` (src/lib/api-client.ts) and import only types.',
  allowTypeImports: true,
}));

const DEVICE_STORE_MESSAGE =
  'Only src/lib/device-store.ts touches device storage and the presence cookie; call its functions.';

/** A focus ring drawn by hand, which the base `:focus-visible` rule already draws. */
const HAND_FOCUS = /focus-visible:(ring|outline)/;

/** The primary button spelled out: forest deepening to ink on hover. */
const HAND_PRIMARY = /bg-secondary\b.*hover:bg-foreground\b|hover:bg-foreground\b.*bg-secondary\b/;

/**
 * The outline button spelled out: an ink edge that fills forest on hover.
 * Unprefixed only — the header's account link takes this look from `lg` up,
 * at the header's own compact size.
 */
const HAND_OUTLINE =
  /(^|\s)border-foreground\b.*(^|\s)hover:bg-secondary\b|(^|\s)hover:bg-secondary\b.*(^|\s)border-foreground\b/;

/**
 * The one forms spelled out by hand (docs/design-system.md): condensed caps
 * are `.label-caps` (a label), `.link-go` or `.link-quiet` (a text action); a link in a
 * sentence is `.link-inline`; a section heading is `SectionTitle` (or
 * `.section-title`), and a title inside a callout is `text-plate`; a ruled
 * state line is `Notice`.
 */
const HAND_CAPS = /font-condensed text-(label|meta)( font-(semibold|bold))? uppercase tracking-label/;
const HAND_INLINE_LINK = /underline decoration-muted-foreground/;
const HAND_HEADING = /font-serif text-heading font-bold/;
const HAND_NOTICE = /border-y border-(border|destructive) py-2\.5 text-meta/;
/**
 * A text action coloured by hand: `.link-go` and `.link-quiet` carry their ink.
 * (`hover:` colours are fine: the shape alone still needs one.)
 */
const HAND_LINK =
  /(^|\s)link-caps\b.*\s(text-secondary|text-muted-foreground)(\s|$)|(^|\s)(text-secondary|text-muted-foreground)\s(.*\s)?link-caps\b/;
/** A field's label and control stacked by hand: `Field` (ui.tsx). A slider's reads across a dot leader and is its own. */
const HAND_FIELD_MESSAGE =
  'Use `Field` (src/components/app/ui.tsx) for a labelled control: label, control, hint (docs/design-system.md).';
const HAND_FIELD = /(^|\s)flex flex-col gap-(1\.5|2)(\s|$)/;
const FORMS_MESSAGE =
  'Use the one form, not its parts (docs/design-system.md): `label-caps` for a caps label, ' +
  '`link-go` or `link-quiet` for a text action, `link-inline` for a link in a sentence, `SectionTitle` ' +
  '(or `section-title`) for a section heading, `Notice` for a ruled line about the screen, ' +
  'and `DrinkRow` for anything in a list.';

/**
 * Words typed straight into markup: JSX text with letters in it, or a
 * `placeholder`, `aria-label`, `title` or `alt` given as a literal. Interface
 * text lives in `src/lib/copy/` so the voice can be revised in one place.
 * Symbols and entities (`·`, `&rarr;`, `&times;`) carry no words and are fine.
 */
const COPY_MESSAGE =
  'Interface words belong in `src/lib/copy/`, not in the markup: add the string there ' +
  'and render it from the import (docs/brand.md, Rules).';
const WORDS = '(?!&[a-z]+;)[A-Za-z]{2}';
const COPY_ATTRIBUTES = '^(placeholder|aria-label|title|alt)$';

const COMPONENT_MESSAGE =
  'Use the design system class, not its parts: focus is drawn once by ' +
  '`:focus-visible` in globals.css (add focus-ring-inset or focus-ring-reveal ' +
  'for a variant), and the primary button is `btn btn-primary` (or ' +
  '`btn btn-reveal`, with `btn-lg` for the large size); the second action is ' +
  '`btn btn-outline`.';

const SCALE_MESSAGE =
  'Use the named type scale, not Tailwind\'s: `text-label`, `text-meta`, `text-ui`, ' +
  '`text-field`, `text-prose`, `text-plate`, `text-heading`, `text-subtitle`, `text-title`, ' +
  '`text-display`… (docs/design-system.md), and `tracking-label` or `tracking-wordmark`. ' +
  'If the role you need is missing, add it to the @theme in globals.css first.';

const TOKEN_MESSAGE =
  'Use a design token, not a literal. Colours, sizes and shadows belong in ' +
  'the @theme in globals.css — see docs/brand.md. If the token you ' +
  'need does not exist, add it there first.';

/**
 * Matches className="…" and class="…" on JSX and Astro elements. Template
 * literals and cn(…) calls are checked through the Literal selector too.
 */
const tokenRuleEntries = [
  {
    selector: `Literal[value=/${ARBITRARY_VALUE.source}/]`,
    message: TOKEN_MESSAGE,
  },
  {
    selector: `Literal[value=/${RAW_COLOR.source}/]`,
    message: TOKEN_MESSAGE,
  },
  {
    selector: `TemplateElement[value.raw=/${ARBITRARY_VALUE.source}/]`,
    message: TOKEN_MESSAGE,
  },
  {
    selector: `Literal[value=/${OPACITY_MODIFIER.source}/]`,
    message: TOKEN_MESSAGE,
  },
  {
    selector: `TemplateElement[value.raw=/${OPACITY_MODIFIER.source}/]`,
    message: TOKEN_MESSAGE,
  },
  { selector: `Literal[value=/${DEFAULT_SCALE.source}/]`, message: SCALE_MESSAGE },
  { selector: `TemplateElement[value.raw=/${DEFAULT_SCALE.source}/]`, message: SCALE_MESSAGE },
  { selector: `JSXText[value=/${WORDS}/]`, message: COPY_MESSAGE },
  {
    selector: `JSXAttribute[name.name=/${COPY_ATTRIBUTES}/] > Literal[value=/[A-Za-z]/]`,
    message: COPY_MESSAGE,
  },
  ...[HAND_FOCUS, HAND_PRIMARY, HAND_OUTLINE].flatMap((pattern) => [
    { selector: `Literal[value=/${pattern.source}/]`, message: COMPONENT_MESSAGE },
    { selector: `TemplateElement[value.raw=/${pattern.source}/]`, message: COMPONENT_MESSAGE },
  ]),
  ...[HAND_CAPS, HAND_LINK, HAND_INLINE_LINK, HAND_HEADING, HAND_NOTICE].flatMap((pattern) => [
    { selector: `Literal[value=/${pattern.source}/]`, message: FORMS_MESSAGE },
    { selector: `TemplateElement[value.raw=/${pattern.source}/]`, message: FORMS_MESSAGE },
  ]),
  {
    selector: `JSXOpeningElement[name.name="label"] > JSXAttribute > Literal[value=/${HAND_FIELD.source}/]`,
    message: HAND_FIELD_MESSAGE,
  },
];

export default [
  {
    ignores: [
      'node_modules/**',
      '.astro/**',
      'dist/**',
      'build/**',
      '.wrangler/**',
      'package-lock.json',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...astro.configs.recommended,

  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },

  // React hooks — the quiz flow leans on effect ordering, so exhaustive-deps
  // violations here are real bugs rather than noise.
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },

  // Token discipline, as an error on every page, layout and component.
  {
    files: [
      'src/pages/**/*.{astro,ts,tsx}',
      'src/layouts/**/*.{astro,ts,tsx}',
      'src/components/**/*.{astro,ts,tsx}',
    ],
    rules: { 'no-restricted-syntax': ['error', ...tokenRuleEntries] },
  },

  /**
   * What the device keeps has one owner (AGENTS.md, Single sources of truth):
   * device-store.ts reads and writes storage and the presence cookie, and
   * device-presence.ts says what the cookie holds. Anything else asks them.
   */
  {
    files: ['src/**/*.{ts,tsx,astro}'],
    ignores: ['src/lib/device-store.ts', 'src/lib/device-presence.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'localStorage', message: DEVICE_STORE_MESSAGE },
        { name: 'sessionStorage', message: DEVICE_STORE_MESSAGE },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'window', property: 'localStorage', message: DEVICE_STORE_MESSAGE },
        { object: 'window', property: 'sessionStorage', message: DEVICE_STORE_MESSAGE },
        { object: 'globalThis', property: 'localStorage', message: DEVICE_STORE_MESSAGE },
        { object: 'globalThis', property: 'sessionStorage', message: DEVICE_STORE_MESSAGE },
        { object: 'document', property: 'cookie', message: DEVICE_STORE_MESSAGE },
      ],
    },
  },

  // Production keeps the server's logs, and an error's message can quote what it was handling.
  {
    files: ['src/lib/**/*.ts', 'src/pages/**/*.{ts,astro}', 'src/worker.ts'],
    ignores: ['src/lib/log.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'console', property: 'error', message: 'Use logError (src/lib/log.ts), which leaves out what an error quotes.' },
        { object: 'console', property: 'log', message: 'Log a fixed event with console.info, or an error with logError (src/lib/log.ts).' },
      ],
    },
  },

  /**
   * `src/env.d.ts` is Astro's ambient-types entry point and a triple-slash
   * reference is the only way to pull in `.astro/types.d.ts`, which is
   * generated (and gitignored) rather than importable. Without it the content
   * collection resolves as `any` in every page that reads it.
   */
  {
    files: ['src/env.d.ts'],
    rules: { '@typescript-eslint/triple-slash-reference': 'off' },
  },

  // Layer boundaries: lib -> hooks -> components, view models in src/lib/views/ stay pure,
  // and components draw view models rather than running ranking/terrain/comparison logic directly.
  {
    files: ['src/lib/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/hooks/*', '../hooks/*', '../../hooks/*'],
              message: 'src/lib/ must not import from src/hooks/ — keep domain modules independent of React hooks.',
            },
            {
              group: ['@/components/*', '../components/*', '../../components/*'],
              message: 'src/lib/ must not import from src/components/.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/lib/views/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: 'src/lib/views/ must be pure TypeScript — keep React in hooks and components.' },
            { name: 'react-dom', message: 'src/lib/views/ must be pure TypeScript — keep React in hooks and components.' },
          ],
          patterns: [
            {
              group: ['**/device-store'],
              message: 'src/lib/views/ must be pure and isomorphic — read device storage in hooks.',
            },
            {
              group: ['@/hooks/*', '../hooks/*', '../../hooks/*'],
              message: 'src/lib/views/ must not import from src/hooks/.',
            },
            {
              group: ['@/components/*', '../components/*', '../../components/*'],
              message: 'src/lib/views/ must not import from src/components/.',
            },
            {
              group: ['**/*.server', '**/*.server.ts'],
              message: 'src/lib/views/ must be isomorphic and must not import *.server.ts modules.',
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/hooks/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            ...SERVER_ASKS,
            {
              name: '@/lib/atproto/records',
              message: 'Browser code may only import types from @/lib/atproto/records (use vocab.ts or elicitation-record.ts at runtime).',
              allowTypeImports: true,
            },
          ],
          patterns: [
            {
              group: ['**/*.server', '**/*.server.ts'],
              message: 'Client hooks and components must not import *.server.ts modules.',
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/components/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            ...SERVER_ASKS,
            {
              name: '@/lib/atproto/records',
              message: 'Browser code may only import types from @/lib/atproto/records (use vocab.ts or elicitation-record.ts at runtime).',
              allowTypeImports: true,
            },
            {
              name: '@/lib/palate/terrain',
              message: 'Compute terrain views in src/lib/views/ or hooks, not in components.',
              allowTypeImports: true,
            },
            {
              name: '@/lib/palate/compare',
              message: 'Compute comparisons in src/lib/views/ or hooks, not in components.',
              allowTypeImports: true,
            },
            {
              name: '@/lib/palate/overlays',
              message: 'Compute overlay rankings and filters in src/lib/views/ or hooks, not in components.',
              allowTypeImports: true,
            },
            {
              name: '@/lib/palate/fog',
              message: 'Compute fog in hooks, not in components.',
              allowTypeImports: true,
            },
            {
              name: '@/lib/palate/track',
              message: 'Compute track views in src/lib/views/ or hooks, not in components.',
              allowTypeImports: true,
            },
            {
              name: '@/lib/palate/palate-state',
              message: 'Keep palate-state math out of components; compute in src/lib/views/ or hooks.',
              allowTypeImports: true,
            },
            {
              name: '@/lib/palate/taste-reading',
              message: 'Keep taste-reading logic out of components; compute in src/lib/views/ or hooks.',
              allowTypeImports: true,
            },
            {
              name: '@/lib/drinks/menu-rank',
              message: 'Rank menus in src/lib/views/ or hooks, not in components.',
              allowTypeImports: true,
            },
            {
              name: '@/lib/drinks/menu-audit',
              message: 'Compute menu coverage in src/lib/views/, not in components.',
              allowTypeImports: true,
            },
            {
              name: '@/lib/drinks/open-bar',
              message: 'Compute open-bar state in src/lib/views/ or hooks, not in components.',
              allowTypeImports: true,
            },
          ],
          patterns: [
            {
              group: ['**/*.server', '**/*.server.ts'],
              message: 'Client hooks and components must not import *.server.ts modules.',
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },

  {
    files: ['tests/**/*.ts', 'scripts/**/*.mjs', '*.config.{ts,mjs}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      'no-restricted-syntax': 'off',
    },
  },
];
