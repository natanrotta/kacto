// GSAP has one entry point, `src/design-system/motion` (see .claude/patterns/frontend.md § Animations).
// Repeated in every override that sets `no-restricted-imports`, since an override replaces the rule.
const GSAP_PATHS = [
  {
    name: 'gsap',
    message:
      'Import gsap from @/design-system/motion/runtime/gsapRuntime: the one runtime with the app config and useGsapScope.',
  },
];

module.exports = {
  root: true,
  env: { browser: true, es2020: true },
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:react-hooks/recommended',
  ],
  ignorePatterns: ['dist', '.eslintrc.cjs'],
  parser: '@typescript-eslint/parser',
  plugins: ['react-refresh'],
  rules: {
    'react-refresh/only-export-components': [
      'warn',
      { allowConstantExport: true },
    ],
    '@typescript-eslint/no-explicit-any': 'warn',
    // `while (true)` is a legit pattern for stream readers and event loops;
    // exempt it so the rule still catches `if (true)` style mistakes.
    'no-constant-condition': ['error', { checkLoops: false }],
    // Allow `_` / `_foo` for intentionally-discarded destructured keys and
    // unused function parameters — this is the canonical convention and
    // pretending those are bugs just trains people to add eslint-disables.
    '@typescript-eslint/no-unused-vars': [
      'error',
      {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
        destructuredArrayIgnorePattern: '^_',
      },
    ],
    'no-restricted-imports': ['error', { paths: GSAP_PATHS }],
  },
  // The graph check in scripts/architecture.mjs also resolves relative and lazy imports.
  overrides: [
    {
      // A dev-only catalog exports a descriptor with live examples, not a refresh boundary.
      files: ['src/**/*.catalog.tsx'],
      rules: { 'react-refresh/only-export-components': 'off' },
    },
    {
      files: ['src/design-system/motion/runtime/gsapRuntime.ts'],
      rules: { 'no-restricted-imports': 'off' },
    },
    {
      // Chakra UI v3 snippets — design-system primitives that intentionally
      // co-locate hook + component + type exports (the upstream shape). Exempt
      // from the HMR-oriented react-refresh rule; they are vendored building
      // blocks, not feature components.
      files: ['src/design-system/primitives/**/*.{ts,tsx}'],
      rules: {
        'react-refresh/only-export-components': 'off',
      },
    },
    {
      // domain is pure — no framework, no other layers.
      files: ['src/modules/*/domain/**/*.{ts,tsx}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: GSAP_PATHS,
            patterns: [
              {
                group: [
                  '@/modules/*/infrastructure/**',
                  '**/infrastructure/**',
                ],
                message:
                  'domain must not import infrastructure (Clean Architecture: domain ← infrastructure ← presentation).',
              },
              {
                group: [
                  '@/modules/*/{pages,components,hooks}/**',
                  '**/{pages,components,hooks}/**',
                ],
                message: 'domain must not import presentation.',
              },
            ],
          },
        ],
      },
    },
    {
      // presentation reaches repositories through core/di + a hook, never infrastructure directly.
      files: ['src/modules/*/{pages,components,hooks}/**/*.{ts,tsx}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: GSAP_PATHS,
            patterns: [
              {
                group: [
                  '@/modules/*/infrastructure/**',
                  '**/infrastructure/**',
                ],
                message:
                  'presentation must not import infrastructure directly — resolve the repository via core/di and consume it through a hook.',
              },
            ],
          },
        ],
      },
    },
  ],
};
