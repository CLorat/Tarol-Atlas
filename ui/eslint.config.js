// ESLint flat config, copied from Tarol-Svelte. Warnings are errors (`--max-warnings 0`).
import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import ts from 'typescript-eslint';

export default ts.config(
    { ignores: ['dist/**', 'test-results/**', 'playwright-report/**', '**/*.d.ts'] },
    js.configs.recommended,
    ...ts.configs.strictTypeChecked,
    ...ts.configs.stylisticTypeChecked,
    ...svelte.configs.recommended,
    {
        languageOptions: {
            globals: { ...globals.browser, ...globals.node },
            parserOptions: {
                projectService: true,
                tsconfigRootDir: import.meta.dirname,
                extraFileExtensions: ['.svelte'],
            },
        },
        linterOptions: { reportUnusedDisableDirectives: 'error' },
        rules: {
            '@typescript-eslint/no-explicit-any': 'error',
            '@typescript-eslint/consistent-type-imports': 'error',
            '@typescript-eslint/explicit-module-boundary-types': 'error',
            'no-console': 'error',
        },
    },
    { files: ['**/*.svelte', '**/*.svelte.ts'], languageOptions: { parserOptions: { parser: ts.parser } } },
    {
        // tests are not public API, and an index into a fixture the test just built is known to exist
        files: ['e2e/**', 'src/**/*.test.ts'],
        rules: {
            '@typescript-eslint/explicit-module-boundary-types': 'off',
            '@typescript-eslint/no-non-null-assertion': 'off',
        },
    },
    {
        files: ['*.config.js', '*.config.ts'],
        extends: [ts.configs.disableTypeChecked],
        rules: { 'no-console': 'off', '@typescript-eslint/explicit-module-boundary-types': 'off' },
    },
);
