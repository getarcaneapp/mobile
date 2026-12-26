import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite-plus';

const generated = [
	'ios/**',
	'android/**',
	'.expo/**',
	'assets/**',
	'modules/*/ios/**',
	'modules/*/android/**',
	'targets/*/Assets.xcassets/**',
	'pnpm-lock.yaml'
];

export default defineConfig({
	resolve: {
		alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) }
	},
	fmt: {
		useTabs: true,
		singleQuote: true,
		trailingComma: 'none',
		printWidth: 100,
		sortPackageJson: true,
		ignorePatterns: generated
	},
	lint: {
		ignorePatterns: generated,
		jsPlugins: [{ name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' }],
		plugins: ['oxc', 'typescript', 'unicorn', 'react', 'import'],
		rules: {
			'vite-plus/prefer-vite-plus-imports': 'error',
			'typescript/no-meaningless-void-operator': 'off',
			'eslint/eqeqeq': 'error',
			'import/no-cycle': 'error',
			'react/exhaustive-deps': 'error',
			'react/jsx-key': 'error',
			'react/jsx-no-useless-fragment': 'error',
			'react/no-danger': 'error',
			'react/purity': 'error',
			'react/rules-of-hooks': 'error',
			'react/set-state-in-effect': 'off',
			'typescript/no-explicit-any': 'error',
			'typescript/no-floating-promises': 'error',
			'typescript/no-misused-promises': 'error',
			'typescript/no-non-null-assertion': 'error',
			'typescript/only-throw-error': 'error',
			'typescript/switch-exhaustiveness-check': [
				'error',
				{ considerDefaultExhaustiveForUnions: true }
			]
		},
		overrides: [
			{
				files: ['src/**/__tests__/**', 'src/features/compose/model/project-draft-snapshot.ts'],
				rules: { 'typescript/no-non-null-assertion': 'off' }
			}
		],
		options: { typeAware: true, typeCheck: true }
	},
	test: {
		include: ['src/**/__tests__/**/*.test.ts'],
		environment: 'node'
	},
	staged: {
		'*': 'vp check --fix'
	}
});
