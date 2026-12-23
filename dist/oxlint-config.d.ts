import { OxlintConfig } from "oxlint";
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
export { createOxlintConfig as default };