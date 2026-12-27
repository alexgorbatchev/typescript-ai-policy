import { mergeConfig } from "./mergeConfig.js";
import { printPackageUsageNoticeOnce } from "./packageUsageNotice.js";
// src/oxfmt/createOxfmtConfig.ts
const DEFAULT_OXFMT_CONFIG = {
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
};
function createOxfmtConfig(callback) {
	printPackageUsageNoticeOnce();
	const userConfig = callback?.() ?? {};
	return mergeConfig(userConfig, DEFAULT_OXFMT_CONFIG);
}
export { createOxfmtConfig as default };
