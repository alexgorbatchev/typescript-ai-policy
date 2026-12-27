import { closeSync, openSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import type { LintDiagnostic } from "./types.ts";

type RunLintJsonOptions = {
  lintConfigPath: string;
  bunExecutablePath: string;
  targetDirectoryPath: string;
};

type LintProcessCompletion = {
  exitCode: number | null;
  signal: NodeJS.Signals | null;
};

type LintProcessResult = LintProcessCompletion & {
  stderr: string;
  stdout: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isLintDiagnostic(value: unknown): value is LintDiagnostic {
  if (!isRecord(value)) return false;
  return (
    typeof value.code === "string" &&
    typeof value.filename === "string" &&
    Array.isArray(value.labels) &&
    typeof value.message === "string" &&
    typeof value.severity === "string"
  );
}

function readNormalizedRuleCode(ruleCode: string): string {
  const normalizedRuleCodeMatch = /^(@[^()]+)\(([^()]+)\)$/.exec(ruleCode);
  if (!normalizedRuleCodeMatch) return ruleCode;
  const [, pluginName, localRuleName] = normalizedRuleCodeMatch;
  return `${pluginName}/${localRuleName}`;
}

function readDiagnostics(report: unknown): readonly LintDiagnostic[] {
  if (!isRecord(report) || !Array.isArray(report.diagnostics)) {
    return [];
  }
  const diagnostics = report.diagnostics.filter(isLintDiagnostic);
  return diagnostics.map((diagnostic) => ({
    ...diagnostic,
    code: readNormalizedRuleCode(diagnostic.code),
  }));
}

async function runLintProcess(options: RunLintJsonOptions): Promise<LintProcessResult> {
  const tempDirectoryPath = await mkdtemp(join(tmpdir(), "semantic-fixes-lint-"));
  const stdoutPath = join(tempDirectoryPath, "lint-report.json");
  // `bun lint` reads a config passed by path only under a config file name. The published package cannot hold a file of
  // that name, because `bun lint` would then apply it to the package directory inside a consumer's node_modules.
  const configPath = join(tempDirectoryPath, "oxlint.config.ts");
  await writeFile(configPath, `export { default } from ${JSON.stringify(options.lintConfigPath)};\n`, "utf8");
  const stdoutFileDescriptor = openSync(stdoutPath, "w");

  try {
    const childProcess = spawn(
      options.bunExecutablePath,
      [
        "lint",
        "--no-script",
        "--no-error-on-unmatched-pattern",
        "--config",
        configPath,
        "--disable-nested-config",
        "--format",
        "json",
        ".",
      ],
      {
        cwd: options.targetDirectoryPath,
        stdio: ["ignore", stdoutFileDescriptor, "pipe"],
      },
    );
    closeSync(stdoutFileDescriptor);

    const stderrChunks: string[] = [];
    childProcess.stderr?.on("data", (chunk: Buffer) => stderrChunks.push(chunk.toString("utf8")));

    const processCompletion = await new Promise<LintProcessCompletion>((resolve) => {
      childProcess.once("close", (exitCode, signal) => resolve({ exitCode, signal }));
    });

    return {
      exitCode: processCompletion.exitCode,
      signal: processCompletion.signal,
      stderr: stderrChunks.join("").trim(),
      stdout: await readFile(stdoutPath, "utf8"),
    };
  } finally {
    await rm(tempDirectoryPath, { force: true, recursive: true });
  }
}

function readReport(runResult: LintProcessResult): unknown {
  try {
    return JSON.parse(runResult.stdout);
  } catch {
    // A linter that fails without a report has checked nothing, so it must not read as a clean project.
    if (runResult.exitCode === 0) return null;
    throw new Error(
      `bun lint failed without a JSON report (exit code ${String(runResult.exitCode)}, signal ${String(runResult.signal)}): ${runResult.stderr || runResult.stdout.trim()}`,
    );
  }
}

export async function runLintJson(options: RunLintJsonOptions): Promise<readonly LintDiagnostic[]> {
  return readDiagnostics(readReport(await runLintProcess(options)));
}
