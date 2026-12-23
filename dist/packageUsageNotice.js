import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolveCommand } from "package-manager-detector/commands";
import { detect, getUserAgent } from "package-manager-detector/detect";
//#region src/shared/packageUsageNotice.ts
const PACKAGE_USAGE_NOTICE_EMITTED = Symbol.for("@alexgorbatchev/typescript-ai-policy.package-usage-notice-emitted");
const PACKAGE_USAGE_NOTICE_WRITER = Symbol.for("@alexgorbatchev/typescript-ai-policy.package-usage-notice-writer");
function isPackageMetadata(value) {
	return typeof value === "object" && value !== null && typeof Reflect.get(value, "name") === "string" && typeof Reflect.get(value, "version") === "string";
}
function readPackageJsonPath() {
	const packageJsonRelativePath = import.meta.url.endsWith("/packageUsageNotice.ts") ? "../../package.json" : "../package.json";
	return fileURLToPath(new URL(packageJsonRelativePath, import.meta.url));
}
function readPackageMetadata() {
	const packageJsonContent = readFileSync(readPackageJsonPath(), "utf8");
	const packageMetadata = JSON.parse(packageJsonContent);
	if (!isPackageMetadata(packageMetadata)) throw new Error("Package usage notice requires package.json name and version fields.");
	return packageMetadata;
}
function readFallbackGuidanceCommand() {
	return "npx typescript-ai-policy guidance";
}
function readGuidanceCommandText(command) {
	return [command.command, ...command.args].join(" ");
}
async function readDetectedGuidanceCommand() {
	const packageManagerAgent = (await detect())?.agent ?? getUserAgent();
	if (!packageManagerAgent) return readFallbackGuidanceCommand();
	const resolvedCommand = resolveCommand(packageManagerAgent, "execute-local", ["typescript-ai-policy", "guidance"]);
	return resolvedCommand ? readGuidanceCommandText(resolvedCommand) : readFallbackGuidanceCommand();
}
function writePackageUsageNoticeToStderr(text) {
	process.stderr.write(text);
}
function readPackageUsageNoticeWriter() {
	const writer = Reflect.get(globalThis, PACKAGE_USAGE_NOTICE_WRITER);
	return typeof writer === "function" ? writer : writePackageUsageNoticeToStderr;
}
const packageMetadata = readPackageMetadata();
const packageGuidanceCommand = await readDetectedGuidanceCommand();
function readPackageUsageNotice() {
	return `${packageMetadata.name}@${packageMetadata.version} is being used, see '${packageGuidanceCommand}'\n`;
}
function printPackageUsageNoticeOnce(writer) {
	if (Reflect.get(globalThis, PACKAGE_USAGE_NOTICE_EMITTED) === true) return;
	(writer ?? readPackageUsageNoticeWriter())(readPackageUsageNotice());
	Reflect.set(globalThis, PACKAGE_USAGE_NOTICE_EMITTED, true);
}
//#endregion
export { printPackageUsageNoticeOnce as t };
