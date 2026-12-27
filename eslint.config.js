import js from '@eslint/js';
import tsParser from '@typescript-eslint/parser';
import tsPlugin from '@typescript-eslint/eslint-plugin';

export default [
  { ignores: ['**/dist/**', '**/coverage/**', '**/.nx/**'] },
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: tsParser,
      parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    },
    plugins: { '@typescript-eslint': tsPlugin },
    rules: {
      ...tsPlugin.configs.recommended.rules,
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['apps/*/vite.config.ts'],
    languageOptions: { globals: { process: 'readonly' } },
  },
  {
    files: [
      'apps/game-collection/src/**/*.{ts,tsx}',
      'apps/tic-tac-toe/src/**/*.{ts,tsx}',
      'packages/device-capabilities/src/**/*.{ts,tsx}',
      'packages/ui/src/**/*.{ts,tsx}',
    ],
    languageOptions: {
      globals: {
        console: 'readonly',
        URL: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        window: 'readonly',
        Navigator: 'readonly',
        Window: 'readonly',
        HTMLButtonElement: 'readonly',
        HTMLElement: 'readonly',
        HTMLSpanElement: 'readonly',
        HTMLDivElement: 'readonly',
        HTMLDialogElement: 'readonly',
        HTMLFieldSetElement: 'readonly',
        HTMLInputElement: 'readonly',
        HTMLSelectElement: 'readonly',
        HTMLTextAreaElement: 'readonly',
        Node: 'readonly',
        PointerEvent: 'readonly',
        KeyboardEvent: 'readonly',
        WindowEventMap: 'readonly',
        clearTimeout: 'readonly',
        requestAnimationFrame: 'readonly',
        setTimeout: 'readonly',
        DeviceOrientationEvent: 'readonly',
        DeviceMotionEvent: 'readonly',
      },
    },
  },
];
