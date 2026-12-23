import { OxlintConfig } from "oxlint";
//#region src/oxlint/filenameStyle.d.ts
declare const FilenameStyle: {
  readonly PascalCase: 0;
  readonly DashCase: 1;
};
type FilenameStyle = (typeof FilenameStyle)[keyof typeof FilenameStyle];
//#endregion
//#region src/oxlint/createOxlintConfig.d.ts
type OxlintConfigCallback = () => OxlintConfig;
type CreateOxlintConfigOptions = {
  filenameStyle?: FilenameStyle;
};
type CreateOxlintConfigInput = OxlintConfig & CreateOxlintConfigOptions;
declare function createOxlintConfig(callback: OxlintConfigCallback): OxlintConfig;
declare function createOxlintConfig(input?: CreateOxlintConfigInput): OxlintConfig;
//#endregion
export { CreateOxlintConfigInput, CreateOxlintConfigOptions, FilenameStyle, OxlintConfigCallback, createOxlintConfig as default };