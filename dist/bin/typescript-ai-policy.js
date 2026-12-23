#!/usr/bin/env bun
import { t as plugin } from "../plugin.js";
import { t as printPackageUsageNoticeOnce } from "../packageUsageNotice.js";
import { createRequire } from "node:module";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { Command, CommanderError, InvalidArgumentError } from "commander";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
//#region src/oxlint/readPublishedRuleGuidanceOutput.ts
const MARKDOWN_BULLET_LINE_LENGTH = 80;
const MARKDOWN_BULLET_PREFIX = "- ";
const MARKDOWN_CONTINUATION_PREFIX = "  ";
function isRecord$3(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isRuleModuleLike(value) {
	return isRecord$3(value);
}
function readRuleGuidanceTemplate(ruleId, ruleModule) {
	if (!isRuleModuleLike(ruleModule)) throw new Error(`Rule @alexgorbatchev/${ruleId} is missing plugin metadata.`);
	const docs = ruleModule.meta?.docs;
	if (!isRecord$3(docs)) throw new Error(`Rule @alexgorbatchev/${ruleId} is missing meta.docs guidance metadata.`);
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
//#endregion
//#region src/semantic-fixes/readTypeScriptModule.ts
const require$1 = createRequire(import.meta.url);
let cachedTypeScriptModule = null;
function readTypeScriptModule() {
	if (cachedTypeScriptModule) return cachedTypeScriptModule;
	try {
		const typescriptModule = require$1("typescript");
		cachedTypeScriptModule = typescriptModule;
		return typescriptModule;
	} catch {
		throw new Error("Missing optional peer dependency \"typescript\". Install typescript in the consuming project to use the semantic-fix CLI.");
	}
}
//#endregion
//#region src/semantic-fixes/applyTextEdits.ts
function readFileEditEntries(textEdits) {
	const textEditsByFilePath = /* @__PURE__ */ new Map();
	for (const textEdit of textEdits) {
		const existingTextEdits = textEditsByFilePath.get(textEdit.filePath);
		if (existingTextEdits) {
			existingTextEdits.push(textEdit);
			continue;
		}
		textEditsByFilePath.set(textEdit.filePath, [textEdit]);
	}
	return [...textEditsByFilePath.entries()].map(([filePath, groupedTextEdits]) => ({
		filePath,
		textEdits: groupedTextEdits
	}));
}
function compareOffsetTextEditsAscending(left, right) {
	if (left.startOffset !== right.startOffset) return left.startOffset - right.startOffset;
	if (left.endOffset !== right.endOffset) return left.endOffset - right.endOffset;
	return left.newText.localeCompare(right.newText);
}
function compareOffsetTextEditsDescending(left, right) {
	return compareOffsetTextEditsAscending(right, left);
}
function readOffset(positionContent, line, character) {
	const ts = readTypeScriptModule();
	const sourceFile = ts.createSourceFile("file.ts", positionContent, ts.ScriptTarget.Latest, true);
	return ts.getPositionOfLineAndCharacter(sourceFile, line, character);
}
function readOffsetTextEdit(content, textEdit) {
	return {
		endOffset: readOffset(content, textEdit.end.line, textEdit.end.character),
		newText: textEdit.newText,
		startOffset: readOffset(content, textEdit.start.line, textEdit.start.character)
	};
}
function haveSameRange(left, right) {
	return left.startOffset === right.startOffset && left.endOffset === right.endOffset;
}
function isInsertion(edit) {
	return edit.startOffset === edit.endOffset;
}
function haveSameInsertionPoint(left, right) {
	return isInsertion(left) && isInsertion(right) && left.startOffset === right.startOffset;
}
function rangesOverlap(left, right) {
	return left.startOffset < right.endOffset && right.startOffset < left.endOffset;
}
function containsRange(container, candidate) {
	return container.startOffset <= candidate.startOffset && container.endOffset >= candidate.endOffset;
}
function readNormalizedOffsetTextEdits(filePath, offsetTextEdits) {
	const normalizedOffsetTextEdits = [];
	for (const offsetTextEdit of [...offsetTextEdits].sort(compareOffsetTextEditsAscending)) {
		const previousOffsetTextEdit = normalizedOffsetTextEdits.at(-1);
		if (!previousOffsetTextEdit) {
			normalizedOffsetTextEdits.push(offsetTextEdit);
			continue;
		}
		const sharesRange = haveSameRange(previousOffsetTextEdit, offsetTextEdit);
		const sharesInsertionPoint = haveSameInsertionPoint(previousOffsetTextEdit, offsetTextEdit);
		const overlapsPreviousRange = rangesOverlap(previousOffsetTextEdit, offsetTextEdit);
		const hasSameReplacement = previousOffsetTextEdit.newText === offsetTextEdit.newText;
		if (!sharesRange && !sharesInsertionPoint && !overlapsPreviousRange) {
			normalizedOffsetTextEdits.push(offsetTextEdit);
			continue;
		}
		if (hasSameReplacement && (sharesRange || sharesInsertionPoint)) continue;
		if (hasSameReplacement && containsRange(offsetTextEdit, previousOffsetTextEdit)) continue;
		if (hasSameReplacement && containsRange(previousOffsetTextEdit, offsetTextEdit)) {
			normalizedOffsetTextEdits[normalizedOffsetTextEdits.length - 1] = offsetTextEdit;
			continue;
		}
		throw new Error(`Overlapping semantic fix edits detected in ${filePath}`);
	}
	return normalizedOffsetTextEdits;
}
function readUpdatedContent(filePath, content, textEdits) {
	const offsetTextEdits = [...readNormalizedOffsetTextEdits(filePath, textEdits.map((textEdit) => readOffsetTextEdit(content, textEdit)))].sort(compareOffsetTextEditsDescending);
	let updatedContent = content;
	for (const offsetTextEdit of offsetTextEdits) updatedContent = updatedContent.slice(0, offsetTextEdit.startOffset) + offsetTextEdit.newText + updatedContent.slice(offsetTextEdit.endOffset);
	return updatedContent;
}
function applyFileTextEdits(filePath, textEdits) {
	const content = readFileSync(filePath, "utf8");
	const updatedContent = readUpdatedContent(filePath, content, textEdits);
	if (updatedContent !== content) writeFileSync(filePath, updatedContent, "utf8");
}
function applyTextEdits(textEdits) {
	const changedFilePaths = [];
	for (const fileEditEntry of readFileEditEntries(textEdits)) {
		applyFileTextEdits(fileEditEntry.filePath, fileEditEntry.textEdits);
		changedFilePaths.push(fileEditEntry.filePath);
	}
	return changedFilePaths.sort((left, right) => left.localeCompare(right));
}
//#endregion
//#region src/semantic-fixes/applyFileChanges.ts
function readTextEditsByFilePath(textEdits) {
	const textEditsByFilePath = /* @__PURE__ */ new Map();
	for (const textEdit of textEdits) {
		const existingTextEdits = textEditsByFilePath.get(textEdit.filePath);
		if (existingTextEdits) {
			existingTextEdits.push(textEdit);
			continue;
		}
		textEditsByFilePath.set(textEdit.filePath, [textEdit]);
	}
	return new Map(textEditsByFilePath);
}
function assertMoveFileOperationsAreSafe(fileMoves) {
	const sourceFilePathSet = /* @__PURE__ */ new Set();
	const destinationFilePathSet = /* @__PURE__ */ new Set();
	for (const fileMove of fileMoves) {
		if (fileMove.sourceFilePath === fileMove.destinationFilePath) throw new Error(`Refusing to move a file onto itself: ${fileMove.sourceFilePath}`);
		if (sourceFilePathSet.has(fileMove.sourceFilePath)) throw new Error(`Duplicate semantic fix move source detected: ${fileMove.sourceFilePath}`);
		if (destinationFilePathSet.has(fileMove.destinationFilePath)) throw new Error(`Duplicate semantic fix move destination detected: ${fileMove.destinationFilePath}`);
		sourceFilePathSet.add(fileMove.sourceFilePath);
		destinationFilePathSet.add(fileMove.destinationFilePath);
	}
}
function applyMovedFile(fileMove, textEdits) {
	if (!existsSync(fileMove.sourceFilePath)) throw new Error(`Cannot move a missing file: ${fileMove.sourceFilePath}`);
	if (existsSync(fileMove.destinationFilePath)) throw new Error(`Refusing to overwrite an existing file: ${fileMove.destinationFilePath}`);
	const content = readFileSync(fileMove.sourceFilePath, "utf8");
	const updatedContent = readUpdatedContent(fileMove.sourceFilePath, content, textEdits);
	mkdirSync(dirname(fileMove.destinationFilePath), { recursive: true });
	writeFileSync(fileMove.destinationFilePath, updatedContent, "utf8");
	rmSync(fileMove.sourceFilePath);
}
function applyFileChanges(textEdits, fileMoves) {
	assertMoveFileOperationsAreSafe(fileMoves);
	const changedFilePathSet = /* @__PURE__ */ new Set();
	const textEditsByFilePath = readTextEditsByFilePath(textEdits);
	for (const fileMove of [...fileMoves].sort((left, right) => left.sourceFilePath.localeCompare(right.sourceFilePath))) {
		applyMovedFile(fileMove, textEditsByFilePath.get(fileMove.sourceFilePath) ?? []);
		textEditsByFilePath.delete(fileMove.sourceFilePath);
		changedFilePathSet.add(fileMove.destinationFilePath);
	}
	const remainingTextEdits = [...textEditsByFilePath.values()].flat();
	for (const changedFilePath of applyTextEdits(remainingTextEdits)) changedFilePathSet.add(changedFilePath);
	return [...changedFilePathSet].sort((left, right) => left.localeCompare(right));
}
//#endregion
//#region src/semantic-fixes/readMovedFileTextEdits.ts
const ts$3 = readTypeScriptModule();
function isRelativeModuleSpecifier(moduleSpecifier) {
	return moduleSpecifier === "." || moduleSpecifier === ".." || moduleSpecifier.startsWith("./") || moduleSpecifier.startsWith("../");
}
function normalizePathSlashes(filePath) {
	return filePath.replaceAll("\\", "/");
}
function readRelativeModuleSpecifier(fromDirectoryPath, targetPath) {
	const relativePath = normalizePathSlashes(relative(fromDirectoryPath, targetPath));
	return relativePath.startsWith(".") ? relativePath : `./${relativePath}`;
}
function readImportTypeArgumentLiteral(node) {
	if (!ts$3.isLiteralTypeNode(node.argument)) return null;
	return ts$3.isStringLiteralLike(node.argument.literal) ? node.argument.literal : null;
}
function readModuleSpecifierEntry(node) {
	if (ts$3.isImportDeclaration(node) || ts$3.isExportDeclaration(node)) return node.moduleSpecifier && ts$3.isStringLiteralLike(node.moduleSpecifier) ? {
		moduleSpecifier: node.moduleSpecifier.text,
		node: node.moduleSpecifier
	} : null;
	if (ts$3.isImportEqualsDeclaration(node) && ts$3.isExternalModuleReference(node.moduleReference)) {
		const expression = node.moduleReference.expression;
		return expression && ts$3.isStringLiteralLike(expression) ? {
			moduleSpecifier: expression.text,
			node: expression
		} : null;
	}
	if (ts$3.isImportTypeNode(node)) {
		const argumentLiteral = readImportTypeArgumentLiteral(node);
		return argumentLiteral ? {
			moduleSpecifier: argumentLiteral.text,
			node: argumentLiteral
		} : null;
	}
	if (ts$3.isCallExpression(node)) {
		const firstArgument = node.arguments[0];
		if (!firstArgument || !ts$3.isStringLiteralLike(firstArgument)) return null;
		if (node.expression.kind === ts$3.SyntaxKind.ImportKeyword) return {
			moduleSpecifier: firstArgument.text,
			node: firstArgument
		};
		if (ts$3.isIdentifier(node.expression) && node.expression.text === "require") return {
			moduleSpecifier: firstArgument.text,
			node: firstArgument
		};
	}
	return null;
}
function readModuleSpecifierEntries(sourceFile) {
	const moduleSpecifierEntries = [];
	function visitNode(node) {
		const moduleSpecifierEntry = readModuleSpecifierEntry(node);
		if (moduleSpecifierEntry) moduleSpecifierEntries.push(moduleSpecifierEntry);
		ts$3.forEachChild(node, visitNode);
	}
	visitNode(sourceFile);
	return moduleSpecifierEntries;
}
function readMovedFileTextEdits(sourceFilePath, destinationFilePath) {
	const content = readFileSync(sourceFilePath, "utf8");
	const sourceFile = ts$3.createSourceFile(sourceFilePath, content, ts$3.ScriptTarget.Latest, true);
	const sourceDirectoryPath = dirname(sourceFilePath);
	const destinationDirectoryPath = dirname(destinationFilePath);
	const textEdits = [];
	for (const moduleSpecifierEntry of readModuleSpecifierEntries(sourceFile)) {
		if (!isRelativeModuleSpecifier(moduleSpecifierEntry.moduleSpecifier)) continue;
		const updatedModuleSpecifier = readRelativeModuleSpecifier(destinationDirectoryPath, resolve(sourceDirectoryPath, moduleSpecifierEntry.moduleSpecifier));
		if (updatedModuleSpecifier === moduleSpecifierEntry.moduleSpecifier) continue;
		const start = ts$3.getLineAndCharacterOfPosition(sourceFile, moduleSpecifierEntry.node.getStart(sourceFile) + 1);
		const end = ts$3.getLineAndCharacterOfPosition(sourceFile, moduleSpecifierEntry.node.getEnd() - 1);
		textEdits.push({
			end: {
				character: end.character,
				line: end.line
			},
			filePath: sourceFilePath,
			newText: updatedModuleSpecifier,
			start: {
				character: start.character,
				line: start.line
			}
		});
	}
	return textEdits.sort((left, right) => {
		if (left.start.line !== right.start.line) return left.start.line - right.start.line;
		return left.start.character - right.start.character;
	});
}
//#endregion
//#region src/semantic-fixes/backends/tsc-lsp/TscLspClient.ts
function isRecord$2(value) {
	return typeof value === "object" && value !== null;
}
function isJsonRpcError(value) {
	if (!isRecord$2(value)) return false;
	return typeof value.code === "number" && typeof value.message === "string";
}
function isJsonRpcRequestMessage(value) {
	if (!isRecord$2(value)) return false;
	return value.jsonrpc === "2.0" && typeof value.method === "string";
}
function isJsonRpcResponse(value) {
	if (!isRecord$2(value)) return false;
	if (value.jsonrpc !== "2.0") return false;
	if (!(typeof value.id === "number" || typeof value.id === "string" || value.id === null)) return false;
	if (Reflect.has(value, "error")) return isJsonRpcError(value.error);
	return Reflect.has(value, "result");
}
function readLspPosition(position) {
	return {
		character: position.character,
		line: position.line
	};
}
var TscLspClient = class {
	options;
	pendingRequests = /* @__PURE__ */ new Map();
	process;
	stderrChunks = [];
	stdoutBuffer = Buffer.alloc(0);
	requestId = 0;
	constructor(options) {
		this.options = options;
		this.process = spawn(this.options.tscExecutablePath, ["--lsp", "--stdio"], {
			cwd: this.options.workspacePath,
			stdio: [
				"pipe",
				"pipe",
				"pipe"
			]
		});
		const stdoutStream = this.process.stdout;
		if (!stdoutStream) throw new Error("tsc LSP stdout is unavailable");
		const stderrStream = this.process.stderr;
		if (!stderrStream) throw new Error("tsc LSP stderr is unavailable");
		stdoutStream.on("data", (chunk) => {
			this.stdoutBuffer = Buffer.concat([this.stdoutBuffer, chunk]);
			this.consumeOutputBuffer();
		});
		stderrStream.on("data", (chunk) => {
			this.stderrChunks.push(chunk.toString("utf8"));
		});
		this.process.on("error", (error) => {
			this.rejectPendingRequests(error);
		});
		this.process.on("close", (code, signal) => {
			const stderrOutput = this.readStderrOutput();
			const failureReason = `tsc LSP exited before the request completed (code=${String(code)}, signal=${String(signal)})${stderrOutput}`;
			this.rejectPendingRequests(new Error(failureReason));
		});
	}
	async initialize() {
		const rootUri = pathToFileURL(this.options.workspacePath).toString();
		const initializeParams = {
			capabilities: {
				textDocument: { rename: { prepareSupport: true } },
				workspace: { workspaceEdit: { documentChanges: false } }
			},
			processId: process.pid,
			rootUri,
			workspaceFolders: [{
				name: "workspace",
				uri: rootUri
			}]
		};
		await this.sendRequest("initialize", initializeParams);
		this.sendNotification("initialized", {});
	}
	prepareRename(filePath, position) {
		const params = {
			position: readLspPosition(position),
			textDocument: { uri: pathToFileURL(filePath).toString() }
		};
		return this.sendRequest("textDocument/prepareRename", params);
	}
	rename(filePath, position, newName) {
		const params = {
			newName,
			position: readLspPosition(position),
			textDocument: { uri: pathToFileURL(filePath).toString() }
		};
		return this.sendRequest("textDocument/rename", params);
	}
	async dispose() {
		try {
			await this.sendRequest("shutdown");
		} catch {}
		this.sendNotification("exit");
		const stdinStream = this.process.stdin;
		if (stdinStream && !stdinStream.destroyed) stdinStream.end();
		await this.waitForClose(1e3);
	}
	consumeOutputBuffer() {
		while (true) {
			const headerEnd = this.stdoutBuffer.indexOf("\r\n\r\n");
			if (headerEnd === -1) return;
			const headerText = this.stdoutBuffer.subarray(0, headerEnd).toString("utf8");
			const contentLength = this.readContentLength(headerText);
			const messageStart = headerEnd + 4;
			const messageEnd = messageStart + contentLength;
			if (this.stdoutBuffer.length < messageEnd) return;
			const messageText = this.stdoutBuffer.subarray(messageStart, messageEnd).toString("utf8");
			this.stdoutBuffer = this.stdoutBuffer.subarray(messageEnd);
			const parsedMessage = JSON.parse(messageText);
			this.handleMessage(parsedMessage);
		}
	}
	handleMessage(message) {
		if (isJsonRpcResponse(message)) {
			this.handleResponse(message);
			return;
		}
		if (isJsonRpcRequestMessage(message)) this.handleServerRequest(message);
	}
	handleResponse(message) {
		if (typeof message.id !== "number") return;
		const pendingRequest = this.pendingRequests.get(message.id);
		if (!pendingRequest) return;
		this.pendingRequests.delete(message.id);
		if ("error" in message) {
			pendingRequest.reject(/* @__PURE__ */ new Error(`${message.error.message} (code=${String(message.error.code)})`));
			return;
		}
		pendingRequest.resolve(message.result ?? null);
	}
	handleServerRequest(message) {
		if (message.id === void 0) return;
		this.writeResponse(message.id, this.readServerRequestResult(message.method));
	}
	readContentLength(headerText) {
		const headerLines = headerText.split("\r\n");
		for (const headerLine of headerLines) {
			if (!headerLine.toLowerCase().startsWith("content-length:")) continue;
			const rawValue = headerLine.slice(15).trim();
			const contentLength = Number(rawValue);
			if (!Number.isInteger(contentLength) || contentLength < 0) throw new Error(`Invalid Content-Length header: ${headerLine}`);
			return contentLength;
		}
		throw new Error(`Missing Content-Length header: ${headerText}`);
	}
	readServerRequestResult(method) {
		switch (method) {
			case "client/registerCapability": return null;
			case "workspace/configuration": return [];
			default: return null;
		}
	}
	readStderrOutput() {
		const stderrOutput = this.stderrChunks.join("").trim();
		if (stderrOutput.length === 0) return "";
		return `\n\nStderr:\n${stderrOutput}`;
	}
	rejectPendingRequests(error) {
		for (const [requestId, pendingRequest] of this.pendingRequests) {
			this.pendingRequests.delete(requestId);
			pendingRequest.reject(error);
		}
	}
	sendNotification(method, params) {
		this.writeMessage(method, void 0, params);
	}
	sendRequest(method, params) {
		const requestId = this.requestId;
		this.requestId += 1;
		const responsePromise = new Promise((resolve, reject) => {
			this.pendingRequests.set(requestId, {
				reject,
				resolve
			});
		});
		this.writeMessage(method, requestId, params);
		return responsePromise;
	}
	async waitForClose(timeoutMs) {
		if (this.process.exitCode !== null || this.process.signalCode !== null) return;
		const closePromise = once(this.process, "close").then(() => void 0);
		const killTimer = setTimeout(() => {
			if (this.process.exitCode === null && this.process.signalCode === null) this.process.kill("SIGKILL");
		}, timeoutMs);
		await closePromise;
		clearTimeout(killTimer);
	}
	writeMessage(method, id, params) {
		const message = {
			jsonrpc: "2.0",
			method
		};
		if (id !== void 0) message.id = id;
		if (params !== void 0) message.params = params;
		this.writeSerializedMessage(message);
	}
	writeResponse(id, result) {
		this.writeSerializedMessage({
			id,
			jsonrpc: "2.0",
			result
		});
	}
	writeSerializedMessage(message) {
		const stdinStream = this.process.stdin;
		if (!stdinStream || stdinStream.destroyed) throw new Error(`Cannot write to tsc LSP stdin${this.readStderrOutput()}`);
		const serializedMessage = JSON.stringify(message);
		const contentLength = Buffer.byteLength(serializedMessage, "utf8");
		stdinStream.write(`Content-Length: ${String(contentLength)}\r\n\r\n${serializedMessage}`);
	}
};
//#endregion
//#region src/semantic-fixes/backends/tsc-lsp/createTscLspSemanticFixBackend.ts
function isRecord$1(value) {
	return typeof value === "object" && value !== null;
}
function isLspPosition(value) {
	if (!isRecord$1(value)) return false;
	return typeof value.line === "number" && typeof value.character === "number";
}
function isLspRange(value) {
	if (!isRecord$1(value)) return false;
	return isLspPosition(value.start) && isLspPosition(value.end);
}
function isLspTextEdit(value) {
	if (!isRecord$1(value)) return false;
	return typeof value.newText === "string" && isLspRange(value.range);
}
function isLspWorkspaceEdit(value) {
	if (!isRecord$1(value) || !isRecord$1(value.changes)) return false;
	for (const textEdits of Object.values(value.changes)) {
		if (!Array.isArray(textEdits)) return false;
		for (const textEdit of textEdits) if (!isLspTextEdit(textEdit)) return false;
	}
	return true;
}
function compareTextEdit(left, right) {
	if (left.filePath !== right.filePath) return left.filePath.localeCompare(right.filePath);
	if (left.start.line !== right.start.line) return left.start.line - right.start.line;
	if (left.start.character !== right.start.character) return left.start.character - right.start.character;
	return left.newText.localeCompare(right.newText);
}
function readTextEdit(uri, textEdit) {
	return {
		end: textEdit.range.end,
		filePath: fileURLToPath(uri),
		newText: textEdit.newText,
		start: textEdit.range.start
	};
}
function readTextEdits(workspaceEdit) {
	const textEdits = [];
	for (const [uri, edits] of Object.entries(workspaceEdit.changes)) for (const textEdit of edits) textEdits.push(readTextEdit(uri, textEdit));
	return textEdits.sort(compareTextEdit);
}
function readFailureReason(error) {
	if (error instanceof Error) return error.message;
	return String(error);
}
async function readClient(clientCache, context, options) {
	const cachedClient = clientCache.get(context.targetDirectoryPath);
	if (cachedClient) return cachedClient;
	const client = new TscLspClient({
		tscExecutablePath: options.tscExecutablePath,
		workspacePath: context.targetDirectoryPath
	});
	await client.initialize();
	clientCache.set(context.targetDirectoryPath, client);
	return client;
}
function readRenameSymbolDescription(operation) {
	return `Rename ${operation.symbolName} to ${operation.newName}`;
}
function readMoveFileDescription(operation) {
	return `Move ${operation.filePath} to ${operation.newFilePath}`;
}
function readPlan(operation, textEdits, fileMoves = []) {
	return {
		description: operation.kind === "rename-symbol" ? readRenameSymbolDescription(operation) : readMoveFileDescription(operation),
		fileMoves,
		operationId: operation.id,
		ruleCode: operation.ruleCode,
		textEdits
	};
}
function createTscLspSemanticFixBackend(options) {
	const clientCache = /* @__PURE__ */ new Map();
	return {
		async createPlan(operation, context) {
			switch (operation.kind) {
				case "rename-symbol": {
					const client = await readClient(clientCache, context, options);
					try {
						await client.prepareRename(operation.filePath, operation.position);
					} catch (error) {
						return {
							kind: "skip",
							reason: readFailureReason(error)
						};
					}
					let renameResult;
					try {
						renameResult = await client.rename(operation.filePath, operation.position, operation.newName);
					} catch (error) {
						return {
							kind: "skip",
							reason: readFailureReason(error)
						};
					}
					if (renameResult === null) return {
						kind: "skip",
						reason: `tsc returned no edits for ${operation.symbolName}`
					};
					if (!isLspWorkspaceEdit(renameResult)) throw new Error(`Unexpected tsc rename response: ${JSON.stringify(renameResult)}`);
					return {
						kind: "plan",
						plan: readPlan(operation, readTextEdits(renameResult))
					};
				}
				case "move-file":
					if (existsSync(operation.newFilePath)) return {
						kind: "skip",
						reason: `Cannot move test file because the canonical destination already exists: ${operation.newFilePath}`
					};
					return {
						kind: "plan",
						plan: readPlan(operation, readMovedFileTextEdits(operation.filePath, operation.newFilePath), [{
							destinationFilePath: operation.newFilePath,
							sourceFilePath: operation.filePath
						}])
					};
			}
		},
		async dispose() {
			for (const client of clientCache.values()) await client.dispose();
			clientCache.clear();
		},
		name: "tsc-lsp+native"
	};
}
//#endregion
//#region src/semantic-fixes/providers/helpers.ts
const ts$2 = readTypeScriptModule();
function readAbsoluteDiagnosticFilePath$1(diagnostic, context) {
	if (isAbsolute(diagnostic.filename)) return diagnostic.filename;
	return resolve(context.targetDirectoryPath, diagnostic.filename);
}
function readDiagnosticSourceFile(diagnostic, context) {
	const filePath = readAbsoluteDiagnosticFilePath$1(diagnostic, context);
	const content = readFileSync(filePath, "utf8");
	return ts$2.createSourceFile(filePath, content, ts$2.ScriptTarget.Latest, true);
}
function readOffsetFromLineAndColumn(sourceFile, line, column) {
	if (line < 1 || column < 1) return null;
	try {
		return ts$2.getPositionOfLineAndCharacter(sourceFile, line - 1, column - 1);
	} catch {
		return null;
	}
}
function readNamedDeclarationAtOffset(node, offset, isMatchingDeclaration) {
	if (isMatchingDeclaration(node)) {
		const declarationNameStart = node.name.getStart();
		const declarationNameEnd = node.name.getEnd();
		if (offset >= declarationNameStart && offset <= declarationNameEnd) return node;
	}
	let matchingDeclaration = null;
	ts$2.forEachChild(node, (childNode) => {
		if (matchingDeclaration) return;
		matchingDeclaration = readNamedDeclarationAtOffset(childNode, offset, isMatchingDeclaration);
	});
	return matchingDeclaration;
}
function readNamedDeclarationFromDiagnosticLabel(sourceFile, label, isMatchingDeclaration) {
	const declarationAtReportedOffset = readNamedDeclarationAtOffset(sourceFile, label.span.offset, isMatchingDeclaration);
	if (declarationAtReportedOffset) return declarationAtReportedOffset;
	const offsetFromLineAndColumn = readOffsetFromLineAndColumn(sourceFile, label.span.line, label.span.column);
	if (offsetFromLineAndColumn === null || offsetFromLineAndColumn === label.span.offset) return null;
	return readNamedDeclarationAtOffset(sourceFile, offsetFromLineAndColumn, isMatchingDeclaration);
}
function readRenameSymbolOperation(diagnostic, sourceFile, declarationName, newName) {
	const filePath = sourceFile.fileName;
	const start = ts$2.getLineAndCharacterOfPosition(sourceFile, declarationName.getStart());
	const symbolName = declarationName.text;
	return {
		filePath,
		id: `${diagnostic.code}:${filePath}:${start.line}:${start.character}:${newName}`,
		kind: "rename-symbol",
		newName,
		position: {
			character: start.character,
			line: start.line
		},
		ruleCode: diagnostic.code,
		symbolName
	};
}
//#endregion
//#region src/semantic-fixes/providers/createInterfaceNamingConventionSemanticFixProvider.ts
const ts$1 = readTypeScriptModule();
function readNormalizedInterfaceName(interfaceName) {
	const rawBaseName = /^[Ii]/.test(interfaceName) ? interfaceName.slice(1) : interfaceName;
	if (!/^[A-Za-z][A-Za-z0-9]*$/.test(rawBaseName)) return null;
	const normalizedInterfaceName = `I${rawBaseName.charAt(0).toUpperCase() + rawBaseName.slice(1)}`;
	if (normalizedInterfaceName === interfaceName) return null;
	return normalizedInterfaceName;
}
function readOperation$2(diagnostic, context) {
	const label = diagnostic.labels[0];
	if (!label) return null;
	const sourceFile = readDiagnosticSourceFile(diagnostic, context);
	const interfaceDeclaration = readNamedDeclarationFromDiagnosticLabel(sourceFile, label, ts$1.isInterfaceDeclaration);
	if (!interfaceDeclaration) return null;
	const symbolName = interfaceDeclaration.name.text;
	const newName = readNormalizedInterfaceName(symbolName);
	if (!newName) return null;
	return readRenameSymbolOperation(diagnostic, sourceFile, interfaceDeclaration.name, newName);
}
function createInterfaceNamingConventionSemanticFixProvider() {
	return {
		createOperation(diagnostic, context) {
			return readOperation$2(diagnostic, context);
		},
		ruleCode: "@alexgorbatchev/interface-naming-convention"
	};
}
//#endregion
//#region src/semantic-fixes/providers/createNoIPrefixedTypeAliasesSemanticFixProvider.ts
const ts = readTypeScriptModule();
function readNormalizedTypeAliasName(typeAliasName) {
	if (!/^I[A-Z][A-Za-z0-9]*$/u.test(typeAliasName)) return null;
	return typeAliasName.slice(1);
}
function readOperation$1(diagnostic, context) {
	const label = diagnostic.labels[0];
	if (!label) return null;
	const sourceFile = readDiagnosticSourceFile(diagnostic, context);
	const typeAliasDeclaration = readNamedDeclarationFromDiagnosticLabel(sourceFile, label, ts.isTypeAliasDeclaration);
	if (!typeAliasDeclaration) return null;
	const newName = readNormalizedTypeAliasName(typeAliasDeclaration.name.text);
	if (!newName) return null;
	return readRenameSymbolOperation(diagnostic, sourceFile, typeAliasDeclaration.name, newName);
}
function createNoIPrefixedTypeAliasesSemanticFixProvider() {
	return {
		createOperation(diagnostic, context) {
			return readOperation$1(diagnostic, context);
		},
		ruleCode: "@alexgorbatchev/no-i-prefixed-type-aliases"
	};
}
//#endregion
//#region src/semantic-fixes/providers/createTestFileLocationConventionSemanticFixProvider.ts
const REQUIRED_TEST_FILE_NAME_PATTERN = /\.test\.tsx?$/u;
const TESTS_DIRECTORY_PATH_PATTERN = /(^|\/)__tests__(\/|$)/u;
function isInTestsDirectory(filePath) {
	return TESTS_DIRECTORY_PATH_PATTERN.test(filePath.replaceAll("\\", "/"));
}
function readOperation(diagnostic, context) {
	const filePath = readAbsoluteDiagnosticFilePath$1(diagnostic, context);
	const baseName = basename(filePath);
	if (!REQUIRED_TEST_FILE_NAME_PATTERN.test(baseName) || isInTestsDirectory(filePath)) return null;
	const newFilePath = join(dirname(filePath), "__tests__", baseName);
	return {
		filePath,
		id: `${diagnostic.code}:${filePath}:${newFilePath}`,
		kind: "move-file",
		newFilePath,
		ruleCode: diagnostic.code
	};
}
function createTestFileLocationConventionSemanticFixProvider() {
	return {
		createOperation(diagnostic, context) {
			return readOperation(diagnostic, context);
		},
		ruleCode: "@alexgorbatchev/test-file-location-convention"
	};
}
//#endregion
//#region src/semantic-fixes/runOxlintJson.ts
function isRecord(value) {
	return typeof value === "object" && value !== null;
}
function isOxlintDiagnostic(value) {
	if (!isRecord(value)) return false;
	return typeof value.code === "string" && typeof value.filename === "string" && Array.isArray(value.labels) && typeof value.message === "string" && typeof value.severity === "string";
}
function readNormalizedRuleCode(ruleCode) {
	const normalizedRuleCodeMatch = /^(@[^()]+)\(([^()]+)\)$/.exec(ruleCode);
	if (!normalizedRuleCodeMatch) return ruleCode;
	const [, pluginName, localRuleName] = normalizedRuleCodeMatch;
	return `${pluginName}/${localRuleName}`;
}
function readDiagnostics(report) {
	if (!isRecord(report) || !Array.isArray(report.diagnostics)) return [];
	return report.diagnostics.filter(isOxlintDiagnostic).map((diagnostic) => ({
		...diagnostic,
		code: readNormalizedRuleCode(diagnostic.code)
	}));
}
async function runOxlintProcess(options) {
	const tempDirectoryPath = await mkdtemp(join(tmpdir(), "semantic-fixes-oxlint-"));
	const stdoutPath = join(tempDirectoryPath, "oxlint-report.json");
	const stdoutFileDescriptor = openSync(stdoutPath, "w");
	try {
		const childProcess = spawn(options.oxlintExecutablePath, [
			"--config",
			options.oxlintConfigPath,
			"--disable-nested-config",
			"--format",
			"json",
			"."
		], {
			cwd: options.targetDirectoryPath,
			stdio: [
				"ignore",
				stdoutFileDescriptor,
				"pipe"
			]
		});
		closeSync(stdoutFileDescriptor);
		const stderrChunks = [];
		childProcess.stderr?.on("data", (chunk) => stderrChunks.push(chunk.toString("utf8")));
		const processCompletion = await new Promise((resolve) => {
			childProcess.once("close", (exitCode, signal) => resolve({
				exitCode,
				signal
			}));
		});
		const rawStdout = await readFile(stdoutPath, "utf8");
		let diagnostics = [];
		try {
			const parsed = JSON.parse(rawStdout);
			if (parsed.diagnostics) diagnostics = parsed.diagnostics;
		} catch {
			const lines = rawStdout.split("\n");
			for (let line of lines) {
				line = line.trim();
				if (!line || line === "{" || line === "}") continue;
				if (line.endsWith(",")) line = line.slice(0, -1);
				try {
					const parsed = JSON.parse(line);
					if (parsed.diagnostics) diagnostics.push(...parsed.diagnostics);
					else if (parsed.message) diagnostics.push(parsed);
				} catch {}
			}
		}
		return {
			exitCode: processCompletion.exitCode,
			signal: processCompletion.signal,
			stderr: stderrChunks.join("").trim(),
			stdout: JSON.stringify({ diagnostics })
		};
	} finally {
		await rm(tempDirectoryPath, {
			force: true,
			recursive: true
		});
	}
}
async function runOxlintJson(options) {
	const runResult = await runOxlintProcess(options);
	return readDiagnostics(JSON.parse(runResult.stdout));
}
//#endregion
//#region src/semantic-fixes/applySemanticFixes.ts
function readAbsoluteDiagnosticFilePath(targetDirectoryPath, diagnostic) {
	if (isAbsolute(diagnostic.filename)) return diagnostic.filename;
	return resolve(targetDirectoryPath, diagnostic.filename);
}
function readSkippedDiagnostic(targetDirectoryPath, diagnostic, reason) {
	return {
		filePath: readAbsoluteDiagnosticFilePath(targetDirectoryPath, diagnostic),
		reason,
		ruleCode: diagnostic.code
	};
}
function readPlanSignature(plan) {
	return JSON.stringify({
		fileMoves: plan.fileMoves,
		textEdits: plan.textEdits
	});
}
function readChangedFilePaths(plans) {
	const changedFilePathSet = /* @__PURE__ */ new Set();
	const movedFilePathMap = /* @__PURE__ */ new Map();
	for (const plan of plans) for (const fileMove of plan.fileMoves) {
		movedFilePathMap.set(fileMove.sourceFilePath, fileMove.destinationFilePath);
		changedFilePathSet.add(fileMove.destinationFilePath);
	}
	for (const plan of plans) for (const textEdit of plan.textEdits) changedFilePathSet.add(movedFilePathMap.get(textEdit.filePath) ?? textEdit.filePath);
	return [...changedFilePathSet].sort((left, right) => left.localeCompare(right));
}
function readOperationDescription(operation) {
	switch (operation.kind) {
		case "rename-symbol": return `Rename ${operation.symbolName} to ${operation.newName}`;
		case "move-file": return `Move ${relative(dirname(operation.filePath), operation.filePath)} to ${relative(dirname(operation.filePath), operation.newFilePath)}`;
	}
}
function readOperationEmptyPlanReason(operation) {
	switch (operation.kind) {
		case "rename-symbol": return `No text edits were produced for ${operation.symbolName}.`;
		case "move-file": return `No file changes were produced for ${relative(dirname(operation.filePath), operation.filePath)}.`;
	}
}
function readUniqueOperations(operations) {
	const operationMap = /* @__PURE__ */ new Map();
	for (const operation of operations) operationMap.set(operation.id, operation);
	return [...operationMap.values()];
}
function readUniquePlans(plans) {
	const planMap = /* @__PURE__ */ new Map();
	for (const plan of plans) planMap.set(readPlanSignature(plan), plan);
	return [...planMap.values()];
}
async function applySemanticFixes(options) {
	const reportProgress = (event) => {
		options.onProgress?.(event);
	};
	const semanticFixProviders = new Map([
		createInterfaceNamingConventionSemanticFixProvider(),
		createNoIPrefixedTypeAliasesSemanticFixProvider(),
		createTestFileLocationConventionSemanticFixProvider()
	].map((semanticFixProvider) => [semanticFixProvider.ruleCode, semanticFixProvider]));
	const semanticFixBackend = createTscLspSemanticFixBackend({ tscExecutablePath: options.tscExecutablePath });
	try {
		reportProgress({
			kind: "running-oxlint",
			targetDirectoryPath: options.targetDirectoryPath
		});
		const diagnostics = await runOxlintJson({
			oxlintConfigPath: options.oxlintConfigPath,
			oxlintExecutablePath: options.oxlintExecutablePath,
			targetDirectoryPath: options.targetDirectoryPath
		});
		reportProgress({
			diagnosticCount: diagnostics.length,
			kind: "collected-diagnostics"
		});
		const skippedDiagnostics = [];
		const operations = [];
		for (const diagnostic of diagnostics) {
			const semanticFixProviderForDiagnostic = semanticFixProviders.get(diagnostic.code);
			if (!semanticFixProviderForDiagnostic) continue;
			const operation = semanticFixProviderForDiagnostic.createOperation(diagnostic, { targetDirectoryPath: options.targetDirectoryPath });
			if (!operation) {
				skippedDiagnostics.push(readSkippedDiagnostic(options.targetDirectoryPath, diagnostic, "No safe semantic fix is available for this diagnostic."));
				continue;
			}
			operations.push(operation);
		}
		const uniqueOperations = readUniqueOperations(operations);
		const plans = [];
		reportProgress({
			kind: "planning-start",
			operationCount: uniqueOperations.length
		});
		for (const [operationIndex, operation] of uniqueOperations.entries()) {
			reportProgress({
				description: readOperationDescription(operation),
				kind: "planning-operation",
				operationCount: uniqueOperations.length,
				operationId: operation.id,
				operationIndex: operationIndex + 1
			});
			const planResult = await semanticFixBackend.createPlan(operation, { targetDirectoryPath: options.targetDirectoryPath });
			if (planResult.kind === "skip") {
				skippedDiagnostics.push({
					filePath: operation.filePath,
					reason: planResult.reason,
					ruleCode: operation.ruleCode
				});
				continue;
			}
			if (planResult.plan.textEdits.length === 0 && planResult.plan.fileMoves.length === 0) {
				skippedDiagnostics.push({
					filePath: operation.filePath,
					reason: readOperationEmptyPlanReason(operation),
					ruleCode: operation.ruleCode
				});
				continue;
			}
			plans.push(planResult.plan);
		}
		const uniquePlans = readUniquePlans(plans);
		const allTextEdits = uniquePlans.flatMap((plan) => plan.textEdits);
		const plannedChangedFilePaths = readChangedFilePaths(uniquePlans);
		const fileMoves = uniquePlans.flatMap((plan) => plan.fileMoves);
		reportProgress({
			dryRun: options.dryRun ?? false,
			fileCount: plannedChangedFilePaths.length,
			kind: "applying-file-changes",
			moveCount: fileMoves.length,
			textEditCount: allTextEdits.length
		});
		const changedFilePaths = options.dryRun ? plannedChangedFilePaths : applyFileChanges(allTextEdits, fileMoves);
		const result = {
			appliedFileCount: options.dryRun ? 0 : changedFilePaths.length,
			backendName: semanticFixBackend.name,
			changedFilePaths,
			plannedFixCount: uniquePlans.length,
			skippedDiagnostics
		};
		reportProgress({
			appliedFileCount: result.appliedFileCount,
			changedFileCount: result.changedFilePaths.length,
			kind: "complete",
			plannedFixCount: result.plannedFixCount,
			skippedDiagnosticCount: result.skippedDiagnostics.length
		});
		return result;
	} finally {
		await semanticFixBackend.dispose();
	}
}
//#endregion
//#region src/semantic-fixes/readSemanticFixRuntimePaths.ts
const require = createRequire(import.meta.url);
const packageRootPath = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
function readInstalledPackageRootPath(packageName, resolutionFailureMessage) {
	try {
		return dirname(require.resolve(`${packageName}/package.json`));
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
		oxlintConfigPath: resolve(packageRootPath, "src/oxlint/oxlint.config.ts"),
		oxlintExecutablePath: resolve(oxlintPackageRootPath, "bin/oxlint"),
		tscExecutablePath: resolve(tscPackageRootPath, "bin/tsc")
	};
}
//#endregion
//#region src/cli/cli.ts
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
	applySemanticFixes,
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
	const relativeFilePath = relative(targetDirectoryPath, isAbsolute(filePath) ? filePath : resolve(targetDirectoryPath, filePath));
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
//#endregion
export { runCheck, runTypescriptAiPolicyCli };
