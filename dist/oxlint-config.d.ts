import { OxlintConfig } from "oxlint";

//#region src/oxlint/createOxlintConfig.d.ts
type OxlintConfigCallback = () => OxlintConfig;
declare function createOxlintConfig(callback?: OxlintConfigCallback): OxlintConfig;
//#endregion
export { OxlintConfigCallback, createOxlintConfig as default };