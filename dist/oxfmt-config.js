import { t as mergeConfig } from "./mergeConfig.js";
import { defineConfig } from "oxfmt";
//#region src/oxfmt/createOxfmtConfig.ts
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
	return defineConfig(mergeConfig(callback?.() ?? defineConfig({}), DEFAULT_OXFMT_CONFIG));
}
//#endregion
export { createOxfmtConfig as default };
