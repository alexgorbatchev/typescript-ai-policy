import { OxlintConfig } from "oxlint";

//#region src/oxlint/FilenameStyle.d.ts
declare const FilenameStyle: any;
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