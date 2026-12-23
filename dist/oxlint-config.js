import { t as mergeConfig } from "./mergeConfig.js";
import { fileURLToPath } from "node:url";
import { defineConfig } from "oxlint";
//#region src/oxlint/assertNoRuleCollisions.ts
function readRuleNames(config) {
	const ruleNames = /* @__PURE__ */ new Set();
	if (config.rules) for (const ruleName of Object.keys(config.rules)) ruleNames.add(ruleName);
	if (config.overrides) for (const overrideConfig of config.overrides) {
		if (!overrideConfig.rules) continue;
		for (const ruleName of Object.keys(overrideConfig.rules)) ruleNames.add(ruleName);
	}
	return ruleNames;
}
function assertNoRuleCollisions(userConfig, defaultConfig) {
	const defaultRuleNames = readRuleNames(defaultConfig);
	const conflictingRuleNames = [...readRuleNames(userConfig)].filter((ruleName) => defaultRuleNames.has(ruleName));
	if (conflictingRuleNames.length === 0) return;
	conflictingRuleNames.sort();
	throw new Error(`User oxlint config must extend the shared policy instead of redefining existing rules. Remove these rule entries: ${conflictingRuleNames.join(", ")}. If you need to change a shared rule, update @alexgorbatchev/typescript-ai-policy itself instead of overriding it in a consumer config.`);
}
//#endregion
//#region src/oxlint/createOxlintConfig.ts
function readJsPluginSpecifier() {
	const pluginRelativePath = import.meta.url.endsWith("/createOxlintConfig.ts") ? "./plugin.ts" : "./oxlint-plugin.js";
	return fileURLToPath(new URL(pluginRelativePath, import.meta.url));
}
const DEFAULT_OXLINT_CONFIG = defineConfig({
	ignorePatterns: [
		".cache",
		".venv",
		"**/.astro",
		"**/.react-email",
		"**/dist",
		"**/node_modules",
		"**/*.generated.ts",
		"**/*.gen.ts",
		"**/routeTree.gen.ts",
		"**/.vitepress/cache",
		"**/.vitepress/dist"
	],
	plugins: [
		"unicorn",
		"typescript",
		"oxc",
		"react",
		"jest"
	],
	jsPlugins: [{
		name: "@alexgorbatchev",
		specifier: readJsPluginSpecifier()
	}],
	rules: {
		eqeqeq: "error",
		"@alexgorbatchev/no-react-create-element": "error",
		"@alexgorbatchev/no-imports-from-tests-directory": "error",
		"@alexgorbatchev/no-type-imports-from-constants": "error",
		"@alexgorbatchev/test-file-location-convention": "error",
		"@alexgorbatchev/no-fixture-exports-outside-fixture-entrypoint": "error",
		"@alexgorbatchev/no-lint-disable-comments": "error",
		"typescript/no-explicit-any": "error"
	},
	overrides: [
		{
			files: ["**/*.{ts,tsx,mts,cts}"],
			rules: {
				"@alexgorbatchev/interface-naming-convention": "error",
				"@alexgorbatchev/no-i-prefixed-type-aliases": "error",
				"@alexgorbatchev/no-direct-interface-to-type-assignment": "error",
				"@alexgorbatchev/no-inline-type-expressions": "error",
				"@alexgorbatchev/no-inline-type-imports": "error",
				"@alexgorbatchev/require-template-indent": "error"
			}
		},
		{
			files: ["**/*.tsx"],
			rules: {
				"@alexgorbatchev/testid-naming-convention": "error",
				"@alexgorbatchev/require-component-root-testid": "error",
				"@alexgorbatchev/component-file-contract": "error",
				"@alexgorbatchev/component-file-naming-convention": "error",
				"@alexgorbatchev/component-story-file-convention": "error"
			}
		},
		{
			files: ["**/*.stories.tsx"],
			rules: {
				"@alexgorbatchev/testid-naming-convention": "off",
				"@alexgorbatchev/require-component-root-testid": "off",
				"@alexgorbatchev/component-file-contract": "off",
				"@alexgorbatchev/component-file-naming-convention": "off",
				"@alexgorbatchev/component-story-file-convention": "off",
				"@alexgorbatchev/story-file-location-convention": "error",
				"@alexgorbatchev/story-meta-type-annotation": "error",
				"@alexgorbatchev/story-title-convention": "error",
				"@alexgorbatchev/story-export-contract": "error",
				"@alexgorbatchev/no-inline-fixture-bindings-in-tests": "error",
				"@alexgorbatchev/fixture-import-path-convention": "error"
			}
		},
		{
			files: ["**/*.test.tsx"],
			rules: {
				"@alexgorbatchev/testid-naming-convention": "off",
				"@alexgorbatchev/require-component-root-testid": "off",
				"@alexgorbatchev/component-file-contract": "off",
				"@alexgorbatchev/component-file-naming-convention": "off",
				"@alexgorbatchev/component-story-file-convention": "off"
			}
		},
		{
			files: [
				"**/use[A-Z]*.ts",
				"**/use[A-Z]*.tsx",
				"**/use-*.ts",
				"**/use-*.tsx"
			],
			rules: {
				"@alexgorbatchev/hook-file-contract": "error",
				"@alexgorbatchev/hook-file-naming-convention": "error",
				"@alexgorbatchev/hook-test-file-convention": "error"
			}
		},
		{
			files: ["**/index.{ts,tsx}"],
			rules: { "@alexgorbatchev/index-file-contract": "error" }
		},
		{
			files: ["**/constants.{ts,tsx,mts,cts}", "**/constants.d.{ts,tsx,mts,cts}"],
			rules: { "@alexgorbatchev/no-type-exports-from-constants": "error" }
		},
		{
			files: ["**/types.{ts,tsx,mts,cts}", "**/types.d.{ts,tsx,mts,cts}"],
			rules: { "@alexgorbatchev/no-value-exports-from-types": "error" }
		},
		{
			files: ["**/__tests__/**"],
			rules: { "@alexgorbatchev/no-module-mocking": "error" }
		},
		{
			files: ["**/__tests__/*.test.{ts,tsx}", "**/__tests__/**/*.test.{ts,tsx}"],
			rules: {
				"@alexgorbatchev/testid-naming-convention": "off",
				"@alexgorbatchev/require-component-root-testid": "off",
				"@alexgorbatchev/no-non-running-tests": "error",
				"@alexgorbatchev/no-conditional-logic-in-tests": "error",
				"@alexgorbatchev/no-throw-in-tests": "error",
				"@alexgorbatchev/no-test-file-exports": "error",
				"@alexgorbatchev/no-inline-fixture-bindings-in-tests": "error",
				"@alexgorbatchev/fixture-import-path-convention": "error",
				"jest/no-disabled-tests": "error",
				"jest/no-focused-tests": "error"
			}
		},
		{
			files: [
				"**/__tests__/fixtures.{ts,tsx}",
				"**/__tests__/**/fixtures.{ts,tsx}",
				"**/stories/fixtures.{ts,tsx}",
				"**/stories/**/fixtures.{ts,tsx}"
			],
			rules: {
				"@alexgorbatchev/fixture-file-contract": "error",
				"@alexgorbatchev/fixture-export-naming-convention": "error",
				"@alexgorbatchev/fixture-export-type-contract": "error"
			}
		},
		{
			files: [
				"**/__tests__/fixtures.{ts,tsx}",
				"**/__tests__/fixtures/**/*.{ts,tsx}",
				"**/__tests__/**/fixtures.{ts,tsx}",
				"**/__tests__/**/fixtures/**/*.{ts,tsx}",
				"**/stories/fixtures.{ts,tsx}",
				"**/stories/fixtures/**/*.{ts,tsx}",
				"**/stories/**/fixtures.{ts,tsx}",
				"**/stories/**/fixtures/**/*.{ts,tsx}"
			],
			rules: {
				"@alexgorbatchev/no-local-type-declarations-in-fixture-files": "error",
				"@alexgorbatchev/single-fixture-entrypoint": "error"
			}
		}
	]
});
function createOxlintConfig(callback) {
	const userConfig = callback?.() ?? defineConfig({});
	assertNoRuleCollisions(userConfig, DEFAULT_OXLINT_CONFIG);
	return defineConfig(mergeConfig(userConfig, DEFAULT_OXLINT_CONFIG));
}
//#endregion
export { createOxlintConfig as default };
