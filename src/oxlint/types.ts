export type OxlintRuleSeverity = "allow" | "off" | "warn" | "error" | "deny" | number;
export type OxlintRule = OxlintRuleSeverity | [OxlintRuleSeverity, ...unknown[]];
export type OxlintRules = Record<string, OxlintRule | undefined>;
export type OxlintPlugin =
  | "eslint"
  | "react"
  | "unicorn"
  | "typescript"
  | "oxc"
  | "import"
  | "jsdoc"
  | "jest"
  | "vitest"
  | "jsx-a11y"
  | "nextjs"
  | "react-perf"
  | "promise"
  | "node"
  | "vue";
export type OxlintCategory = "correctness" | "nursery" | "pedantic" | "perf" | "restriction" | "style" | "suspicious";
export type OxlintGlobal = "readonly" | "writable" | "off";

export type OxlintJsPluginAlias = {
  name: string;
  specifier: string;
};

export type OxlintOptions = {
  denyWarnings?: boolean;
  maxWarnings?: number;
  reportUnusedDisableDirectives?: OxlintRuleSeverity;
  respectEslintDisableDirectives?: boolean;
  typeAware?: boolean;
  typeCheck?: boolean;
};

export type OxlintOverride = {
  env?: Record<string, boolean>;
  excludeFiles?: string[];
  files: string[];
  globals?: Record<string, OxlintGlobal>;
  jsPlugins?: Array<string | OxlintJsPluginAlias> | null;
  plugins?: OxlintPlugin[];
  rules?: OxlintRules;
};

export type OxlintConfig = {
  categories?: Partial<Record<OxlintCategory, OxlintRuleSeverity>>;
  env?: Record<string, boolean>;
  extends?: OxlintConfig[];
  globals?: Record<string, OxlintGlobal>;
  ignorePatterns?: string[];
  jsPlugins?: Array<string | OxlintJsPluginAlias> | null;
  options?: OxlintOptions;
  overrides?: OxlintOverride[];
  plugins?: OxlintPlugin[];
  rules?: OxlintRules;
  settings?: Record<string, unknown>;
};
