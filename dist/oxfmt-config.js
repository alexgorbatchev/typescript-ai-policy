import { t as printPackageUsageNoticeOnce } from "./packageUsageNotice.js";
import { t as mergeConfig } from "./mergeConfig.js";
import { defineConfig } from "oxfmt";
// src/oxfmt/createOxfmtConfig.ts
const DEFAULT_OXFMT_CONFIG = defineConfig({
	printWidth: 120,
	tabWidth: 2,
	useTabs: false,
	semi: true,
	singleQuote: false,
	quoteProps: "as-needed",
	jsxSingleQuote: false,
	trailingComma: "all",
	bracketSpacing: true,
	bracketSameLine: false,
	arrowParens: "always",
	endOfLine: "lf",
	sortPackageJson: false
});
function createOxfmtConfig(callback) {
	printPackageUsageNoticeOnce();
	const userConfig = callback?.() ?? defineConfig({});
	return defineConfig(mergeConfig(userConfig, DEFAULT_OXFMT_CONFIG));
}
export { createOxfmtConfig as default };
