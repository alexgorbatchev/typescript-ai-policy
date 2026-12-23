#!/usr/bin/env bun
import { t as plugin } from "../plugin.js";
import { t as printPackageUsageNoticeOnce } from "../packageUsageNotice.js";
import { createRequire } from "node:module";
import { existsSync, statSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { Command, CommanderError, InvalidArgumentError } from "commander";
import { fileURLToPath } from "node:url";
// src/oxlint/readPublishedRuleGuidanceOutput.ts
const MARKDOWN_BULLET_LINE_LENGTH = 80;
const MARKDOWN_BULLET_PREFIX = "- ";
const MARKDOWN_CONTINUATION_PREFIX = "  ";
function isRecord(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isRuleModuleLike(value) {
	return isRecord(value);
}
function readRuleGuidanceTemplate(ruleId, ruleModule) {
	if (!isRuleModuleLike(ruleModule)) throw new Error(`Rule @alexgorbatchev/${ruleId} is missing plugin metadata.`);
	const docs = ruleModule.meta?.docs;
	if (!isRecord(docs)) throw new Error(`Rule @alexgorbatchev/${ruleId} is missing meta.docs guidance metadata.`);
	const guidance = Reflect.get(docs, "guidance");
	if (typeof guidance !== "string" || guidance.trim().length === 0) throw new Error(`Rule @alexgorbatchev/${ruleId} is missing meta.docs.guidance.`);
	return guidance;
}
function readNormalizedGuidanceWords(guidance) {
	return guidance.trim().split(/\s+/u);
}
function formatWrappedMarkdownLine(prefix, words) {
	return `${prefix}${words.join(" ")}`;
}
function readWrappedMarkdownBulletLines(prefix, guidance) {
	const guidanceWords = readNormalizedGuidanceWords(guidance);
	const wrappedLines = [];
	let currentLineWords = [];
	for (const guidanceWord of guidanceWords) {
		const nextLineWords = [...currentLineWords, guidanceWord];
		if (formatWrappedMarkdownLine(wrappedLines.length === 0 ? prefix : MARKDOWN_CONTINUATION_PREFIX, nextLineWords).length <= MARKDOWN_BULLET_LINE_LENGTH) {
			currentLineWords = nextLineWords;
			continue;
		}
		if (currentLineWords.length === 0) {
			currentLineWords = [guidanceWord];
			continue;
		}
		const completedLine = formatWrappedMarkdownLine(wrappedLines.length === 0 ? prefix : MARKDOWN_CONTINUATION_PREFIX, currentLineWords);
		wrappedLines.push(completedLine);
		currentLineWords = [guidanceWord];
	}
	const finalLine = formatWrappedMarkdownLine(wrappedLines.length === 0 ? prefix : MARKDOWN_CONTINUATION_PREFIX, currentLineWords);
	wrappedLines.push(finalLine);
	return wrappedLines;
}
function formatPublishedRuleGuidanceMarkdownBullet(publishedRuleGuidanceEntry) {
	return readWrappedMarkdownBulletLines(`${MARKDOWN_BULLET_PREFIX}**${publishedRuleGuidanceEntry.ruleName}**: `, publishedRuleGuidanceEntry.guidance).join("\n");
}
function readPublishedRuleGuidanceEntry(ruleId, ruleModule) {
	return {
		guidance: readRuleGuidanceTemplate(ruleId, ruleModule),
		ruleName: `@alexgorbatchev/${ruleId}`
	};
}
function readPublishedRuleGuidanceOutput(options = {}) {
	const publishedRuleGuidanceEntries = Object.entries(plugin.rules).map(([ruleId, ruleModule]) => readPublishedRuleGuidanceEntry(ruleId, ruleModule));
	if (options.json) return `${JSON.stringify(publishedRuleGuidanceEntries)}\n`;
	return `${publishedRuleGuidanceEntries.map(formatPublishedRuleGuidanceMarkdownBullet).join("\n")}\n`;
}
// src/semantic-fixes/readSemanticFixRuntimePaths.ts
const require = createRequire(import.meta.url);
function readInstalledPackageRootPath(packageName, resolutionFailureMessage) {
	try {
		const packageJsonPath = require.resolve(`${packageName}/package.json`);
		return dirname(packageJsonPath);
	} catch {
		throw new Error(resolutionFailureMessage);
	}
}
function readSemanticFixRuntimePaths() {
	const oxlintPackageRootPath = readInstalledPackageRootPath("oxlint", "Missing peer dependency \"oxlint\". Install oxlint in the consuming project so the semantic-fix CLI can run repository policy checks.");
	let tscPackageRootPath;
	try {
		tscPackageRootPath = readInstalledPackageRootPath("@typescript/native", "");
	} catch {
		tscPackageRootPath = readInstalledPackageRootPath("typescript", "Missing peer dependency \"typescript\" or \"@typescript/native\". Install typescript 7+ (or use the @typescript/native alias) in the consuming project to use the semantic-fix CLI.");
	}
	return {
		oxlintConfigPath: fileURLToPath(new URL(import.meta.url.endsWith("/readSemanticFixRuntimePaths.ts") ? "../oxlint/oxlint.config.ts" : "../semantic-fix-config.js", import.meta.url)),
		oxlintExecutablePath: resolve(oxlintPackageRootPath, "bin/oxlint"),
		tscExecutablePath: resolve(tscPackageRootPath, "bin/tsc")
	};
}
// src/cli/cli.ts
const DEFAULT_RUN_CHECK_DEPENDENCIES = {
	env: process.env,
	async runCommand(command) {
		const exitCode = await Bun.spawn({
			cmd: [...command],
			stdin: "inherit",
			stderr: "inherit",
			stdout: "inherit"
		}).exited;
		if (exitCode !== 0) throw new Error(`Command failed with exit code ${String(exitCode)}: ${command.join(" ")}`);
	}
};
const defaultDependencies = {
	async applySemanticFixes(options) {
		const { applySemanticFixes } = await import("../applySemanticFixes.js");
		return applySemanticFixes(options);
	},
	readPublishedRuleGuidanceOutput,
	readSemanticFixRuntimePaths,
	runCheck,
	writeStderr(text) {
		process.stderr.write(text);
	},
	writeStdout(text) {
		process.stdout.write(text);
	}
};
function readOxfmtCheckCommand() {
	return [
		"bun",
		"--bun",
		"oxfmt",
		"--check",
		"."
	];
}
function readOxlintCheckCommand(env) {
	if (env.AGENT === "1") return [
		"bun",
		"--bun",
		"oxlint",
		"--format",
		"agent",
		"."
	];
	return [
		"bun",
		"--bun",
		"oxlint",
		"."
	];
}
function writeStdoutLine(dependencies, text) {
	dependencies.writeStdout(`${text}\n`);
}
function readDisplayPath(targetDirectoryPath, filePath) {
	const absoluteFilePath = isAbsolute(filePath) ? filePath : resolve(targetDirectoryPath, filePath);
	const relativeFilePath = relative(targetDirectoryPath, absoluteFilePath);
	return relativeFilePath.length > 0 ? relativeFilePath : ".";
}
function formatSkippedDiagnostic(targetDirectoryPath, skippedDiagnostic) {
	return `- [${skippedDiagnostic.ruleCode}] ${readDisplayPath(targetDirectoryPath, skippedDiagnostic.filePath)}: ${skippedDiagnostic.reason}`;
}
function formatProgressEvent(event) {
	switch (event.kind) {
		case "running-oxlint": return "running oxlint...";
		case "collected-diagnostics": return `semantic-fix diagnostics: ${String(event.diagnosticCount)}`;
		case "planning-start": return `planning semantic fixes: ${String(event.operationCount)} candidate operation(s)`;
		case "planning-operation": return `planning semantic fix ${String(event.operationIndex)}/${String(event.operationCount)}: ${event.description}`;
		case "applying-file-changes": return `${event.dryRun ? "dry run" : "applying changes"}: ${String(event.textEditCount)} text edit(s) and ${String(event.moveCount)} file move(s) across ${String(event.fileCount)} file(s)`;
		case "complete": return `semantic fix complete: ${String(event.plannedFixCount)} plan(s), ${String(event.changedFileCount)} changed file(s), ${String(event.skippedDiagnosticCount)} skipped diagnostic(s)`;
	}
}
function readTargetDirectoryPath(targetDirectoryArgument) {
	const targetDirectoryPath = resolve(targetDirectoryArgument);
	if (!existsSync(targetDirectoryPath)) throw new InvalidArgumentError(`Target directory does not exist: ${targetDirectoryPath}`);
	if (!statSync(targetDirectoryPath).isDirectory()) throw new InvalidArgumentError(`Target path is not a directory: ${targetDirectoryPath}`);
	return targetDirectoryPath;
}
function readErrorMessage(error) {
	return error instanceof Error ? error.message : String(error);
}
function createTypescriptAiPolicyCli(dependencies) {
	const program = new Command().name("typescript-ai-policy").showHelpAfterError();
	program.configureOutput({
		outputError(text, write) {
			write(text);
		},
		writeErr(text) {
			dependencies.writeStderr(text);
		},
		writeOut(text) {
			dependencies.writeStdout(text);
		}
	});
	program.exitOverride();
	const checkCommand = new Command("check").description("Run formatter and linter checks").action(async () => {
		await dependencies.runCheck();
	});
	const fixSemanticCommand = new Command("fix-semantic").description("Apply safe semantic fixes for supported policy diagnostics").argument("<target-directory>", "Target directory to lint and fix", readTargetDirectoryPath).option("--dry-run", "Print planned fix scope without mutating files").action(async (targetDirectoryPath, options) => {
		const arguments_ = {
			dryRun: options.dryRun ?? false,
			targetDirectoryPath
		};
		const runtimePaths = dependencies.readSemanticFixRuntimePaths();
		const result = await dependencies.applySemanticFixes({
			dryRun: arguments_.dryRun,
			onProgress(event) {
				writeStdoutLine(dependencies, formatProgressEvent(event));
			},
			oxlintConfigPath: runtimePaths.oxlintConfigPath,
			oxlintExecutablePath: runtimePaths.oxlintExecutablePath,
			targetDirectoryPath: arguments_.targetDirectoryPath,
			tscExecutablePath: runtimePaths.tscExecutablePath
		});
		writeStdoutLine(dependencies, `backend: ${result.backendName}`);
		writeStdoutLine(dependencies, `planned fixes: ${String(result.plannedFixCount)}`);
		writeStdoutLine(dependencies, `applied files: ${String(result.appliedFileCount)}`);
		if (result.changedFilePaths.length > 0) {
			writeStdoutLine(dependencies, "changed files:");
			for (const changedFilePath of result.changedFilePaths) writeStdoutLine(dependencies, `- ${readDisplayPath(arguments_.targetDirectoryPath, changedFilePath)}`);
		}
		if (result.skippedDiagnostics.length > 0) {
			writeStdoutLine(dependencies, "skipped diagnostics:");
			for (const skippedDiagnostic of result.skippedDiagnostics) writeStdoutLine(dependencies, formatSkippedDiagnostic(arguments_.targetDirectoryPath, skippedDiagnostic));
		}
	});
	const guidanceCommand = new Command("guidance").description("Print authoritative rule guidance for AI agents").option("--json", "Print guidance as JSON").action(async (options) => {
		dependencies.writeStdout(dependencies.readPublishedRuleGuidanceOutput({ json: options.json ?? false }));
	});
	checkCommand.copyInheritedSettings(program);
	fixSemanticCommand.copyInheritedSettings(program);
	guidanceCommand.copyInheritedSettings(program);
	program.addCommand(checkCommand);
	program.addCommand(fixSemanticCommand);
	return program.addCommand(guidanceCommand);
}
async function runCheck(dependencies = DEFAULT_RUN_CHECK_DEPENDENCIES) {
	await dependencies.runCommand(readOxfmtCheckCommand());
	await dependencies.runCommand(readOxlintCheckCommand(dependencies.env));
}
async function runTypescriptAiPolicyCli(argv, dependencies = defaultDependencies) {
	printPackageUsageNoticeOnce(dependencies.writeStderr);
	const cli = createTypescriptAiPolicyCli(dependencies);
	if (argv.length <= 2) {
		cli.outputHelp({ error: true });
		return 1;
	}
	try {
		await cli.parseAsync([...argv]);
		return 0;
	} catch (error) {
		if (error instanceof CommanderError) return error.exitCode;
		dependencies.writeStderr(`${readErrorMessage(error)}\n`);
		return 1;
	}
}
if (import.meta.main) process.exitCode = await runTypescriptAiPolicyCli(process.argv);
export { runCheck, runTypescriptAiPolicyCli };
