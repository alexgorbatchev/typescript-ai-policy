type PublishedRuleGuidanceOutputOptions = {
  json?: boolean;
};
declare function readPublishedRuleGuidanceOutput(options?: PublishedRuleGuidanceOutputOptions): string;
type ApplySemanticFixesProgressEvent = {
  kind: "running-oxlint";
  targetDirectoryPath: string;
} | {
  diagnosticCount: number;
  kind: "collected-diagnostics";
} | {
  kind: "planning-start";
  operationCount: number;
} | {
  description: string;
  kind: "planning-operation";
  operationCount: number;
  operationId: string;
  operationIndex: number;
} | {
  dryRun: boolean;
  fileCount: number;
  kind: "applying-file-changes";
  moveCount: number;
  textEditCount: number;
} | {
  appliedFileCount: number;
  changedFileCount: number;
  kind: "complete";
  plannedFixCount: number;
  skippedDiagnosticCount: number;
};
type ApplySemanticFixesOptions = {
  dryRun?: boolean;
  onProgress?: (event: ApplySemanticFixesProgressEvent) => void;
  oxlintConfigPath: string;
  oxlintExecutablePath: string;
  targetDirectoryPath: string;
  tscExecutablePath: string;
};
type SkippedDiagnostic = {
  filePath: string;
  reason: string;
  ruleCode: string;
};
type ApplySemanticFixesResult = {
  appliedFileCount: number;
  backendName: string;
  changedFilePaths: readonly string[];
  plannedFixCount: number;
  skippedDiagnostics: readonly SkippedDiagnostic[];
};
type EnvironmentVariables = Record<string, string | undefined>;
type CheckRunner = (command: readonly string[]) => Promise<void>;
type RunCheckDependencies = {
  env: EnvironmentVariables;
  runCommand: CheckRunner;
};
type TypescriptAiPolicyCliDependencies = {
  applySemanticFixes: (options: ApplySemanticFixesOptions) => Promise<ApplySemanticFixesResult>;
  readPublishedRuleGuidanceOutput: typeof readPublishedRuleGuidanceOutput;
  readSemanticFixRuntimePaths: () => {
    oxlintConfigPath: string;
    oxlintExecutablePath: string;
    tscExecutablePath: string;
  };
  runCheck: () => Promise<void>;
  writeStderr: (text: string) => void;
  writeStdout: (text: string) => void;
};
export declare function runCheck(dependencies?: RunCheckDependencies): Promise<void>;
export declare function runTypescriptAiPolicyCli(argv: readonly string[], dependencies?: TypescriptAiPolicyCliDependencies): Promise<number>;
export {};