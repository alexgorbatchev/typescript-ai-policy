import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, posix, relative, resolve } from "node:path";
// src/oxlint/rules/helpers.ts
const NON_OWNERSHIP_SUPPORT_BASENAMES = /* @__PURE__ */ new Set([
	"index",
	"types",
	"constants",
	"helpers"
]);
const STRICT_AREA_ALLOWED_SUPPORT_FILES = /* @__PURE__ */ new Set(["index.ts", "types.ts"]);
const PACKAGE_ROOT_DIRECTORY_PATH_BY_SEARCH_DIRECTORY_PATH = /* @__PURE__ */ new Map();
const COMPONENT_OWNERSHIP_DIRECTORY_NAMES = [
	"components",
	"templates",
	"layouts"
];
const COMPONENT_OWNERSHIP_DIRECTORY_GLOBS = COMPONENT_OWNERSHIP_DIRECTORY_NAMES.map((directoryName) => `**/${directoryName}/**/*`);
const COMPONENT_OWNERSHIP_SUPPORT_FILES = /* @__PURE__ */ new Set([
	"constants.ts",
	"index.ts",
	"types.ts"
]);
function normalizeFilename(filename) {
	return filename.replaceAll("\\", "/");
}
function getPathSegments(filename) {
	return normalizeFilename(filename).split("/").filter(Boolean);
}
function getBaseName(filename) {
	return normalizeFilename(filename).split("/").pop() ?? "";
}
function getFilenameWithoutExtension(filename) {
	const baseName = getBaseName(filename);
	const extensionIndex = baseName.lastIndexOf(".");
	return extensionIndex === -1 ? baseName : baseName.slice(0, extensionIndex);
}
function getExtension(filename) {
	const baseName = getBaseName(filename);
	const extensionIndex = baseName.lastIndexOf(".");
	return extensionIndex === -1 ? "" : baseName.slice(extensionIndex);
}
function hasBaseName(path, expectedBaseName) {
	const baseName = getBaseName(path);
	return baseName === expectedBaseName || getFilenameWithoutExtension(baseName) === expectedBaseName || baseName === `${expectedBaseName}.d.ts` || baseName === `${expectedBaseName}.d.tsx` || baseName === `${expectedBaseName}.d.mts` || baseName === `${expectedBaseName}.d.cts`;
}
function hasPathSegment(filename, expectedSegment) {
	return getPathSegments(filename).includes(expectedSegment);
}
function readPathFromDirectory(filename, expectedDirectoryName) {
	const pathSegments = getPathSegments(filename);
	const directoryIndex = pathSegments.indexOf(expectedDirectoryName);
	if (directoryIndex === -1) return null;
	return pathSegments.slice(directoryIndex + 1).join("/");
}
function readProgramReportNode(program) {
	return program.body[0] ?? program;
}
function readPathFromFirstMatchingDirectory(filename, expectedDirectoryNames) {
	const expectedDirectoryNameSet = expectedDirectoryNames instanceof Set ? expectedDirectoryNames : new Set(expectedDirectoryNames);
	const pathSegments = getPathSegments(filename);
	for (let directoryIndex = 0; directoryIndex < pathSegments.length; directoryIndex += 1) {
		const pathSegment = pathSegments[directoryIndex];
		if (pathSegment === void 0 || !expectedDirectoryNameSet.has(pathSegment)) continue;
		return {
			directoryName: pathSegment,
			relativePath: pathSegments.slice(directoryIndex + 1).join("/")
		};
	}
	return null;
}
function readPathFromComponentOwnershipDirectory(filename) {
	return readPathFromFirstMatchingDirectory(filename, COMPONENT_OWNERSHIP_DIRECTORY_NAMES);
}
function isInComponentOwnershipDirectory(filename) {
	return readPathFromComponentOwnershipDirectory(filename) !== null;
}
function isInStoriesSubtree(path) {
	return path === "stories" || path.startsWith("stories/") || path.includes("/stories/");
}
function isDirectChildOfAnyDirectory(filename, expectedDirectoryNames) {
	const expectedDirectoryNameSet = expectedDirectoryNames instanceof Set ? expectedDirectoryNames : new Set(expectedDirectoryNames);
	const pathSegments = getPathSegments(filename);
	if (pathSegments.length < 2) return false;
	const parentPathSegment = pathSegments[pathSegments.length - 2];
	return parentPathSegment !== void 0 && expectedDirectoryNameSet.has(parentPathSegment);
}
function isExemptSupportBasename(filename) {
	return NON_OWNERSHIP_SUPPORT_BASENAMES.has(getFilenameWithoutExtension(filename));
}
function isStrictAreaAllowedSupportFile(filename) {
	return STRICT_AREA_ALLOWED_SUPPORT_FILES.has(getBaseName(filename));
}
function getComponentNameFromAncestors(node) {
	let current = node;
	let componentName = null;
	while (current) {
		if (current.type === "FunctionDeclaration" && current.id) componentName = current.id.name;
		if (current.type === "VariableDeclarator" && current.id.type === "Identifier") componentName = current.id.name;
		const parentNode = Reflect.get(current, "parent");
		current = isAstNode(parentNode) ? parentNode : void 0;
	}
	return componentName;
}
function isTestsDirectoryPath(path) {
	const normalizedPath = normalizeFilename(path);
	return /(^|\/)__tests__(\/|$)/u.test(normalizedPath);
}
function isInTestsDirectory(filename) {
	return isTestsDirectoryPath(filename);
}
function readPathFromTestsDirectory(filename) {
	const normalizedFilename = normalizeFilename(filename);
	if (normalizedFilename.startsWith("__tests__/")) return normalizedFilename.slice(10);
	const testsDirectoryIndex = normalizedFilename.indexOf("/__tests__/");
	if (testsDirectoryIndex === -1) return null;
	return normalizedFilename.slice(testsDirectoryIndex + 11);
}
function isStoriesDirectoryPath(path) {
	const normalizedPath = normalizeFilename(path);
	return /(^|\/)stories(\/|$)/u.test(normalizedPath);
}
function isInStoriesDirectory(filename) {
	return isStoriesDirectoryPath(filename);
}
function readPathFromStoriesDirectory(filename) {
	const normalizedFilename = normalizeFilename(filename);
	if (normalizedFilename.startsWith("stories/")) return normalizedFilename.slice(8);
	const storiesDirectoryIndex = normalizedFilename.indexOf("/stories/");
	if (storiesDirectoryIndex === -1) return null;
	return normalizedFilename.slice(storiesDirectoryIndex + 9);
}
function readRootPathBeforeDirectory(filename, expectedDirectoryName) {
	const normalizedFilename = normalizeFilename(filename);
	const directoryPrefix = `${expectedDirectoryName}/`;
	const rootedDirectoryPrefix = `/${expectedDirectoryName}/`;
	if (normalizedFilename.startsWith(directoryPrefix)) return "";
	if (normalizedFilename.startsWith(rootedDirectoryPrefix)) return "/";
	const directoryMarker = `/${expectedDirectoryName}/`;
	const directoryIndex = normalizedFilename.indexOf(directoryMarker);
	if (directoryIndex === -1) return null;
	return normalizedFilename.slice(0, directoryIndex);
}
function readNearestPackageRootPath(filename) {
	const visitedDirectoryPaths = [];
	let currentDirectoryPath = resolve(dirname(filename));
	while (true) {
		if (PACKAGE_ROOT_DIRECTORY_PATH_BY_SEARCH_DIRECTORY_PATH.has(currentDirectoryPath)) {
			const cachedPackageRootPath = PACKAGE_ROOT_DIRECTORY_PATH_BY_SEARCH_DIRECTORY_PATH.get(currentDirectoryPath) ?? null;
			visitedDirectoryPaths.forEach((visitedDirectoryPath) => {
				PACKAGE_ROOT_DIRECTORY_PATH_BY_SEARCH_DIRECTORY_PATH.set(visitedDirectoryPath, cachedPackageRootPath);
			});
			return cachedPackageRootPath;
		}
		visitedDirectoryPaths.push(currentDirectoryPath);
		if (existsSync(join(currentDirectoryPath, "package.json"))) {
			visitedDirectoryPaths.forEach((visitedDirectoryPath) => {
				PACKAGE_ROOT_DIRECTORY_PATH_BY_SEARCH_DIRECTORY_PATH.set(visitedDirectoryPath, currentDirectoryPath);
			});
			return currentDirectoryPath;
		}
		const parentDirectoryPath = dirname(currentDirectoryPath);
		if (parentDirectoryPath === currentDirectoryPath) {
			visitedDirectoryPaths.forEach((visitedDirectoryPath) => {
				PACKAGE_ROOT_DIRECTORY_PATH_BY_SEARCH_DIRECTORY_PATH.set(visitedDirectoryPath, null);
			});
			return null;
		}
		currentDirectoryPath = parentDirectoryPath;
	}
}
function readNearestPackageName(filename) {
	const packageRootPath = readNearestPackageRootPath(filename);
	if (!packageRootPath) return null;
	try {
		const packageJsonContent = readFileSync(join(packageRootPath, "package.json"), "utf8");
		const packageJson = JSON.parse(packageJsonContent);
		return typeof packageJson.name === "string" ? packageJson.name : null;
	} catch {
		return null;
	}
}
function readPackageRelativePath(filename) {
	const packageRootPath = readNearestPackageRootPath(filename);
	if (packageRootPath === null) return null;
	return normalizeFilename(relative(packageRootPath, resolve(filename)));
}
function isStoryOrTestTsxFile(filename) {
	return isStoryFile(filename) || /(^|\/)[^/]+\.test\.tsx$/u.test(normalizeFilename(filename));
}
function findDescendantFilePath(rootDirectoryPath, expectedBaseName) {
	if (!existsSync(rootDirectoryPath) || !statSync(rootDirectoryPath).isDirectory()) return null;
	const directoryEntries = readdirSync(rootDirectoryPath, { withFileTypes: true });
	for (const directoryEntry of directoryEntries) {
		const entryPath = `${normalizeFilename(rootDirectoryPath)}/${directoryEntry.name}`;
		if (directoryEntry.isDirectory()) {
			const descendantFilePath = findDescendantFilePath(entryPath, expectedBaseName);
			if (descendantFilePath) return descendantFilePath;
			continue;
		}
		if (directoryEntry.isFile() && directoryEntry.name === expectedBaseName) return entryPath;
	}
	return null;
}
function isStoryFile(filename) {
	const relativePath = readPathFromStoriesDirectory(filename);
	return relativePath !== null && /(^|\/)[^/]+\.stories\.tsx$/u.test(relativePath);
}
function getStorySourceBaseName(filename) {
	const fileStem = getFilenameWithoutExtension(filename);
	return fileStem.endsWith(".stories") ? fileStem.slice(0, -8) : null;
}
function readPathFromFixtureSupportDirectory(filename) {
	const testsRelativePath = readPathFromTestsDirectory(filename);
	if (testsRelativePath !== null) return testsRelativePath;
	return readPathFromStoriesDirectory(filename);
}
function isFixturesFile(filename) {
	const relativePath = readPathFromFixtureSupportDirectory(filename);
	return relativePath !== null && /(^|\/)fixtures\.tsx?$/u.test(relativePath);
}
function isInFixturesArea(filename) {
	const relativePath = readPathFromFixtureSupportDirectory(filename);
	return relativePath !== null && /(^|\/)fixtures(?:\/|\.tsx?$)/u.test(relativePath);
}
function isFixturesBarrelFile(filename) {
	const relativePath = readPathFromFixtureSupportDirectory(posix.normalize(normalizeFilename(filename)));
	return relativePath !== null && /(^|\/)fixtures\/index\.ts$/u.test(relativePath);
}
function readRelativeFixtureExportPath(exportPath, filename) {
	const normalizedExportPath = normalizeFilename(exportPath);
	if (!/^\.\.?(?:\/|$)/u.test(normalizedExportPath)) return null;
	return normalizeFilename(resolve(posix.dirname(normalizeFilename(filename)), normalizedExportPath));
}
function isFixturesReExportPath(exportPath, filename) {
	const resolvedExportPath = readRelativeFixtureExportPath(exportPath, filename);
	if (!resolvedExportPath) return false;
	const relativePath = readPathFromFixtureSupportDirectory(resolvedExportPath);
	return relativePath !== null && /(^|\/)fixtures(?:\/|\.tsx?$|$)/u.test(relativePath);
}
function isAllowedFixturesReExportPath(exportPath, filename) {
	if (!isFixturesBarrelFile(filename) || normalizeFilename(exportPath).endsWith("/")) return false;
	const resolvedExportPath = readRelativeFixtureExportPath(exportPath, filename);
	if (!resolvedExportPath) return false;
	if (!(isFixturesFile(resolvedExportPath) || isFixturesFile(`${resolvedExportPath}.ts`) && !statSync(resolvedExportPath, { throwIfNoEntry: false })?.isFile() && [".ts", ".tsx"].some((extension) => statSync(`${resolvedExportPath}${extension}`, { throwIfNoEntry: false })?.isFile()))) return false;
	const barrelDirectoryPath = posix.dirname(normalizeFilename(resolve(filename)));
	const relativeExportPath = posix.relative(barrelDirectoryPath, resolvedExportPath);
	return relativeExportPath.length > 0 && relativeExportPath !== ".." && !relativeExportPath.startsWith("../") && !posix.isAbsolute(relativeExportPath);
}
function isTestFile(filename) {
	const relativePath = readPathFromTestsDirectory(filename);
	return relativePath !== null && /(^|\/)[^/]+\.test\.tsx?$/u.test(relativePath);
}
function isFixtureConsumerFile(filename) {
	return isTestFile(filename) || isStoryFile(filename);
}
function isFixtureConstName(name) {
	return /^fixture_[a-z][A-Za-z0-9]*$/u.test(name);
}
function isFactoryFunctionName(name) {
	return /^factory_[a-z][A-Za-z0-9]*$/u.test(name);
}
function isFixtureLikeName(name) {
	return name.startsWith("fixture_") || name.startsWith("factory_");
}
function readFixtureSupportRoot(filename) {
	if (readPathFromTestsDirectory(filename) !== null) return {
		directoryName: "__tests__",
		rootPath: readRootPathBeforeDirectory(filename, "__tests__") ?? ""
	};
	if (readPathFromStoriesDirectory(filename) !== null) return {
		directoryName: "stories",
		rootPath: readRootPathBeforeDirectory(filename, "stories") ?? ""
	};
	return null;
}
function isAllowedFixturesImportPath(importPath, consumerFilename) {
	if (!/^\.\.?(?:\/|$)/u.test(importPath)) return false;
	const resolvedConsumerFilename = normalizeFilename(resolve(consumerFilename));
	const resolvedImportPath = normalizeFilename(resolve(dirname(resolvedConsumerFilename), importPath));
	if (getBaseName(resolvedImportPath) !== "fixtures") return false;
	const consumerFixtureSupportRoot = readFixtureSupportRoot(resolvedConsumerFilename);
	const importedFixtureSupportRoot = readFixtureSupportRoot(resolvedImportPath);
	if (!consumerFixtureSupportRoot || !importedFixtureSupportRoot) return false;
	return consumerFixtureSupportRoot.directoryName === importedFixtureSupportRoot.directoryName && consumerFixtureSupportRoot.rootPath === importedFixtureSupportRoot.rootPath;
}
function readPatternIdentifierNames(pattern) {
	if (pattern.type === "Identifier") return [pattern.name];
	if (pattern.type === "RestElement") return readPatternIdentifierNames(pattern.argument);
	if (pattern.type === "MemberExpression") return [];
	if (pattern.type === "ArrayPattern") return pattern.elements.flatMap((element) => {
		if (!element) return [];
		return readPatternIdentifierNames(element);
	});
	if (pattern.type === "ObjectPattern") return pattern.properties.flatMap((property) => {
		if (property.type === "RestElement") return readPatternIdentifierNames(property.argument);
		if (property.value.type === "AssignmentPattern") return readPatternIdentifierNames(property.value.left);
		return isDestructuringPatternNode(property.value) ? readPatternIdentifierNames(property.value) : [];
	});
	if (pattern.type === "AssignmentPattern") return readPatternIdentifierNames(pattern.left);
	return [];
}
function readDeclarationIdentifierNames(declaration) {
	if (declaration.type === "VariableDeclaration") return declaration.declarations.flatMap((declarator) => readPatternIdentifierNames(declarator.id));
	if ((declaration.type === "TSModuleDeclaration" || declaration.type === "TSImportEqualsDeclaration") && declaration.id.type === "Identifier") return [declaration.id.name];
	if (!declaration.id || !("name" in declaration.id)) return [];
	return [declaration.id.name];
}
function readLiteralStringValue(node) {
	if (node?.type === "Literal" && typeof node.value === "string") return node.value;
	return null;
}
function isDestructuringPatternNode(node) {
	return node.type === "ArrayPattern" || node.type === "AssignmentPattern" || node.type === "Identifier" || node.type === "MemberExpression" || node.type === "ObjectPattern" || node.type === "RestElement";
}
function isTypeDeclaration(node) {
	return node?.type === "TSTypeAliasDeclaration" || node?.type === "TSInterfaceDeclaration";
}
function unwrapExpression(expression) {
	return expression;
}
function unwrapTypeScriptExpression(expression) {
	let currentExpression = unwrapExpression(expression);
	while (currentExpression.type === "TSAsExpression" || currentExpression.type === "TSSatisfiesExpression" || currentExpression.type === "TSNonNullExpression") currentExpression = unwrapExpression(currentExpression.expression);
	return currentExpression;
}
function isTestIdAttributeName(attributeName) {
	return attributeName === "data-testid" || attributeName === "testId";
}
function readJsxAttributeName(attributeName) {
	if (attributeName.type === "JSXIdentifier") return attributeName.name;
	if (attributeName.type === "JSXNamespacedName") return `${attributeName.namespace.name}:${attributeName.name.name}`;
	return "";
}
function isIntrinsicJsxIdentifier(node) {
	const firstCharacter = node.name.at(0);
	return firstCharacter !== void 0 && firstCharacter === firstCharacter.toLowerCase();
}
function isIntrinsicElementName(node) {
	if (node.type === "JSXNamespacedName") return true;
	if (node.type !== "JSXIdentifier") return false;
	return isIntrinsicJsxIdentifier(node);
}
function isAstNode(value) {
	return value !== null && typeof value === "object" && "type" in value && typeof Reflect.get(value, "type") === "string";
}
function readChildNodes(node) {
	return Object.entries(node).flatMap(([key, value]) => {
		if (key === "parent" || key === "loc" || key === "range") return [];
		if (Array.isArray(value)) return value.filter(isAstNode);
		return isAstNode(value) ? [value] : [];
	});
}
function isNestedFunctionNode(node) {
	return node.type === "FunctionDeclaration" || node.type === "FunctionExpression" || node.type === "ArrowFunctionExpression";
}
function isNestedClassNode(node) {
	return node.type === "ClassDeclaration" || node.type === "ClassExpression";
}
function isNullLiteral(node) {
	return node.type === "Literal" && node.value === null;
}
function isPascalCase(value) {
	return /^[A-Z][A-Za-z0-9]*$/u.test(value);
}
function compareNamesByShortestLength(leftName, rightName) {
	const lengthDifference = leftName.length - rightName.length;
	if (lengthDifference !== 0) return lengthDifference;
	return leftName.localeCompare(rightName);
}
function isMultipartComponentPartName(componentName, rootComponentName) {
	if (componentName === rootComponentName) return true;
	if (!componentName.startsWith(rootComponentName)) return false;
	const componentPartSuffix = componentName.slice(rootComponentName.length);
	return /^[A-Z]/u.test(componentPartSuffix);
}
function readMultipartComponentRootName(componentNames) {
	if (componentNames.length < 2) return null;
	const rootComponentName = [...componentNames].sort(compareNamesByShortestLength)[0];
	if (!rootComponentName) return null;
	return componentNames.every((componentName) => isMultipartComponentPartName(componentName, rootComponentName)) ? rootComponentName : null;
}
function readDefaultExportName(declaration) {
	if (declaration.type === "Identifier") return declaration.name;
	if (declaration.type === "VariableDeclaration") {
		const firstDeclarator = declaration.declarations[0];
		return firstDeclarator?.id.type === "Identifier" ? firstDeclarator.id.name : null;
	}
	if (declaration.type === "FunctionDeclaration" || declaration.type === "ClassDeclaration" || declaration.type === "TSEnumDeclaration" || declaration.type === "TSInterfaceDeclaration" || declaration.type === "TSTypeAliasDeclaration") return readDeclarationIdentifierNames(declaration)[0] ?? null;
	return null;
}
/** Recognize a module-only React bootstrap, without exempting components named main. */
function isReactClientEntrypoint(filename, program) {
	if (getBaseName(filename) !== "main.tsx" || COMPONENT_OWNERSHIP_DIRECTORY_NAMES.some((directory) => hasPathSegment(filename, directory)) || program.body.some((statement) => statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration" || statement.type === "ExportAllDeclaration" || statement.type === "TSExportAssignment" || statement.type === "FunctionDeclaration" || statement.type === "ClassDeclaration")) return false;
	const factoryNames = /* @__PURE__ */ new Set();
	for (const statement of program.body) if (statement.type === "ImportDeclaration" && statement.importKind !== "type" && statement.source.value === "react-dom/client") {
		for (const specifier of statement.specifiers) if (specifier.type === "ImportSpecifier" && specifier.importKind !== "type" && specifier.imported.type === "Identifier" && specifier.imported.name === "createRoot") factoryNames.add(specifier.local.name);
	}
	function isRootFactoryCall(expression) {
		return expression.type === "CallExpression" && expression.callee.type === "Identifier" && factoryNames.has(expression.callee.name);
	}
	const rootNames = /* @__PURE__ */ new Set();
	for (const statement of program.body) {
		if (statement.type !== "VariableDeclaration") continue;
		for (const declaration of statement.declarations) {
			if (declaration.init?.type === "ArrowFunctionExpression" || declaration.init?.type === "FunctionExpression" || declaration.init?.type === "JSXElement" || declaration.init?.type === "JSXFragment") return false;
			if (declaration.id.type === "Identifier" && declaration.init && isRootFactoryCall(declaration.init)) rootNames.add(declaration.id.name);
		}
	}
	return program.body.some((statement) => {
		if (statement.type !== "ExpressionStatement" || statement.expression.type !== "CallExpression") return false;
		const { callee, arguments: argumentsList } = statement.expression;
		if (callee.type !== "MemberExpression" || callee.computed || callee.property.type !== "Identifier" || callee.property.name !== "render" || argumentsList.length !== 1) return false;
		const [element] = argumentsList;
		return (element?.type === "JSXElement" || element?.type === "JSXFragment") && (isRootFactoryCall(callee.object) || callee.object.type === "Identifier" && rootNames.has(callee.object.name));
	});
}
// src/oxlint/filenameStyle.ts
const FilenameStyle = {
	PascalCase: 0,
	DashCase: 1
};
const DEFAULT_FILENAME_STYLE = FilenameStyle.PascalCase;
function readFilenameStyleLabel(filenameStyle) {
	switch (filenameStyle) {
		case FilenameStyle.PascalCase: return "[use]PascalCase";
		case FilenameStyle.DashCase: return "dash-case";
		default: return "[use]PascalCase";
	}
}
function readFilenameStyleLabels() {
	return [FilenameStyle.PascalCase, FilenameStyle.DashCase].map((filenameStyle) => readFilenameStyleLabel(filenameStyle));
}
const filenameStyleRuleSchema = [{
	type: "object",
	properties: { filenameStyle: {
		type: "string",
		enum: readFilenameStyleLabels()
	} },
	additionalProperties: false
}];
function isRecord(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isFilenameStyle(value) {
	return value === FilenameStyle.PascalCase || value === FilenameStyle.DashCase;
}
function readFilenameStyleFromLabel(value) {
	if (typeof value !== "string") return null;
	switch (value) {
		case "[use]PascalCase": return FilenameStyle.PascalCase;
		case "dash-case": return FilenameStyle.DashCase;
		default: return null;
	}
}
function readFilenameStyle(options) {
	const firstOption = options[0];
	if (!isRecord(firstOption)) return DEFAULT_FILENAME_STYLE;
	return readFilenameStyleFromLabel(firstOption.filenameStyle) ?? DEFAULT_FILENAME_STYLE;
}
function readComponentFilePattern(filenameStyle) {
	return filenameStyle === FilenameStyle.DashCase ? "component-name.tsx" : "ComponentName.tsx";
}
function readHookExportPattern() {
	return "[use]PascalCase";
}
function readHookFilePattern(filenameStyle) {
	return filenameStyle === FilenameStyle.DashCase ? "use-thing.ts{,x}" : "useThing.ts{,x}";
}
function readHookOwnershipFileGlobs(filenameStyle) {
	return filenameStyle === FilenameStyle.DashCase ? ["**/use-*.ts", "**/use-*.tsx"] : ["**/use[A-Z]*.ts", "**/use[A-Z]*.tsx"];
}
function readExpectedComponentNameFromFileStem(fileStem, filenameStyle) {
	if (filenameStyle === FilenameStyle.PascalCase) return /^[A-Z][A-Za-z0-9]*$/u.test(fileStem) ? fileStem : null;
	return /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u.test(fileStem) ? fileStem.split("-").map((segment) => `${segment[0]?.toUpperCase() ?? ""}${segment.slice(1)}`).join("") : null;
}
function readExpectedHookNameFromFileStem(fileStem, filenameStyle) {
	if (filenameStyle === FilenameStyle.PascalCase) return /^use[A-Z][A-Za-z0-9]*$/u.test(fileStem) ? fileStem : null;
	if (!/^use(?:-[a-z0-9]+)+$/u.test(fileStem)) return null;
	const [, ...segments] = fileStem.split("-");
	return `use${segments.map((segment) => `${segment[0]?.toUpperCase() ?? ""}${segment.slice(1)}`).join("")}`;
}
function isHookOwnershipFileStem(fileStem, filenameStyle) {
	return readExpectedHookNameFromFileStem(fileStem, filenameStyle) !== null;
}
export { isTestIdAttributeName as $, isDirectChildOfAnyDirectory as A, isInFixturesArea as B, getPathSegments as C, isAllowedFixturesImportPath as D, hasPathSegment as E, isFixtureLikeName as F, isNestedClassNode as G, isInStoriesSubtree as H, isFixturesBarrelFile as I, isPascalCase as J, isNestedFunctionNode as K, isFixturesFile as L, isFactoryFunctionName as M, isFixtureConstName as N, isAllowedFixturesReExportPath as O, isFixtureConsumerFile as P, isTestFile as Q, isFixturesReExportPath as R, getFilenameWithoutExtension as S, hasBaseName as T, isInTestsDirectory as U, isInStoriesDirectory as V, isIntrinsicElementName as W, isStoryOrTestTsxFile as X, isReactClientEntrypoint as Y, isStrictAreaAllowedSupportFile as Z, COMPONENT_OWNERSHIP_SUPPORT_FILES as _, unwrapExpression as _t, isHookOwnershipFileStem as a, readJsxAttributeName as at, getComponentNameFromAncestors as b, readExpectedHookNameFromFileStem as c, readNearestPackageName as ct, readFilenameStyleLabels as d, readPathFromFirstMatchingDirectory as dt, isTestsDirectoryPath as et, readHookExportPattern as f, readPathFromStoriesDirectory as ft, COMPONENT_OWNERSHIP_DIRECTORY_NAMES as g, readRootPathBeforeDirectory as gt, COMPONENT_OWNERSHIP_DIRECTORY_GLOBS as h, readProgramReportNode as ht, isFilenameStyle as i, readDefaultExportName as it, isExemptSupportBasename as j, isAstNode as k, readFilenameStyle as l, readPackageRelativePath as lt, readHookOwnershipFileGlobs as m, readPatternIdentifierNames as mt, FilenameStyle as n, readChildNodes as nt, readComponentFilePattern as o, readLiteralStringValue as ot, readHookFilePattern as p, readPathFromTestsDirectory as pt, isNullLiteral as q, filenameStyleRuleSchema as r, readDeclarationIdentifierNames as rt, readExpectedComponentNameFromFileStem as s, readMultipartComponentRootName as st, DEFAULT_FILENAME_STYLE as t, isTypeDeclaration as tt, readFilenameStyleLabel as u, readPathFromDirectory as ut, findDescendantFilePath as v, unwrapTypeScriptExpression as vt, getStorySourceBaseName as w, getExtension as x, getBaseName as y, isInComponentOwnershipDirectory as z };
