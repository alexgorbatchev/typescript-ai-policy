import { OxfmtConfig } from "oxfmt";
export type OxfmtConfigCallback = () => OxfmtConfig;
export default function createOxfmtConfig(callback?: OxfmtConfigCallback): OxfmtConfig;