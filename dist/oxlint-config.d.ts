import { OxlintConfig, OxlintJsPluginAlias, OxlintOptions, OxlintOverride, OxlintRule, OxlintRuleSeverity, OxlintRules } from "./types.js";
export declare const FilenameStyle: {
  readonly PascalCase: 0;
  readonly DashCase: 1;
};
export type FilenameStyle = (typeof FilenameStyle)[keyof typeof FilenameStyle];
export type OxlintConfigCallback = () => OxlintConfig;
export type CreateOxlintConfigOptions = {
  filenameStyle?: FilenameStyle;
};
export type CreateOxlintConfigInput = OxlintConfig & CreateOxlintConfigOptions;
declare function createOxlintConfig(callback: OxlintConfigCallback): OxlintConfig;
declare function createOxlintConfig(input?: CreateOxlintConfigInput): OxlintConfig;
export { type OxlintConfig, type OxlintJsPluginAlias, type OxlintOptions, type OxlintOverride, type OxlintRule, type OxlintRuleSeverity, type OxlintRules, createOxlintConfig as default };