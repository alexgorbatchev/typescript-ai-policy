export type OxfmtOverride = {
  excludeFiles?: string[];
  files: string[];
  options?: OxfmtConfig;
};

export type OxfmtConfig = {
  arrowParens?: "always" | "avoid";
  bracketSameLine?: boolean;
  bracketSpacing?: boolean;
  endOfLine?: "lf" | "crlf" | "cr";
  ignorePatterns?: string[];
  jsxSingleQuote?: boolean;
  overrides?: OxfmtOverride[];
  printWidth?: number;
  quoteProps?: "as-needed" | "consistent" | "preserve";
  semi?: boolean;
  singleQuote?: boolean;
  sortPackageJson?: boolean | Record<string, unknown>;
  tabWidth?: number;
  trailingComma?: "all" | "es5" | "none";
  useTabs?: boolean;
  /** Every other format option, such as `sortImports` or `proseWrap`. */
  [option: string]: unknown;
};
