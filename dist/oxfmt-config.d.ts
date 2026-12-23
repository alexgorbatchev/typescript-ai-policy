import { OxfmtConfig } from "oxfmt";

//#region src/oxfmt/createOxfmtConfig.d.ts
type OxfmtConfigCallback = () => OxfmtConfig;
declare function createOxfmtConfig(callback?: OxfmtConfigCallback): OxfmtConfig;
//#endregion
export { OxfmtConfigCallback, createOxfmtConfig as default };