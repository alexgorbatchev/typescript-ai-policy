import { mergeConfig } from "../shared/mergeConfig.ts";
import { printPackageUsageNoticeOnce } from "../shared/packageUsageNotice.ts";
import type { OxfmtConfig } from "./types.ts";

export type { OxfmtConfig, OxfmtOverride } from "./types.ts";

export type OxfmtConfigCallback = () => OxfmtConfig;

const DEFAULT_OXFMT_CONFIG: OxfmtConfig = {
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
  sortPackageJson: false,
};

export default function createOxfmtConfig(callback?: OxfmtConfigCallback): OxfmtConfig {
  printPackageUsageNoticeOnce();

  const userConfig = callback?.() ?? {};

  return mergeConfig(userConfig, DEFAULT_OXFMT_CONFIG);
}
