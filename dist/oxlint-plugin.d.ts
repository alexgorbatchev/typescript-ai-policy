type PluginMeta = {
  name: string;
};
type PluginRules = Record<string, unknown>;
type OxlintPlugin = {
  meta: PluginMeta;
  rules: PluginRules;
};
declare const plugin: OxlintPlugin;
export { plugin as default };