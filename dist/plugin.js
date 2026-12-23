import { $ as isTestIdAttributeName, A as isDirectChildOfAnyDirectory, B as isInFixturesArea, C as getPathSegments, D as isAllowedFixturesImportPath, E as hasPathSegment, F as isFixtureLikeName, G as isNestedClassNode, H as isInStoriesSubtree, I as isFixturesBarrelFile, J as isPascalCase, K as isNestedFunctionNode, L as isFixturesFile, M as isFactoryFunctionName, N as isFixtureConstName, O as isAllowedFixturesReExportPath, P as isFixtureConsumerFile, Q as isTestFile, R as isFixturesReExportPath, S as getFilenameWithoutExtension, T as hasBaseName, U as isInTestsDirectory, V as isInStoriesDirectory, W as isIntrinsicElementName, X as isStoryOrTestTsxFile, Y as isReactClientEntrypoint, Z as isStrictAreaAllowedSupportFile, _ as COMPONENT_OWNERSHIP_SUPPORT_FILES, _t as unwrapExpression, a as isHookOwnershipFileStem, at as readJsxAttributeName, b as getComponentNameFromAncestors, c as readExpectedHookNameFromFileStem, ct as readNearestPackageName, dt as readPathFromFirstMatchingDirectory, et as isTestsDirectoryPath, f as readHookExportPattern, ft as readPathFromStoriesDirectory, g as COMPONENT_OWNERSHIP_DIRECTORY_NAMES, gt as readRootPathBeforeDirectory, ht as readProgramReportNode, it as readDefaultExportName, j as isExemptSupportBasename, k as isAstNode, l as readFilenameStyle, lt as readPackageRelativePath, mt as readPatternIdentifierNames, nt as readChildNodes, o as readComponentFilePattern, ot as readLiteralStringValue, p as readHookFilePattern, pt as readPathFromTestsDirectory, q as isNullLiteral, r as filenameStyleRuleSchema, rt as readDeclarationIdentifierNames, s as readExpectedComponentNameFromFileStem, st as readMultipartComponentRootName, tt as isTypeDeclaration, ut as readPathFromDirectory, v as findDescendantFilePath, vt as unwrapTypeScriptExpression, w as getStorySourceBaseName, x as getExtension, y as getBaseName, z as isInComponentOwnershipDirectory } from "./filenameStyle.js";
import { t as printPackageUsageNoticeOnce } from "./packageUsageNotice.js";
import { existsSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
// src/oxlint/rules/testid-naming-convention.ts
const testIdNamingConventionRule = {
	meta: {
		type: "suggestion",
		docs: {
			description: "Enforce React test ids to use ComponentName for roots and ComponentName--thing for children",
			guidance: "Name root test ids after the owning component in PascalCase. Name descendant test ids as `ComponentName--part-name` and do not invent other separators or casing."
		},
		messages: { invalidTestId: "Rename {{ attributeName }} \"{{ candidate }}\" to \"{{ componentName }}\" on the component root, or to \"{{ componentName }}--thing\" on child elements." },
		schema: [],
		fixable: "code"
	},
	create(context) {
		return { JSXAttribute(node) {
			const attributeName = readJsxAttributeName(node.name);
			if (attributeName !== "testId" && attributeName !== "data-testid") return;
			if (node.value?.type !== "Literal" || typeof node.value.value !== "string") return;
			const literalValue = node.value;
			const attributeValue = literalValue.value;
			const componentName = getComponentNameFromAncestors(node) || getFilenameWithoutExtension(context.filename);
			const expectedFormat = `${componentName}--`;
			if (attributeValue !== componentName && !attributeValue.startsWith(expectedFormat)) context.report({
				node,
				messageId: "invalidTestId",
				data: {
					attributeName,
					candidate: attributeValue,
					componentName
				},
				fix(fixer) {
					let newValue;
					const parts = attributeValue.split("--");
					if (parts.length > 1) newValue = `${expectedFormat}${parts.slice(1).join("--")}`;
					else newValue = `${expectedFormat}${attributeValue}`;
					return fixer.replaceText(literalValue, `"${newValue}"`);
				}
			});
		} };
	}
};
// src/oxlint/rules/no-react-create-element.ts
const noReactCreateElementRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Ban React createElement in regular application code; use JSX instead",
			guidance: "Write JSX. Do not call `React.createElement` directly in application code."
		},
		schema: [],
		messages: {
			noImportedCreateElement: "Remove the createElement import from \"react\" and rewrite the rendered output as JSX syntax.",
			noReactCreateElement: "Replace React.createElement(...) with equivalent JSX syntax."
		}
	},
	create(context) {
		return {
			ImportDeclaration(node) {
				if (node.source?.value !== "react") return;
				node.specifiers.forEach((specifier) => {
					if (specifier.type !== "ImportSpecifier") return;
					if (specifier.imported.type !== "Identifier" || specifier.imported.name !== "createElement") return;
					context.report({
						node: specifier,
						messageId: "noImportedCreateElement"
					});
				});
			},
			CallExpression(node) {
				if (node.callee.type !== "MemberExpression" || node.callee.computed || node.callee.object.type !== "Identifier" || node.callee.object.name !== "React" || node.callee.property.type !== "Identifier" || node.callee.property.name !== "createElement") return;
				context.report({
					node,
					messageId: "noReactCreateElement"
				});
			}
		};
	}
};
// src/oxlint/rules/require-component-root-testid.ts
const requireComponentRootTestIdRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Enforce direct exported DOM roots to use ComponentName and child test ids to use ComponentName--thing, while allowing exported components to delegate their root rendering to another component",
			guidance: "Put a `data-testid` on the root element returned by every ownership component. Use the component name as that root id."
		},
		messages: {
			invalidChildTestId: "Rename this child test id to the \"{{ componentName }}--thing\" form. Keep child ids namespaced under the owning component root id.",
			exportedFragmentRoot: "Return a DOM element as the exported component root. Do not use a fragment as the root render surface.",
			exportedOtherRoot: "Render a DOM element as the exported component root. Do not return a non-DOM root shape here.",
			missingExportedRootTestId: "Add the component root test id to the exported root element. Use the component name as the root id.",
			invalidLocalRootTestId: "Rename this root test id to match the local component name exactly. Keep local component roots aligned with their component name."
		},
		schema: []
	},
	create(context) {
		return { Program(program) {
			readComponentDefinitions(program).forEach((componentDefinition) => {
				const rootBranches = readRootBranchesForComponent(componentDefinition);
				const rootNodes = /* @__PURE__ */ new Set();
				rootBranches.forEach((rootBranch) => {
					rootBranch.testIdEntries.forEach((testIdEntry) => {
						rootNodes.add(testIdEntry.node);
					});
					if (componentDefinition.isExported) {
						reportInvalidExportedRoot(context, componentDefinition.name, rootBranch);
						return;
					}
					reportInvalidLocalRoot(context, componentDefinition.name, rootBranch);
				});
				readComponentTestIdEntries(componentDefinition).forEach((testIdEntry) => {
					if (rootNodes.has(testIdEntry.node)) return;
					testIdEntry.candidates.forEach((candidate) => {
						if (isValidChildTestId(candidate, componentDefinition.name)) return;
						context.report({
							node: testIdEntry.node,
							messageId: "invalidChildTestId",
							data: {
								componentName: componentDefinition.name,
								candidate
							}
						});
					});
				});
			});
		} };
	}
};
function readComponentDefinitions(program) {
	return program.body.flatMap((statement) => readStatementComponentDefinitions(statement));
}
function readStatementComponentDefinitions(statement) {
	if (statement.type === "ExportNamedDeclaration") return statement.declaration ? readDeclarationComponentDefinitions(statement.declaration, true) : [];
	if (statement.type === "ExportDefaultDeclaration") return readDefaultComponentDefinitions(statement.declaration, true);
	return readDeclarationComponentDefinitions(statement, false);
}
function readDeclarationComponentDefinitions(declaration, isExported) {
	if (declaration.type === "FunctionDeclaration") {
		if (!declaration.id || !isPascalCase(declaration.id.name)) return [];
		return [{
			name: declaration.id.name,
			kind: "function",
			node: declaration,
			isExported
		}];
	}
	if (declaration.type === "ClassDeclaration") {
		if (!declaration.id || !isPascalCase(declaration.id.name)) return [];
		return [{
			name: declaration.id.name,
			kind: "class",
			node: declaration,
			isExported
		}];
	}
	if (declaration.type !== "VariableDeclaration") return [];
	return declaration.declarations.flatMap((declarator) => {
		if (declarator.id.type !== "Identifier" || !isPascalCase(declarator.id.name)) return [];
		const componentNode = readWrappedFunctionLike(declarator.init);
		if (!componentNode) return [];
		return [{
			name: declarator.id.name,
			kind: "function",
			node: componentNode,
			isExported
		}];
	});
}
function readDefaultComponentDefinitions(declaration, isExported) {
	if (declaration.type === "FunctionDeclaration" || declaration.type === "ClassDeclaration") {
		if (!declaration.id || !isPascalCase(declaration.id.name)) return [];
		return declaration.type === "FunctionDeclaration" ? [{
			name: declaration.id.name,
			kind: "function",
			node: declaration,
			isExported
		}] : [{
			name: declaration.id.name,
			kind: "class",
			node: declaration,
			isExported
		}];
	}
	if (declaration.type === "Identifier" || declaration.type === "VariableDeclaration" || declaration.type === "TSDeclareFunction" || declaration.type === "TSEnumDeclaration" || declaration.type === "TSInterfaceDeclaration" || declaration.type === "TSModuleDeclaration" || declaration.type === "TSTypeAliasDeclaration") return [];
	const componentNode = readWrappedFunctionLike(declaration);
	if (!componentNode || !componentNode.id || !isPascalCase(componentNode.id.name)) return [];
	return [{
		name: componentNode.id.name,
		kind: "function",
		node: componentNode,
		isExported
	}];
}
function readWrappedFunctionLike(initializer) {
	if (!initializer) return null;
	if (initializer.type === "ArrowFunctionExpression" || initializer.type === "FunctionExpression") return initializer;
	if (initializer.type !== "CallExpression") return null;
	const wrappedInitializer = initializer.arguments[0];
	if (!wrappedInitializer || wrappedInitializer.type === "SpreadElement") return null;
	return readWrappedFunctionLike(wrappedInitializer);
}
function readRootBranchesForComponent(componentDefinition) {
	return (componentDefinition.kind === "class" ? readClassRenderReturnExpressions(componentDefinition.node) : readFunctionReturnExpressions(componentDefinition.node)).flatMap((returnExpression) => readRootBranches(returnExpression));
}
function isRenderMethodDefinition(member) {
	return member.type === "MethodDefinition" && !member.computed && member.key.type === "Identifier" && member.key.name === "render";
}
function readClassRenderReturnExpressions(classDeclaration) {
	const renderMethod = classDeclaration.body.body.find(isRenderMethodDefinition);
	if (!renderMethod || !renderMethod.value.body) return [];
	return readReturnExpressionsFromBlock(renderMethod.value.body, renderMethod.value);
}
function readFunctionReturnExpressions(functionNode) {
	if (functionNode.body.type !== "BlockStatement") return [functionNode.body];
	return readReturnExpressionsFromBlock(functionNode.body, functionNode);
}
function readReturnExpressionsFromBlock(blockNode, rootFunctionNode) {
	const returnExpressions = [];
	visitNode(blockNode);
	return returnExpressions;
	function visitNode(node) {
		if (!node) return;
		if (node !== rootFunctionNode && isNestedFunctionNode(node)) return;
		if (node !== rootFunctionNode && isNestedClassNode(node)) return;
		if (node.type === "ReturnStatement") {
			if (node.argument) returnExpressions.push(node.argument);
			return;
		}
		readChildNodes(node).forEach(visitNode);
	}
}
function isDomJsxRootElement(node) {
	const openingElementName = node.openingElement.name;
	return openingElementName.type === "JSXIdentifier" && /^[a-z]/u.test(openingElementName.name);
}
function readRootBranches(expression) {
	const unwrappedExpression = unwrapExpression(expression);
	if (unwrappedExpression.type === "ConditionalExpression") return [...readRootBranches(unwrappedExpression.consequent), ...readRootBranches(unwrappedExpression.alternate)];
	if (unwrappedExpression.type === "LogicalExpression" && unwrappedExpression.operator === "&&") return readRootBranches(unwrappedExpression.right);
	if (isNullLiteral(unwrappedExpression)) return [{
		kind: "null",
		node: unwrappedExpression,
		testIdEntries: []
	}];
	if (unwrappedExpression.type === "JSXFragment") return [{
		kind: "fragment",
		node: unwrappedExpression,
		testIdEntries: []
	}];
	if (unwrappedExpression.type === "JSXElement") return [{
		kind: "jsx",
		isDomElement: isDomJsxRootElement(unwrappedExpression),
		node: unwrappedExpression,
		testIdEntries: readJsxAttributeTestIdEntries(unwrappedExpression.openingElement.attributes)
	}];
	return [{
		kind: "other",
		node: unwrappedExpression,
		testIdEntries: [],
		summary: summarizeNode(unwrappedExpression)
	}];
}
function readComponentTestIdEntries(componentDefinition) {
	const componentBody = componentDefinition.kind === "class" ? readClassRenderBody(componentDefinition.node) : componentDefinition.node.body;
	if (!componentBody || componentBody.type !== "BlockStatement") return [];
	return readTestIdEntriesFromNode(componentBody, componentBody);
}
function readClassRenderBody(classDeclaration) {
	return classDeclaration.body.body.find(isRenderMethodDefinition)?.value.body ?? null;
}
function readTestIdEntriesFromNode(rootNode, boundaryNode) {
	const testIdEntries = [];
	visitNode(rootNode);
	return testIdEntries;
	function visitNode(node) {
		if (!node) return;
		if (node !== boundaryNode && isNestedFunctionNode(node)) return;
		if (node !== boundaryNode && isNestedClassNode(node)) return;
		if (node.type === "JSXElement") {
			testIdEntries.push(...readJsxAttributeTestIdEntries(node.openingElement.attributes));
			node.children.forEach((childNode) => {
				if (isAstNode(childNode)) visitNode(childNode);
			});
			return;
		}
		readChildNodes(node).forEach(visitNode);
	}
}
function readJsxAttributeTestIdEntries(attributesNode) {
	return attributesNode.filter((attribute) => {
		return attribute.type === "JSXAttribute" && isTestIdAttributeName(readJsxAttributeName(attribute.name));
	}).map((attribute) => ({
		node: attribute,
		candidates: readTestIdCandidatesFromJsxAttribute(attribute)
	}));
}
function readTestIdCandidatesFromJsxAttribute(attribute) {
	const initializer = attribute.value;
	if (!initializer) return [];
	if (initializer.type === "Literal" && typeof initializer.value === "string") return [initializer.value];
	if (initializer.type !== "JSXExpressionContainer" || initializer.expression.type === "JSXEmptyExpression") return [];
	return readExpressionStringCandidates(initializer.expression);
}
function readExpressionStringCandidates(expression) {
	const unwrappedExpression = unwrapExpression(expression);
	if (unwrappedExpression.type === "Literal") return typeof unwrappedExpression.value === "string" ? [unwrappedExpression.value] : [];
	if (unwrappedExpression.type === "TemplateLiteral") {
		if (unwrappedExpression.expressions.length !== 0 || unwrappedExpression.quasis.length !== 1) return [];
		const cookedValue = unwrappedExpression.quasis[0]?.value.cooked;
		return typeof cookedValue === "string" ? [cookedValue] : [];
	}
	if (unwrappedExpression.type === "ConditionalExpression") return [...readExpressionStringCandidates(unwrappedExpression.consequent), ...readExpressionStringCandidates(unwrappedExpression.alternate)];
	return [];
}
function reportInvalidExportedRoot(context, componentName, rootBranch) {
	if (rootBranch.kind === "null") return;
	if (rootBranch.kind === "fragment") {
		context.report({
			node: rootBranch.node,
			messageId: "exportedFragmentRoot",
			data: { componentName }
		});
		return;
	}
	if (rootBranch.kind === "other") {
		context.report({
			node: rootBranch.node,
			messageId: "exportedOtherRoot",
			data: {
				componentName,
				summary: rootBranch.summary
			}
		});
		return;
	}
	if (!rootBranch.isDomElement) return;
	if (rootBranch.testIdEntries.some((testIdEntry) => {
		return testIdEntry.candidates.some((candidate) => candidate === componentName);
	})) return;
	context.report({
		node: rootBranch.node.openingElement,
		messageId: "missingExportedRootTestId",
		data: { componentName }
	});
}
function reportInvalidLocalRoot(context, componentName, rootBranch) {
	if (rootBranch.kind === "null" || rootBranch.testIdEntries.length === 0) return;
	rootBranch.testIdEntries.forEach((testIdEntry) => {
		testIdEntry.candidates.forEach((candidate) => {
			if (candidate === componentName) return;
			context.report({
				node: testIdEntry.node,
				messageId: "invalidLocalRootTestId",
				data: {
					componentName,
					candidate
				}
			});
		});
	});
}
function isValidChildTestId(value, componentName) {
	return new RegExp(`^${componentName}--[a-z0-9]+(?:-[a-z0-9]+)*$`, "u").test(value);
}
function summarizeNode(node) {
	return node.type.replace(/Expression$/u, " expression").toLowerCase();
}
// src/oxlint/rules/no-non-running-tests.ts
const TEST_FUNCTION_NAMES = /* @__PURE__ */ new Set([
	"describe",
	"it",
	"test"
]);
const BLOCKED_TEST_MODIFIERS = /* @__PURE__ */ new Set([
	"if",
	"skipIf",
	"todo",
	"todoIf"
]);
function readCalleeMember(node) {
	if (node.type !== "MemberExpression" || node.computed || node.object.type !== "Identifier" || node.property.type !== "Identifier") return null;
	return {
		objectName: node.object.name,
		propertyName: node.property.name
	};
}
const noNonRunningTestsRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Ban non-running test modifiers that suppress or gate test execution",
			guidance: "Keep every committed test runnable by default. Remove `.skip`, conditional gating, and other non-running test modifiers."
		},
		schema: [],
		messages: { forbiddenModifier: "Remove \"{{ fullName }}\". Committed tests must always run, so use plain describe(...), it(...), or test(...) instead of gated, skipped, or todo variants." }
	},
	create(context) {
		if (!isTestFile(context.filename)) return {};
		return { CallExpression(node) {
			const calleeMember = readCalleeMember(node.callee);
			if (!calleeMember) return;
			if (!TEST_FUNCTION_NAMES.has(calleeMember.objectName)) return;
			if (!BLOCKED_TEST_MODIFIERS.has(calleeMember.propertyName)) return;
			context.report({
				node,
				messageId: "forbiddenModifier",
				data: { fullName: `${calleeMember.objectName}.${calleeMember.propertyName}` }
			});
		} };
	}
};
// src/oxlint/rules/no-conditional-logic-in-tests.ts
const noConditionalLogicInTestsRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Ban conditional control flow inside committed test files",
			guidance: "Write tests as straight-line assertions. Replace branching with explicit fixtures, separate test cases, or `assert()`-based narrowing that always executes."
		},
		schema: [],
		messages: { forbiddenConditionalLogic: "Remove this {{ conditionalKind }} from the test. Committed tests must execute assertions deterministically, so use assert(...) for narrowing or failure instead of branching test control flow." }
	},
	create(context) {
		if (!isTestFile(context.filename)) return {};
		return {
			ConditionalExpression(node) {
				context.report({
					node,
					messageId: "forbiddenConditionalLogic",
					data: { conditionalKind: "ternary expression" }
				});
			},
			IfStatement(node) {
				context.report({
					node,
					messageId: "forbiddenConditionalLogic",
					data: { conditionalKind: "\"if\" statement" }
				});
			},
			SwitchStatement(node) {
				context.report({
					node,
					messageId: "forbiddenConditionalLogic",
					data: { conditionalKind: "\"switch\" statement" }
				});
			}
		};
	}
};
// src/oxlint/rules/no-throw-in-tests.ts
const noThrowInTestsRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Ban \"throw new Error(...)\" inside committed test files",
			guidance: "Assert failures with matchers and helpers instead of throwing manually. Remove direct `throw` statements from committed tests."
		},
		schema: [],
		messages: { forbiddenThrowNewError: "Remove this \"throw new Error(...)\" from the test. Use assert(...) or assert.fail(...) from \"node:assert\" so failures stay explicit and deterministic." }
	},
	create(context) {
		if (!isTestFile(context.filename)) return {};
		return { ThrowStatement(node) {
			if (node.argument?.type !== "NewExpression") return;
			if (node.argument.callee.type !== "Identifier" || node.argument.callee.name !== "Error") return;
			context.report({
				node,
				messageId: "forbiddenThrowNewError"
			});
		} };
	}
};
// src/oxlint/rules/require-template-indent.ts
function readIndent(line) {
	const indentMatch = line.match(/^[ \t]*/u);
	return indentMatch ? indentMatch[0] : "";
}
function readIndentSize(line) {
	return readIndent(line).length;
}
function readMinimumContentIndent(content) {
	const contentLines = content.split("\n");
	let minimumIndent = Number.POSITIVE_INFINITY;
	for (const contentLine of contentLines) {
		if (contentLine.trim().length === 0) continue;
		minimumIndent = Math.min(minimumIndent, readIndentSize(contentLine));
	}
	return Number.isFinite(minimumIndent) ? minimumIndent : 0;
}
function readTemplateContent(sourceText, node) {
	return sourceText.slice(node.range[0] + 1, node.range[1] - 1);
}
function startsWithNewline(templateContent) {
	return templateContent.startsWith("\n");
}
function hasNonEmptyContent(templateContent) {
	return templateContent.replace(/^\n/u, "").trim().length > 0;
}
function readFixedTemplateContent(templateContent, indentPrefix) {
	return `\n${templateContent.replace(/^\n/u, "").split("\n").map((contentLine) => {
		if (contentLine.trim().length === 0) return contentLine;
		return `${indentPrefix}${contentLine}`;
	}).join("\n")}`;
}
function readTemplateIndentFix(fixer, node, templateContent, indentPrefix) {
	const fixedTemplateContent = readFixedTemplateContent(templateContent, indentPrefix);
	return fixer.replaceTextRange([node.range[0] + 1, node.range[1] - 1], fixedTemplateContent);
}
const requireTemplateIndentRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require multiline template literals to keep their content indented with the surrounding code",
			guidance: "Indent multiline template literal content to match the surrounding code. Normalize indentation explicitly when the resulting string must be left-aligned."
		},
		schema: [],
		fixable: "code",
		messages: { badIndent: "Indent this multiline template literal to match the surrounding code. Normalize indentation in code instead of relying on under-indented source text." }
	},
	create(context) {
		const sourceCode = context.getSourceCode?.() ?? context.sourceCode;
		const sourceText = sourceCode.getText();
		return { TemplateLiteral(node) {
			const templateContent = readTemplateContent(sourceText, node);
			if (!startsWithNewline(templateContent) || !hasNonEmptyContent(templateContent)) return;
			const startLine = node.loc?.start.line;
			if (!startLine) return;
			const sourceLine = sourceCode.getLines()[startLine - 1];
			if (!sourceLine) return;
			const lineIndent = readIndentSize(sourceLine);
			const contentIndent = readMinimumContentIndent(templateContent.replace(/^\n/u, ""));
			if (contentIndent >= lineIndent) return;
			const indentPrefix = readIndent(sourceLine).slice(0, lineIndent - contentIndent);
			context.report({
				node,
				messageId: "badIndent",
				fix(fixer) {
					return readTemplateIndentFix(fixer, node, templateContent, indentPrefix);
				}
			});
		} };
	}
};
// src/oxlint/rules/no-module-mocking.ts
function readCalleePath(node) {
	if (node.type === "Identifier") return [node.name];
	if (node.type !== "MemberExpression" || node.computed || node.property.type !== "Identifier") return null;
	if (node.object.type !== "Identifier" && node.object.type !== "MemberExpression") return null;
	const objectPath = readCalleePath(node.object);
	if (!objectPath) return null;
	return [...objectPath, node.property.name];
}
function hasPathSuffix(path, suffix) {
	if (path.length < suffix.length) return false;
	return suffix.every((segment, index) => path[path.length - suffix.length + index] === segment);
}
const MODULE_MOCKING_SUFFIXES = [
	["jest", "mock"],
	["jest", "doMock"],
	["jest", "setMock"],
	["jest", "createMockFromModule"],
	["jest", "enableAutomock"],
	["jest", "unstable_mockModule"],
	["vi", "mock"],
	["vi", "doMock"],
	["vi", "importMock"],
	["mock", "module"]
];
const noModuleMockingRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow module-mocking APIs across common test interfaces; use dependency injection instead",
			guidance: "Do not mock whole modules. Inject dependencies or pass collaborators explicitly so tests exercise real module wiring."
		},
		schema: [],
		messages: { noModuleMocking: "Remove \"{{ fullName }}\". Pass collaborators into the unit under test and stub those injected dependencies in the test instead of mocking the whole module." }
	},
	create(context) {
		return { CallExpression(node) {
			const calleePath = readCalleePath(node.callee);
			if (!calleePath) return;
			if (!MODULE_MOCKING_SUFFIXES.some((suffix) => hasPathSuffix(calleePath, suffix))) return;
			context.report({
				node,
				messageId: "noModuleMocking",
				data: { fullName: calleePath.join(".") }
			});
		} };
	}
};
// src/oxlint/rules/no-test-file-exports.ts
const TEST_FILE_NAME_PATTERN = /\.test\.tsx?$/u;
const noTestFileExportsRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Ban exports from .test.ts and .test.tsx files",
			guidance: "Treat `.test.ts` and `.test.tsx` files as private test leaves. Remove exports and move shared helpers into non-test support modules."
		},
		schema: [],
		messages: { unexpectedTestExport: "Remove this export from the test file. Move shared test code into helpers.ts, fixtures.ts, or fixtures/ instead." }
	},
	create(context) {
		if (!TEST_FILE_NAME_PATTERN.test(getBaseName(context.filename))) return {};
		return {
			ExportAllDeclaration(node) {
				context.report({
					node,
					messageId: "unexpectedTestExport"
				});
			},
			ExportDefaultDeclaration(node) {
				context.report({
					node,
					messageId: "unexpectedTestExport"
				});
			},
			ExportNamedDeclaration(node) {
				context.report({
					node,
					messageId: "unexpectedTestExport"
				});
			},
			TSExportAssignment(node) {
				context.report({
					node,
					messageId: "unexpectedTestExport"
				});
			}
		};
	}
};
// src/oxlint/rules/no-imports-from-tests-directory.ts
function readStringLiteralValue(node) {
	if (node?.type === "Literal" && typeof node.value === "string") return node.value;
	if (node?.type === "TemplateLiteral" && node.expressions.length === 0) return node.quasis[0]?.value.cooked ?? node.quasis[0]?.value.raw ?? null;
	return null;
}
function reportUnexpectedTestsDirectoryImport(context, node, importPath) {
	context.report({
		node,
		messageId: "unexpectedTestsDirectoryImport",
		data: { importPath }
	});
}
const noImportsFromTestsDirectoryRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow files outside \"__tests__\" from importing, requiring, or re-exporting modules from a \"__tests__\" directory",
			guidance: "Keep runtime code out of `__tests__` imports. Move reusable code to owned runtime modules and import it from there."
		},
		schema: [],
		messages: { unexpectedTestsDirectoryImport: "Remove this dependency on \"{{ importPath }}\". Files outside \"__tests__\" must not import, require, or re-export modules from a \"__tests__\" directory." }
	},
	create(context) {
		if (isInTestsDirectory(context.filename)) return {};
		return {
			ImportDeclaration(node) {
				const importPath = readStringLiteralValue(node.source);
				if (!importPath || !isTestsDirectoryPath(importPath)) return;
				reportUnexpectedTestsDirectoryImport(context, node.source, importPath);
			},
			ExportNamedDeclaration(node) {
				const source = node.source;
				const importPath = readStringLiteralValue(source);
				if (!source || !importPath || !isTestsDirectoryPath(importPath)) return;
				reportUnexpectedTestsDirectoryImport(context, source, importPath);
			},
			ExportAllDeclaration(node) {
				const importPath = readStringLiteralValue(node.source);
				if (!importPath || !isTestsDirectoryPath(importPath)) return;
				reportUnexpectedTestsDirectoryImport(context, node.source, importPath);
			},
			ImportExpression(node) {
				const importPath = readStringLiteralValue(node.source);
				if (!importPath || !isTestsDirectoryPath(importPath)) return;
				reportUnexpectedTestsDirectoryImport(context, node.source, importPath);
			},
			CallExpression(node) {
				if (node.callee.type !== "Identifier" || node.callee.name !== "require") return;
				const firstArgument = node.arguments[0];
				if (!firstArgument || firstArgument.type === "SpreadElement") return;
				const importPath = readStringLiteralValue(firstArgument);
				if (!importPath || !isTestsDirectoryPath(importPath)) return;
				reportUnexpectedTestsDirectoryImport(context, firstArgument, importPath);
			},
			TSImportEqualsDeclaration(node) {
				if (node.moduleReference.type !== "TSExternalModuleReference") return;
				const importPath = readStringLiteralValue(node.moduleReference.expression);
				if (!importPath || !isTestsDirectoryPath(importPath)) return;
				reportUnexpectedTestsDirectoryImport(context, node.moduleReference.expression, importPath);
			}
		};
	}
};
// src/oxlint/rules/index-file-contract.ts
function isIndexModuleFile(filename) {
	const baseName = getBaseName(filename);
	return baseName === "index.ts" || baseName === "index.tsx";
}
function isIndexTsxFile(filename) {
	return getBaseName(filename) === "index.tsx";
}
function isAllowedIndexReExport(node) {
	return node.type === "ExportAllDeclaration" || node.type === "ExportNamedDeclaration" && node.source !== null && node.declaration === null;
}
function readIndexBarrelBaseName(filename) {
	return getBaseName(filename);
}
function readIndexRenameSuffix(filename) {
	return isIndexTsxFile(filename) ? " Then rename this file to \"index.ts\"." : "";
}
function readUnexpectedMessageId(node) {
	if (node.type === "ExportNamedDeclaration" || node.type === "ExportDefaultDeclaration" || node.type === "TSExportAssignment") return "unexpectedIndexExport";
	return "unexpectedIndexStatement";
}
function readVariableDeclarationReportNode(node) {
	const firstDeclarator = node.declarations[0];
	return firstDeclarator?.id.type === "Identifier" ? firstDeclarator.id : node;
}
function readDeclarationStatementReportNode(statement) {
	if (statement.type === "FunctionDeclaration" || statement.type === "ClassDeclaration" || statement.type === "TSEnumDeclaration" || statement.type === "TSInterfaceDeclaration" || statement.type === "TSTypeAliasDeclaration") return statement.id ?? statement;
	if (statement.type === "VariableDeclaration") return readVariableDeclarationReportNode(statement);
	return null;
}
function readExportDefaultReportNode(node) {
	if (node.declaration.type === "Identifier") return node.declaration;
	if (node.declaration.type === "FunctionDeclaration" || node.declaration.type === "ClassDeclaration" || node.declaration.type === "TSEnumDeclaration" || node.declaration.type === "TSInterfaceDeclaration" || node.declaration.type === "TSTypeAliasDeclaration") return node.declaration.id ?? node.declaration;
	if (node.declaration.type === "VariableDeclaration") return readVariableDeclarationReportNode(node.declaration);
	return node;
}
function readIndexViolationReportNode(statement) {
	if (statement.type === "ExportNamedDeclaration") {
		if (statement.declaration) {
			if (statement.declaration.type === "FunctionDeclaration" || statement.declaration.type === "ClassDeclaration" || statement.declaration.type === "TSEnumDeclaration" || statement.declaration.type === "TSInterfaceDeclaration" || statement.declaration.type === "TSTypeAliasDeclaration") return statement.declaration.id ?? statement.declaration;
			if (statement.declaration.type === "VariableDeclaration") return readVariableDeclarationReportNode(statement.declaration);
		}
		const firstSpecifier = statement.specifiers[0];
		if (!firstSpecifier) return statement;
		return firstSpecifier.exported.type === "Identifier" ? firstSpecifier.exported : firstSpecifier;
	}
	if (statement.type === "ExportDefaultDeclaration") return readExportDefaultReportNode(statement);
	return readDeclarationStatementReportNode(statement) ?? statement;
}
const indexFileContractRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require \"index.ts\" files to contain re-exports only and forbid \"index.tsx\" barrels",
			guidance: "Use `index.ts` only as a boundary barrel. Re-export the owned public surface and do not place unrelated implementation logic there."
		},
		schema: [],
		messages: {
			unexpectedIndexTsxFilename: "Rename this file to \"index.ts\".",
			unexpectedIndexExport: "Remove this local export from the index barrel. \"{{ barrelBaseName }}\" must not define symbols; move the definition into another module and re-export it from here instead{{ renameSuffix }}",
			unexpectedIndexStatement: "Remove this statement from the index barrel. \"{{ barrelBaseName }}\" may contain re-export statements only{{ renameSuffix }}"
		}
	},
	create(context) {
		if (!isIndexModuleFile(context.filename)) return {};
		return { Program(node) {
			if (isIndexTsxFile(context.filename)) context.report({
				node: readProgramReportNode(node),
				messageId: "unexpectedIndexTsxFilename"
			});
			const reportData = {
				barrelBaseName: readIndexBarrelBaseName(context.filename),
				renameSuffix: readIndexRenameSuffix(context.filename)
			};
			node.body.forEach((statement) => {
				if (isAllowedIndexReExport(statement)) return;
				context.report({
					node: readIndexViolationReportNode(statement),
					messageId: readUnexpectedMessageId(statement),
					data: reportData
				});
			});
		} };
	}
};
// src/oxlint/rules/no-type-imports-from-constants.ts
function isTypeQueryRoot(identifier) {
	let node = identifier;
	while (node.parent?.type === "TSQualifiedName" && node.parent.left === node) node = node.parent;
	return node.parent?.type === "TSTypeQuery" && node.parent.exprName === node;
}
function isExclusiveValueQueryImport(specifier, context) {
	if (specifier.type !== "ImportSpecifier") return false;
	const [variable] = context.sourceCode.getDeclaredVariables(specifier);
	return variable !== void 0 && variable.defs.length === 1 && variable.defs[0]?.node === specifier && variable.references.length > 0 && variable.references.every((reference) => reference.resolved === variable && isTypeQueryRoot(reference.identifier));
}
function isTypeImportSpecifier(specifier, importDeclaration) {
	return importDeclaration.importKind === "type" || specifier.type === "ImportSpecifier" && specifier.importKind === "type";
}
const noTypeImportsFromConstantsRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Allow erased named imports from \"constants\" only for exclusive typeof value queries",
			guidance: "Keep `constants.ts` value-only and import declared types from their owning type modules. Named `import type` bindings from constants are allowed when every resolved reference is a `typeof` value query; run TypeScript checking to verify the imported export is a value."
		},
		schema: [],
		messages: {
			unexpectedInlineTypeImport: "Use a named erased import for typeof queries of runtime constants. Import declared types from their owning types module.",
			unexpectedTypeImport: "Import declared types from their owning types module. Use an erased named import from constants only when every reference is a typeof value query."
		}
	},
	create(context) {
		return {
			ImportDeclaration(node) {
				const importPath = readLiteralStringValue(node.source);
				if (!importPath || !hasBaseName(importPath, "constants")) return;
				node.specifiers.forEach((specifier) => {
					if (!isTypeImportSpecifier(specifier, node) || isExclusiveValueQueryImport(specifier, context)) return;
					context.report({
						node: specifier,
						messageId: "unexpectedTypeImport"
					});
				});
			},
			TSImportType(node) {
				const importPath = readLiteralStringValue(node.source);
				if (!importPath || !hasBaseName(importPath, "constants")) return;
				context.report({
					node,
					messageId: "unexpectedInlineTypeImport"
				});
			}
		};
	}
};
// src/oxlint/rules/no-type-exports-from-constants.ts
function readExportedSpecifierName$6(specifier) {
	if (specifier.exported.type === "Identifier") return specifier.exported.name;
	return String(specifier.exported.value);
}
function isTypeExportSpecifier(specifier, exportDeclaration) {
	return exportDeclaration.exportKind === "type" || specifier.exportKind === "type";
}
const noTypeExportsFromConstantsRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow exporting type-only API from files whose filename is \"constants\"",
			guidance: "Export values only from `constants.ts`. Move types and interfaces to owned type modules instead of leaking them through constants files."
		},
		schema: [],
		messages: {
			unexpectedTypeExport: "Move exported type \"{{ name }}\" out of this \"constants\" file and into a sibling \"types.ts\" module. \"constants.ts\" must export runtime values only.",
			unexpectedTypeExportAll: "Do not re-export types from \"{{ exportPath }}\" through a \"constants\" file. Re-export them from a sibling \"types.ts\" module instead."
		}
	},
	create(context) {
		if (!hasBaseName(context.filename, "constants")) return {};
		return {
			ExportAllDeclaration(node) {
				if (node.exportKind !== "type") return;
				context.report({
					node,
					messageId: "unexpectedTypeExportAll",
					data: { exportPath: readLiteralStringValue(node.source) ?? "this module" }
				});
			},
			ExportNamedDeclaration(node) {
				if (node.declaration) {
					if (node.exportKind !== "type") return;
					const exportNames = readDeclarationIdentifierNames(node.declaration);
					if (exportNames.length === 0) {
						context.report({
							node: node.declaration,
							messageId: "unexpectedTypeExport",
							data: { name: "this binding" }
						});
						return;
					}
					exportNames.forEach((name) => {
						context.report({
							node: node.declaration,
							messageId: "unexpectedTypeExport",
							data: { name }
						});
					});
					return;
				}
				node.specifiers.forEach((specifier) => {
					if (!isTypeExportSpecifier(specifier, node)) return;
					context.report({
						node: specifier,
						messageId: "unexpectedTypeExport",
						data: { name: readExportedSpecifierName$6(specifier) }
					});
				});
			}
		};
	}
};
// src/oxlint/rules/no-value-exports-from-types.ts
function readExportedSpecifierName$5(specifier) {
	if (specifier.exported.type === "Identifier") return specifier.exported.name;
	return String(specifier.exported.value);
}
function isTypeOnlyExportSpecifier$5(specifier, exportDeclaration) {
	return exportDeclaration.exportKind === "type" || specifier.exportKind === "type";
}
const noValueExportsFromTypesRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow value exports from files whose filename is \"types\"",
			guidance: "Keep `types.ts` type-only. Move values, functions, and runtime objects to owned implementation modules."
		},
		schema: [],
		messages: {
			unexpectedDefaultExport: "Remove this default export from the \"types\" file. \"types.ts\" may export types only.",
			unexpectedExportAssignment: "Remove this runtime export assignment from the \"types\" file. \"types.ts\" may export types only.",
			unexpectedValueExport: "Move exported value \"{{ name }}\" out of this \"types\" file. \"types.ts\" may export types only; put runtime values in \"constants.ts\" or another implementation module instead.",
			unexpectedValueExportAll: "Do not re-export runtime values from \"{{ exportPath }}\" through a \"types\" file. Re-export them from \"constants.ts\" or another implementation module instead."
		}
	},
	create(context) {
		if (!hasBaseName(context.filename, "types")) return {};
		return {
			ExportAllDeclaration(node) {
				if (node.exportKind === "type") return;
				context.report({
					node,
					messageId: "unexpectedValueExportAll",
					data: { exportPath: readLiteralStringValue(node.source) ?? "this module" }
				});
			},
			ExportDefaultDeclaration(node) {
				context.report({
					node,
					messageId: "unexpectedDefaultExport"
				});
			},
			ExportNamedDeclaration(node) {
				if (node.declaration) {
					if (isTypeDeclaration(node.declaration)) return;
					const exportNames = readDeclarationIdentifierNames(node.declaration);
					if (exportNames.length === 0) {
						context.report({
							node: node.declaration,
							messageId: "unexpectedValueExport",
							data: { name: "this binding" }
						});
						return;
					}
					exportNames.forEach((name) => {
						context.report({
							node: node.declaration,
							messageId: "unexpectedValueExport",
							data: { name }
						});
					});
					return;
				}
				node.specifiers.forEach((specifier) => {
					if (isTypeOnlyExportSpecifier$5(specifier, node)) return;
					context.report({
						node: specifier,
						messageId: "unexpectedValueExport",
						data: { name: readExportedSpecifierName$5(specifier) }
					});
				});
			},
			TSExportAssignment(node) {
				context.report({
					node,
					messageId: "unexpectedExportAssignment"
				});
			}
		};
	}
};
// src/oxlint/rules/interface-naming-convention.ts
function isExternallyOwnedAmbientInterface(node) {
	if (node.declare === true && node.parent?.type !== "ExportNamedDeclaration") return true;
	let current = node.parent;
	while (current) {
		if (current.type === "TSModuleDeclaration") {
			if (current.declare === true || current.kind === "global" || current.id?.type === "Literal") return true;
		}
		const parentNode = Reflect.get(current, "parent");
		current = isAstNode(parentNode) ? parentNode : void 0;
	}
	return false;
}
function isValidInterfaceName(name) {
	if (!name.startsWith("I")) return false;
	const interfaceBaseName = name.slice(1);
	return interfaceBaseName.length > 0 && isPascalCase(interfaceBaseName);
}
const interfaceNamingConventionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Enforce repository-owned interface names to use the \"I\" prefix followed by PascalCase",
			guidance: "Prefix repository-owned interfaces with `I` and use PascalCase after the prefix. Rename nonconforming interfaces instead of weakening the contract."
		},
		schema: [],
		messages: { unexpectedInterfaceName: "Rename interface \"{{ name }}\" to match \"I[A-Z][A-Za-z0-9]*\". Repository-owned interfaces must start with \"I\" and use PascalCase after the prefix." }
	},
	create(context) {
		return { TSInterfaceDeclaration(node) {
			if (isExternallyOwnedAmbientInterface(node)) return;
			const interfaceName = node.id?.name;
			if (!interfaceName || isValidInterfaceName(interfaceName)) return;
			context.report({
				node: node.id ?? node,
				messageId: "unexpectedInterfaceName",
				data: { name: interfaceName }
			});
		} };
	}
};
// src/oxlint/rules/no-i-prefixed-type-aliases.ts
function readSuggestedTypeAliasName(typeAliasName) {
	return typeAliasName.slice(1);
}
function hasBlockedTypeAliasPrefix(typeAliasName) {
	return /^I[A-Z]/u.test(typeAliasName);
}
const noIPrefixedTypeAliasesRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow repository-owned type alias names that start with an \"I\" followed by another capital letter",
			guidance: "Reserve the `I` prefix for interfaces only. Rename `type` aliases to semantic names without `I[A-Z]`."
		},
		schema: [],
		messages: { unexpectedTypeAliasName: "Rename type alias \"{{ name }}\" to remove the \"I\" prefix, for example \"{{ suggestedName }}\". Repository-owned type aliases must not use the interface-style \"I[A-Z]\" prefix." }
	},
	create(context) {
		return { TSTypeAliasDeclaration(node) {
			const typeAliasName = node.id.name;
			if (!hasBlockedTypeAliasPrefix(typeAliasName)) return;
			context.report({
				node: node.id,
				messageId: "unexpectedTypeAliasName",
				data: {
					name: typeAliasName,
					suggestedName: readSuggestedTypeAliasName(typeAliasName)
				}
			});
		} };
	}
};
// src/oxlint/rules/no-inline-type-expressions.ts
const INLINE_TYPE_LABEL_BY_NODE_TYPE = {
	TSConditionalType: "conditional type expression",
	TSConstructorType: "constructor-signature type expression",
	TSFunctionType: "function-signature type expression",
	TSIntersectionType: "intersection type expression",
	TSMappedType: "mapped type expression",
	TSTupleType: "tuple type expression",
	TSTypeLiteral: "object-literal type expression",
	TSUnionType: "union type expression"
};
function isInlineTypeExpressionNode(node) {
	return node?.type === "TSConditionalType" || node?.type === "TSConstructorType" || node?.type === "TSFunctionType" || node?.type === "TSIntersectionType" || node?.type === "TSMappedType" || node?.type === "TSTupleType" || node?.type === "TSTypeLiteral" || node?.type === "TSUnionType";
}
function isNullishTypeNode(node) {
	return node?.type === "TSNullKeyword" || node?.type === "TSUndefinedKeyword";
}
function isAllowedNullableUnionType(node) {
	if (node?.type !== "TSUnionType") return false;
	let nonNullishTypeCount = 0;
	let hasNullishType = false;
	for (const memberType of node.types) {
		if (isNullishTypeNode(memberType)) {
			hasNullishType = true;
			continue;
		}
		nonNullishTypeCount += 1;
		if (nonNullishTypeCount > 1) return false;
	}
	return hasNullishType && nonNullishTypeCount === 1;
}
function readParentNode$1(node) {
	const parentNode = Reflect.get(node, "parent");
	return isAstNode(parentNode) ? parentNode : void 0;
}
function isInsideAllowedTypeDeclaration(node) {
	let current = readParentNode$1(node);
	while (current) {
		if (isTypeDeclaration(current)) return true;
		current = readParentNode$1(current);
	}
	return false;
}
function hasInlineTypeExpressionAncestor(node) {
	let current = readParentNode$1(node);
	while (current) {
		if (isTypeDeclaration(current)) return false;
		if (isInlineTypeExpressionNode(current)) {
			if (isAllowedNullableUnionType(current)) {
				current = readParentNode$1(current);
				continue;
			}
			return true;
		}
		current = readParentNode$1(current);
	}
	return false;
}
function reportUnexpectedInlineTypeExpression(context, node) {
	if (isInsideAllowedTypeDeclaration(node) || hasInlineTypeExpressionAncestor(node) || isAllowedNullableUnionType(node)) return;
	context.report({
		node,
		messageId: "unexpectedInlineTypeExpression",
		data: { kind: INLINE_TYPE_LABEL_BY_NODE_TYPE[node.type] }
	});
}
const noInlineTypeExpressionsRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow inline type expressions outside type declarations; require named type declarations or inference instead, except for nullable or undefinable wrappers around a single existing type",
			guidance: "Do not write inline structural type expressions at the use site. Reuse a named type, extract one, or rely on inference."
		},
		schema: [],
		messages: { unexpectedInlineTypeExpression: "Do not define an inline {{ kind }} here. Reuse a named type, extract one, or remove the annotation if inference already carries the contract." }
	},
	create(context) {
		return {
			TSConditionalType(node) {
				reportUnexpectedInlineTypeExpression(context, node);
			},
			TSConstructorType(node) {
				reportUnexpectedInlineTypeExpression(context, node);
			},
			TSFunctionType(node) {
				reportUnexpectedInlineTypeExpression(context, node);
			},
			TSIntersectionType(node) {
				reportUnexpectedInlineTypeExpression(context, node);
			},
			TSMappedType(node) {
				reportUnexpectedInlineTypeExpression(context, node);
			},
			TSTupleType(node) {
				reportUnexpectedInlineTypeExpression(context, node);
			},
			TSTypeLiteral(node) {
				reportUnexpectedInlineTypeExpression(context, node);
			},
			TSUnionType(node) {
				reportUnexpectedInlineTypeExpression(context, node);
			}
		};
	}
};
// src/oxlint/rules/no-inline-type-imports.ts
const noInlineTypeImportsRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow inline type imports, preferring explicit top-level type imports.",
			guidance: "Hoist type imports to explicit top-level `import type` declarations. Do not hide imported types inside inline `import()` expressions."
		},
		schema: [],
		messages: { noInlineTypeImport: "Do not use inline type imports (`import('{{ importPath }}')`). Use an explicit top-level type import instead." }
	},
	create(context) {
		return { TSImportType(node) {
			if (node.parent?.type === "TSTypeQuery") return;
			const importPath = readLiteralStringValue(node.source) || "...";
			context.report({
				node,
				messageId: "noInlineTypeImport",
				data: { importPath }
			});
		} };
	}
};
// src/oxlint/rules/no-direct-interface-to-type-assignment.ts
function isInterfaceName(name) {
	return /^I[A-Z]/u.test(name);
}
const noDirectInterfaceToTypeAssignmentRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow assigning interfaces directly to type aliases",
			guidance: "Do not alias an interface directly with `type Alias = Interface`. Reuse the interface name or define a real type shape with its own purpose."
		},
		schema: [],
		messages: { unexpectedDirectInterfaceAssignment: "Remove this useless passthrough type alias. Assigning an interface directly to a type alias provides no type-level benefit and adds unnecessary indirection." }
	},
	create(context) {
		return { TSTypeAliasDeclaration(node) {
			if (node.typeAnnotation.type !== "TSTypeReference") return;
			if (node.typeAnnotation.typeName.type !== "Identifier") return;
			const referencedName = node.typeAnnotation.typeName.name;
			if (isInterfaceName(referencedName)) context.report({
				node: node.id,
				messageId: "unexpectedDirectInterfaceAssignment"
			});
		} };
	}
};
// src/oxlint/rules/no-trivial-forwarding-function.ts
function readParentNode(node) {
	const parentNode = Reflect.get(node, "parent");
	return isAstNode(parentNode) ? parentNode : void 0;
}
function readReportNode$1(node) {
	if (node.type === "FunctionDeclaration" && node.id) return node.id;
	const parentNode = readParentNode(node);
	if (parentNode?.type === "VariableDeclarator" && parentNode.id.type === "Identifier") return parentNode.id;
	return node;
}
function readFunctionName(node) {
	if (node.type === "FunctionDeclaration" && node.id) return node.id.name;
	const parentNode = readParentNode(node);
	if (parentNode?.type === "VariableDeclarator" && parentNode.id.type === "Identifier") return parentNode.id.name;
	return null;
}
function isSupportedFunctionNode(node) {
	if (node.type === "FunctionDeclaration") return true;
	const parentNode = readParentNode(node);
	return parentNode?.type === "VariableDeclarator" || parentNode?.type === "ExportDefaultDeclaration";
}
function readReturnedExpression(node) {
	if (node.body.type !== "BlockStatement") return node.body;
	if (node.body.body.length !== 1) return null;
	const onlyStatement = node.body.body[0];
	if (onlyStatement?.type !== "ReturnStatement" || onlyStatement.argument === null) return null;
	return onlyStatement.argument;
}
function readForwardedParameterName(parameter) {
	if (parameter.type === "Identifier") return parameter.name;
	if (parameter.type === "RestElement" && parameter.argument.type === "Identifier") return parameter.argument.name;
	return null;
}
function readForwardedParameterNames(node) {
	const parameterNames = [];
	for (const parameter of node.params) {
		const parameterName = readForwardedParameterName(parameter);
		if (parameterName === null) return null;
		parameterNames.push(parameterName);
	}
	return parameterNames;
}
function unwrapChainExpression(node) {
	return node.type === "ChainExpression" ? node.expression : node;
}
function readIdentifierWords(identifierName) {
	return identifierName.replaceAll(/([a-z0-9])([A-Z])/gu, "$1 $2").replaceAll(/[_-]+/gu, " ").toLowerCase().split(/\s+/u).filter((word) => word.length > 0);
}
function isLiteralPropertyKey(node) {
	return node.type === "Literal";
}
function readSelectedPropertyName(node) {
	if (!node.computed && node.property.type === "Identifier") return node.property.name;
	if (node.computed && node.property.type === "Literal" && typeof node.property.value === "string") return node.property.value;
	return null;
}
function doesFunctionNameRestateSelectedProperty(functionName, selectedPropertyName) {
	const functionNameWords = readIdentifierWords(functionName);
	const selectedPropertyWords = readIdentifierWords(selectedPropertyName);
	return selectedPropertyWords.length > 0 && functionNameWords.length >= selectedPropertyWords.length && selectedPropertyWords.every((propertyWord, index) => functionNameWords[functionNameWords.length - selectedPropertyWords.length + index] === propertyWord);
}
function isDirectForwardedArgument(node, parameterNameSet) {
	if (node.type === "Identifier") return parameterNameSet.has(node.name);
	if (node.type === "SpreadElement" && node.argument.type === "Identifier") return parameterNameSet.has(node.argument.name);
	return false;
}
function readForwardedArgumentName(node) {
	if (node.type === "Identifier") return node.name;
	if (node.type === "SpreadElement" && node.argument.type === "Identifier") return node.argument.name;
	throw new Error("Expected a direct forwarded argument.");
}
function readForwardedArgumentNames(arguments_) {
	return arguments_.map((argumentNode) => readForwardedArgumentName(argumentNode));
}
function isIdentityForwardingOrder(forwardedParameterNames, declaredParameterNames) {
	return forwardedParameterNames.length === declaredParameterNames.length && forwardedParameterNames.every((parameterName, index) => parameterName === declaredParameterNames[index]);
}
function analyzeForwardingExpression(node, parameterNameSet, declaredParameterNames) {
	if (node.type === "Identifier") return {
		forwardedParameterNames: parameterNameSet.has(node.name) ? [node.name] : [],
		hasExternalTarget: !parameterNameSet.has(node.name),
		isForwarding: true
	};
	if (node.type === "ChainExpression") return analyzeForwardingExpression(node.expression, parameterNameSet, declaredParameterNames);
	if (node.type === "MemberExpression") {
		const objectAnalysis = analyzeForwardingExpression(node.object, parameterNameSet, declaredParameterNames);
		if (!objectAnalysis.isForwarding) return objectAnalysis;
		if (node.computed && !isLiteralPropertyKey(node.property)) return {
			forwardedParameterNames: objectAnalysis.forwardedParameterNames,
			hasExternalTarget: objectAnalysis.hasExternalTarget,
			isForwarding: false
		};
		return objectAnalysis;
	}
	if (node.type === "CallExpression") {
		const calleeAnalysis = analyzeForwardingExpression(node.callee, parameterNameSet, declaredParameterNames);
		if (!calleeAnalysis.isForwarding) return calleeAnalysis;
		if (!node.arguments.every((argumentNode) => isDirectForwardedArgument(argumentNode, parameterNameSet))) return {
			forwardedParameterNames: calleeAnalysis.forwardedParameterNames,
			hasExternalTarget: calleeAnalysis.hasExternalTarget,
			isForwarding: false
		};
		const forwardedArgumentNames = readForwardedArgumentNames(node.arguments);
		const forwardedParameterNames = [...calleeAnalysis.forwardedParameterNames, ...forwardedArgumentNames];
		if (!isIdentityForwardingOrder(forwardedParameterNames, declaredParameterNames)) return {
			forwardedParameterNames,
			hasExternalTarget: calleeAnalysis.hasExternalTarget,
			isForwarding: false
		};
		return {
			forwardedParameterNames,
			hasExternalTarget: calleeAnalysis.hasExternalTarget,
			isForwarding: true
		};
	}
	return {
		forwardedParameterNames: [],
		hasExternalTarget: false,
		isForwarding: false
	};
}
function reportIfTrivialForwardingFunction(context, node) {
	if (node.async || node.generator || !isSupportedFunctionNode(node)) return;
	const declaredParameterNames = readForwardedParameterNames(node);
	if (declaredParameterNames === null) return;
	const functionName = readFunctionName(node);
	if (functionName === null) return;
	const parameterNameSet = new Set(declaredParameterNames);
	const returnedExpression = readReturnedExpression(node);
	if (returnedExpression === null) return;
	const unwrappedReturnedExpression = unwrapChainExpression(returnedExpression);
	if (unwrappedReturnedExpression.type !== "MemberExpression") return;
	if (unwrappedReturnedExpression.computed && !isLiteralPropertyKey(unwrappedReturnedExpression.property)) return;
	const selectedPropertyName = readSelectedPropertyName(unwrappedReturnedExpression);
	if (selectedPropertyName === null || !doesFunctionNameRestateSelectedProperty(functionName, selectedPropertyName)) return;
	const expressionAnalysis = analyzeForwardingExpression(unwrappedReturnedExpression.object, parameterNameSet, declaredParameterNames);
	if (!expressionAnalysis.isForwarding || !expressionAnalysis.hasExternalTarget) return;
	context.report({
		node: readReportNode$1(node),
		messageId: "unexpectedTrivialForwardingFunction"
	});
}
const noTrivialForwardingFunctionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow trivial selector wrappers that only return a forwarded property read",
			guidance: "Do not keep functions whose whole body only returns a forwarded property read when the function name merely restates that property. Inline the property access at the call site or move real ownership logic into the function."
		},
		schema: [],
		messages: { unexpectedTrivialForwardingFunction: "Delete this trivial forwarding function. Inline the forwarded property access at the call site or move real ownership logic into this function." }
	},
	create(context) {
		return {
			ArrowFunctionExpression(node) {
				reportIfTrivialForwardingFunction(context, node);
			},
			FunctionDeclaration(node) {
				reportIfTrivialForwardingFunction(context, node);
			},
			FunctionExpression(node) {
				reportIfTrivialForwardingFunction(context, node);
			}
		};
	}
};
// src/oxlint/rules/component-file-location-convention.ts
const componentFileLocationConventionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require non-hook, non-test \".tsx\" files to live under a \"components\", \"templates\", or \"layouts\" directory",
			guidance: "Keep non-hook, non-test \".tsx\" ownership files under \"components/\", \"templates/\", or \"layouts/\". Move files for other roles to their canonical locations."
		},
		schema: [],
		messages: { unexpectedComponentFileLocation: "Place non-hook, non-test \".tsx\" ownership files under \"components/\", \"templates/\", or \"layouts/\"." }
	},
	create(context) {
		if (getExtension(context.filename) !== ".tsx") return {};
		return { Program(node) {
			if (isReactClientEntrypoint(context.filename, node)) return;
			if (isInTestsDirectory(context.filename) || hasPathSegment(context.filename, "hooks")) return;
			if (COMPONENT_OWNERSHIP_DIRECTORY_NAMES.some((directoryName) => hasPathSegment(context.filename, directoryName))) return;
			context.report({
				node: readProgramReportNode(node),
				messageId: "unexpectedComponentFileLocation"
			});
		} };
	}
};
// src/oxlint/rules/component-directory-file-convention.ts
function isAllowedComponentDirectoryRelativePath(relativePath, filename) {
	if (!relativePath) return false;
	if (isInStoriesSubtree(relativePath)) return true;
	if (isTestsDirectoryPath(relativePath)) return false;
	if (COMPONENT_OWNERSHIP_SUPPORT_FILES.has(getBaseName(filename))) return true;
	return getExtension(filename) === ".tsx" && !isExemptSupportBasename(filename);
}
const componentDirectoryFileConventionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Restrict \"components\", \"templates\", and \"layouts\" directories to component ownership files, nested component-area subdirectories, support files (`constants.ts`, `index.ts`, `types.ts`), and sibling \"stories/\" trees",
			guidance: "Keep \"components/\", \"templates/\", and \"layouts/\" limited to component \".tsx\" ownership files, \"constants.ts\", \"index.ts\", \"types.ts\", nested component subdirectories, and sibling \"stories/\" trees. Move tests and other file roles to their canonical directories."
		},
		schema: [],
		messages: { invalidComponentDirectoryFile: "Only component \".tsx\" files, \"constants.ts\", \"index.ts\", \"types.ts\", nested component subdirectories, and \"stories/**\" are allowed in \"components/\", \"templates/\", and \"layouts/\"." }
	},
	create(context) {
		return { Program(node) {
			const componentDirectoryMatch = readPathFromFirstMatchingDirectory(context.filename, COMPONENT_OWNERSHIP_DIRECTORY_NAMES);
			if (!componentDirectoryMatch) return;
			if (isAllowedComponentDirectoryRelativePath(componentDirectoryMatch.relativePath, context.filename)) return;
			context.report({
				node: readProgramReportNode(node),
				messageId: "invalidComponentDirectoryFile"
			});
		} };
	}
};
// src/oxlint/rules/component-file-contract.ts
function readExportedSpecifierName$4(specifier) {
	if (specifier.exported.type === "Identifier") return specifier.exported.name;
	return String(specifier.exported.value);
}
function isTypeOnlyExportSpecifier$4(specifier, exportDeclaration) {
	return exportDeclaration.exportKind === "type" || specifier.exportKind === "type";
}
function isTypeOnlyExportNamedDeclaration$1(node) {
	if (node.declaration) return node.exportKind === "type" || isTypeDeclaration(node.declaration);
	return node.exportKind === "type" || node.specifiers.every((specifier) => isTypeOnlyExportSpecifier$4(specifier, node));
}
function readWrappedNamedFunctionExpression(initializer) {
	if (!initializer) return null;
	const currentInitializer = unwrapExpression(initializer);
	if (currentInitializer.type === "FunctionExpression") return currentInitializer;
	if (currentInitializer.type !== "CallExpression") return null;
	let wrappedFunctionExpression = null;
	currentInitializer.arguments.forEach((argument) => {
		if (argument.type === "SpreadElement") return;
		const candidate = readWrappedNamedFunctionExpression(argument);
		if (!candidate) return;
		if (wrappedFunctionExpression) {
			wrappedFunctionExpression = false;
			return;
		}
		wrappedFunctionExpression = candidate;
	});
	return wrappedFunctionExpression || null;
}
function readRuntimeExportEntries$1(program) {
	return program.body.flatMap((statement) => readStatementRuntimeExportEntries$1(statement));
}
function readStatementRuntimeExportEntries$1(statement) {
	if (statement.type === "ExportDefaultDeclaration") return [{
		kind: "default-export",
		name: readDefaultExportName(statement.declaration) ?? "default",
		node: statement,
		reportNode: statement
	}];
	if (statement.type === "TSExportAssignment") return [{
		kind: "default-export",
		name: "default",
		node: statement,
		reportNode: statement
	}];
	if (statement.type === "ExportAllDeclaration") {
		if (statement.exportKind === "type") return [];
		return [{
			kind: "export-all",
			name: "*",
			node: statement,
			reportNode: statement
		}];
	}
	if (statement.type !== "ExportNamedDeclaration") return [];
	if (isTypeOnlyExportNamedDeclaration$1(statement)) return [];
	if (!statement.declaration) return statement.specifiers.filter((specifier) => !isTypeOnlyExportSpecifier$4(specifier, statement)).map((specifier) => ({
		kind: "indirect-export",
		name: readExportedSpecifierName$4(specifier),
		node: specifier,
		reportNode: specifier.exported.type === "Identifier" ? specifier.exported : specifier
	}));
	return readDeclarationRuntimeExportEntries$1(statement.declaration);
}
function readDeclarationRuntimeExportEntries$1(declaration) {
	if (declaration.type === "FunctionDeclaration") return declaration.id ? [{
		kind: "function-declaration",
		name: declaration.id.name,
		node: declaration,
		reportNode: declaration.id
	}] : [];
	if (declaration.type === "ClassDeclaration") return declaration.id ? [{
		kind: "class-declaration",
		name: declaration.id.name,
		node: declaration,
		reportNode: declaration.id
	}] : [];
	if (declaration.type === "TSEnumDeclaration") return declaration.id ? [{
		kind: "enum-declaration",
		name: declaration.id.name,
		node: declaration,
		reportNode: declaration.id
	}] : [];
	if (declaration.type !== "VariableDeclaration") return [];
	return declaration.declarations.flatMap((declarator) => {
		return readPatternIdentifierNames(declarator.id).map((name) => ({
			declarator,
			kind: declaration.kind === "const" ? "const-variable" : "variable-declaration",
			name,
			node: declarator,
			reportNode: declarator.id.type === "Identifier" ? declarator.id : declarator
		}));
	});
}
function isValidWrappedComponentExport(entry) {
	if (entry.kind !== "const-variable" || !entry.declarator) return false;
	if (entry.declarator.id.type !== "Identifier") return false;
	const wrappedFunctionExpression = readWrappedNamedFunctionExpression(entry.declarator.init);
	if (!wrappedFunctionExpression || !wrappedFunctionExpression.id) return false;
	return wrappedFunctionExpression.id.name === entry.name;
}
function isValidMainComponentRuntimeExport(entry) {
	return entry.kind === "function-declaration" || isValidWrappedComponentExport(entry);
}
function isValidMultipartComponentRuntimeExportFamily(runtimeExportEntries) {
	if (runtimeExportEntries.length < 2) return false;
	const validComponentRuntimeExportEntries = runtimeExportEntries.filter(isValidMainComponentRuntimeExport);
	if (validComponentRuntimeExportEntries.length !== runtimeExportEntries.length) return false;
	return readMultipartComponentRootName(validComponentRuntimeExportEntries.map((runtimeExportEntry) => runtimeExportEntry.name)) !== null;
}
const componentFileContractRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require component ownership files to export exactly one named runtime component or one multipart component family and allow only type-only secondary exports",
			guidance: "Use component ownership files only for the component contract they own. Keep unrelated runtime exports out of the file."
		},
		schema: [],
		messages: {
			missingMainComponentExport: "Export exactly one direct named runtime component from this file. Keep type-only exports separate from the ownership export.",
			invalidMainComponentExport: "Export the main component directly from its declaration. Use a named function export or a direct named wrapped const export.",
			invalidIndirectComponentExport: "Export the component directly from its declaration. Do not re-export the main component through an export list.",
			unexpectedAdditionalRuntimeExport: "Move this runtime export to its own ownership file. Keep each component ownership file focused on one component contract or one multipart family."
		}
	},
	create(context) {
		if (isExemptSupportBasename(context.filename) || isInStoriesDirectory(context.filename) || isInTestsDirectory(context.filename)) return {};
		return { Program(node) {
			if (isReactClientEntrypoint(context.filename, node)) return;
			const rawRuntimeExportEntries = readRuntimeExportEntries$1(node);
			const validComponentNames = rawRuntimeExportEntries.filter(isValidMainComponentRuntimeExport).map((entry) => entry.name);
			const runtimeExportEntries = rawRuntimeExportEntries.filter((entry) => !(entry.kind === "default-export" && validComponentNames.includes(entry.name)));
			if (runtimeExportEntries.length === 0) {
				context.report({
					node: readProgramReportNode(node),
					messageId: "missingMainComponentExport"
				});
				return;
			}
			if (isValidMultipartComponentRuntimeExportFamily(runtimeExportEntries)) return;
			const [mainRuntimeExportEntry, ...additionalRuntimeExportEntries] = runtimeExportEntries;
			if (!mainRuntimeExportEntry) return;
			if (!isValidMainComponentRuntimeExport(mainRuntimeExportEntry)) context.report({
				node: mainRuntimeExportEntry.reportNode,
				messageId: mainRuntimeExportEntry.kind === "indirect-export" ? "invalidIndirectComponentExport" : "invalidMainComponentExport"
			});
			additionalRuntimeExportEntries.forEach((runtimeExportEntry) => {
				context.report({
					node: runtimeExportEntry.reportNode,
					messageId: runtimeExportEntry.kind === "indirect-export" ? "invalidIndirectComponentExport" : "unexpectedAdditionalRuntimeExport"
				});
			});
		} };
	}
};
// src/oxlint/rules/component-file-naming-convention.ts
function isTypeOnlyExportSpecifier$3(specifier, exportDeclaration) {
	return exportDeclaration.exportKind === "type" || specifier.exportKind === "type";
}
function readExportedSpecifierName$3(specifier) {
	if (specifier.exported.type === "Identifier") return specifier.exported.name;
	return String(specifier.exported.value);
}
function readRuntimeExportNameEntries(program) {
	return program.body.flatMap((statement) => {
		const exportEntry = readStatementRuntimeExportEntry$1(statement);
		return exportEntry === null ? [] : [exportEntry];
	});
}
function readCanonicalRuntimeExportEntry(program) {
	const runtimeExportEntries = readRuntimeExportNameEntries(program);
	if (runtimeExportEntries.length === 0) return null;
	const multipartComponentRootName = readMultipartComponentRootName(runtimeExportEntries.map((runtimeExportEntry) => runtimeExportEntry.name));
	if (!multipartComponentRootName) return runtimeExportEntries[0] ?? null;
	return runtimeExportEntries.find((runtimeExportEntry) => runtimeExportEntry.name === multipartComponentRootName) ?? runtimeExportEntries[0] ?? null;
}
function readStatementRuntimeExportEntry$1(statement) {
	if (statement.type === "ExportDefaultDeclaration") return readDefaultExportEntry(statement.declaration);
	if (statement.type !== "ExportNamedDeclaration") return null;
	if (statement.declaration) {
		if (statement.exportKind === "type") return null;
		return readDeclarationRuntimeExportEntry(statement.declaration);
	}
	const runtimeSpecifier = statement.specifiers.find((specifier) => !isTypeOnlyExportSpecifier$3(specifier, statement));
	if (!runtimeSpecifier) return null;
	return {
		name: readExportedSpecifierName$3(runtimeSpecifier),
		reportNode: runtimeSpecifier.exported.type === "Identifier" ? runtimeSpecifier.exported : runtimeSpecifier
	};
}
function readDefaultExportEntry(declaration) {
	if (declaration.type === "Identifier") return {
		name: declaration.name,
		reportNode: declaration
	};
	if (declaration.type === "FunctionDeclaration" || declaration.type === "ClassDeclaration" || declaration.type === "TSEnumDeclaration" || declaration.type === "TSInterfaceDeclaration" || declaration.type === "TSTypeAliasDeclaration") return declaration.id ? {
		name: declaration.id.name,
		reportNode: declaration.id
	} : null;
	if (declaration.type === "VariableDeclaration") return readVariableDeclarationExportEntry(declaration);
	return null;
}
function readDeclarationRuntimeExportEntry(declaration) {
	if (declaration.type === "TSTypeAliasDeclaration" || declaration.type === "TSInterfaceDeclaration" || declaration.type === "TSModuleDeclaration") return null;
	if (declaration.type === "VariableDeclaration") return readVariableDeclarationExportEntry(declaration);
	if (!readDeclarationIdentifierNames(declaration)[0]) return null;
	if (declaration.type === "FunctionDeclaration" || declaration.type === "ClassDeclaration" || declaration.type === "TSEnumDeclaration") return declaration.id ? {
		name: declaration.id.name,
		reportNode: declaration.id
	} : null;
	return null;
}
function readVariableDeclarationExportEntry(declaration) {
	const firstDeclarator = declaration.declarations[0];
	if (!firstDeclarator || firstDeclarator.id.type !== "Identifier") return null;
	return {
		name: firstDeclarator.id.name,
		reportNode: firstDeclarator.id
	};
}
const componentFileNamingConventionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require component ownership filenames to match their exported PascalCase component name, or multipart family root name, in the configured \"ComponentName.tsx\" or \"component-name.tsx\" form",
			guidance: "Name each component ownership file after its exported PascalCase component. Use \"ComponentName.tsx\" by default, or \"component-name.tsx\" when the shared config uses `FilenameStyle.DashCase`. For multipart component families, use the shared family root name."
		},
		schema: filenameStyleRuleSchema,
		messages: {
			invalidComponentFileName: "Rename this file to the configured {{expectedComponentFilePattern}} basename that matches the exported component name.",
			invalidComponentExportName: "Rename this exported component to PascalCase.",
			mismatchedComponentFileName: "Rename this file or exported component so they match in the configured {{expectedComponentFilePattern}} form."
		}
	},
	create(context) {
		if (isExemptSupportBasename(context.filename) || isInStoriesDirectory(context.filename) || isInTestsDirectory(context.filename)) return {};
		const filenameStyle = readFilenameStyle(context.options);
		const expectedComponentFilePattern = readComponentFilePattern(filenameStyle);
		return { Program(node) {
			const exportedComponentEntry = readCanonicalRuntimeExportEntry(node);
			if (!exportedComponentEntry) return;
			const { name: exportedComponentName, reportNode } = exportedComponentEntry;
			const expectedComponentName = readExpectedComponentNameFromFileStem(getFilenameWithoutExtension(context.filename), filenameStyle);
			if (!expectedComponentName) {
				context.report({
					node: readProgramReportNode(node),
					messageId: "invalidComponentFileName",
					data: { expectedComponentFilePattern }
				});
				return;
			}
			if (!isPascalCase(exportedComponentName)) context.report({
				node: reportNode,
				messageId: "invalidComponentExportName"
			});
			if (exportedComponentName === expectedComponentName) return;
			context.report({
				node: reportNode,
				messageId: "mismatchedComponentFileName",
				data: { expectedComponentFilePattern }
			});
		} };
	}
};
// src/oxlint/rules/component-story-file-convention.ts
function readRequiredStoriesDirectoryPath(filename) {
	return join(dirname(filename), "stories");
}
function readRequiredStoryFileName(filename) {
	return `${getFilenameWithoutExtension(filename)}.stories.tsx`;
}
function readReportNode(program) {
	for (const statement of program.body) {
		if (statement.type === "ExportNamedDeclaration") {
			if (statement.exportKind === "type") continue;
			if (!statement.declaration) return statement.specifiers[0] ?? statement;
			if (statement.declaration.type === "FunctionDeclaration" || statement.declaration.type === "ClassDeclaration" || statement.declaration.type === "TSEnumDeclaration") return statement.declaration.id ?? statement.declaration;
			if (statement.declaration.type === "VariableDeclaration") {
				const firstDeclarator = statement.declaration.declarations[0];
				return firstDeclarator?.id.type === "Identifier" ? firstDeclarator.id : firstDeclarator ?? statement.declaration;
			}
			return statement.declaration;
		}
		if (statement.type === "ExportDefaultDeclaration" || statement.type === "TSExportAssignment") return statement;
		if (statement.type === "ExportAllDeclaration" && statement.exportKind !== "type") return statement;
	}
	return readProgramReportNode(program);
}
const componentStoryFileConventionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require every component ownership file to have a matching \"basename.stories.tsx\" file under a sibling \"stories/\" directory",
			guidance: "Place each component story alongside its owned component in the canonical story role. Do not scatter story files outside the expected component/story relationship."
		},
		schema: [],
		messages: { missingComponentStoryFile: "Create the matching \".stories.tsx\" file under a sibling \"stories/\" directory." }
	},
	create(context) {
		if (isExemptSupportBasename(context.filename) || isInStoriesDirectory(context.filename) || isInTestsDirectory(context.filename)) return {};
		return { Program(node) {
			if (isReactClientEntrypoint(context.filename, node)) return;
			const requiredStoriesDirectoryPath = readRequiredStoriesDirectoryPath(context.filename);
			const requiredStoryFileName = readRequiredStoryFileName(context.filename);
			if (findDescendantFilePath(requiredStoriesDirectoryPath, requiredStoryFileName)) return;
			context.report({
				node: readReportNode(node),
				messageId: "missingComponentStoryFile"
			});
		} };
	}
};
// src/oxlint/rules/stories-directory-file-convention.ts
const ALLOWED_ROOT_STORY_FILES_PATTERN = /^[^/]+\.stories\.tsx$/u;
const ALLOWED_SUPPORT_FILES$1 = /* @__PURE__ */ new Set([
	"fixtures.ts",
	"fixtures.tsx",
	"helpers.ts",
	"helpers.tsx"
]);
function isAllowedStoriesDirectoryPath(relativePath) {
	if (relativePath.startsWith("fixtures/")) return true;
	if (ALLOWED_SUPPORT_FILES$1.has(relativePath)) return true;
	return ALLOWED_ROOT_STORY_FILES_PATTERN.test(relativePath);
}
const storiesDirectoryFileConventionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Restrict stories directory contents to story files, helpers, and fixtures",
			guidance: "Keep \"stories/\" limited to \"*.stories.tsx\", \"helpers.ts{,x}\", \"fixtures.ts{,x}\", and \"fixtures/\". Move runtime files and other support roles out of the story tree."
		},
		schema: [],
		messages: { invalidStoriesDirectoryFile: "Only \"*.stories.tsx\", \"helpers.ts{,x}\", \"fixtures.ts{,x}\", and \"fixtures/**\" are allowed in \"stories/\"." }
	},
	create(context) {
		return { Program(node) {
			if (!isInStoriesDirectory(context.filename)) return;
			const relativePath = readPathFromStoriesDirectory(context.filename);
			if (!relativePath || isAllowedStoriesDirectoryPath(relativePath)) return;
			context.report({
				node: readProgramReportNode(node),
				messageId: "invalidStoriesDirectoryFile"
			});
		} };
	}
};
// src/oxlint/rules/story-file-location-convention.ts
function readRequiredSiblingComponentFilePath(filename) {
	const storySourceBaseName = getStorySourceBaseName(filename);
	if (!storySourceBaseName) return null;
	const siblingDirectoryPath = readRootPathBeforeDirectory(filename, "stories");
	if (siblingDirectoryPath === null) return null;
	return join(siblingDirectoryPath, `${storySourceBaseName}.tsx`);
}
const storyFileLocationConventionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require Storybook files to live under a sibling \"stories/\" directory and match a sibling component ownership file basename",
			guidance: "Keep `*.stories.tsx` files under `stories/`. Move misplaced story files into the canonical story directory."
		},
		schema: [],
		messages: {
			invalidStoryFileLocation: "Place story files in a sibling \"stories/\" directory.",
			missingSiblingComponent: "Rename or move this story to match a sibling component ownership file."
		}
	},
	create(context) {
		return { Program(node) {
			const reportNode = readProgramReportNode(node);
			if (readPathFromStoriesDirectory(context.filename) === null) {
				context.report({
					node: reportNode,
					messageId: "invalidStoryFileLocation"
				});
				return;
			}
			const requiredComponentFilePath = readRequiredSiblingComponentFilePath(context.filename);
			if (requiredComponentFilePath === null || existsSync(requiredComponentFilePath)) return;
			context.report({
				node: reportNode,
				messageId: "missingSiblingComponent"
			});
		} };
	}
};
// src/oxlint/rules/story-meta-type-annotation.ts
function readDefaultExportDeclaration$2(program) {
	return program.body.find((statement) => statement.type === "ExportDefaultDeclaration") ?? null;
}
function readTopLevelVariableDeclarator$1(program, name) {
	for (const statement of program.body) {
		if (statement.type !== "VariableDeclaration") continue;
		for (const declarator of statement.declarations) if (declarator.id.type === "Identifier" && declarator.id.name === name) return {
			declaration: statement,
			declarator
		};
	}
	return null;
}
function isMetaTypeReference(typeAnnotation) {
	if (typeAnnotation?.type !== "TSTypeReference") return false;
	if (typeAnnotation.typeName.type !== "Identifier" || typeAnnotation.typeName.name !== "Meta") return false;
	const metaTypeArguments = typeAnnotation.typeArguments?.params ?? [];
	if (metaTypeArguments.length !== 1) return false;
	return metaTypeArguments[0]?.type === "TSTypeQuery";
}
function readMetaAssertionTypeAnnotation(expression) {
	const unwrappedExpression = unwrapExpression(expression);
	if (unwrappedExpression.type !== "TSAsExpression" && unwrappedExpression.type !== "TSSatisfiesExpression") return null;
	return unwrappedExpression.typeAnnotation;
}
const storyMetaTypeAnnotationRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require Storybook files to default-export a top-level const meta binding typed as \"Meta<typeof ComponentName>\" and ban meta object assertions",
			guidance: "Bind Storybook meta to a typed top-level const and default-export that identifier. Do not type story meta with object assertions."
		},
		schema: [],
		messages: {
			invalidMetaBinding: "Bind Storybook meta to a top-level const and default-export that identifier. Use a typed meta binding instead of exporting the object inline.",
			missingMetaTypeAnnotation: "Annotate the meta binding as `Meta<typeof Component>`. Do not rely on inference for story meta.",
			unexpectedMetaTypeAssertion: "Replace this meta assertion with a const type annotation. Keep story meta typed on the binding, not on the object expression."
		}
	},
	create(context) {
		return { Program(node) {
			const defaultExportDeclaration = readDefaultExportDeclaration$2(node);
			if (!defaultExportDeclaration || defaultExportDeclaration.declaration.type !== "Identifier") {
				context.report({
					node: defaultExportDeclaration ?? readProgramReportNode(node),
					messageId: "invalidMetaBinding"
				});
				return;
			}
			const metaBinding = readTopLevelVariableDeclarator$1(node, defaultExportDeclaration.declaration.name);
			if (!metaBinding || metaBinding.declaration.kind !== "const" || !metaBinding.declarator.init) {
				context.report({
					node: defaultExportDeclaration,
					messageId: "invalidMetaBinding"
				});
				return;
			}
			const metaInitializer = unwrapExpression(metaBinding.declarator.init);
			if (metaInitializer.type !== "ObjectExpression" && metaInitializer.type !== "TSAsExpression" && metaInitializer.type !== "TSSatisfiesExpression") {
				context.report({
					node: metaBinding.declarator,
					messageId: "invalidMetaBinding"
				});
				return;
			}
			const metaAssertionTypeAnnotation = readMetaAssertionTypeAnnotation(metaBinding.declarator.init);
			if (metaAssertionTypeAnnotation && isMetaTypeReference(metaAssertionTypeAnnotation)) context.report({
				node: metaBinding.declarator.init,
				messageId: "unexpectedMetaTypeAssertion"
			});
			if (!isMetaTypeReference(metaBinding.declarator.id.typeAnnotation?.typeAnnotation)) context.report({
				node: metaBinding.declarator.id,
				messageId: "missingMetaTypeAnnotation"
			});
		} };
	}
};
// src/oxlint/rules/story-title-convention.ts
function readDefaultExportDeclaration$1(program) {
	return program.body.find((statement) => statement.type === "ExportDefaultDeclaration") ?? null;
}
function readTopLevelVariableDeclarator(program, name) {
	for (const statement of program.body) {
		if (statement.type !== "VariableDeclaration") continue;
		for (const declarator of statement.declarations) if (declarator.id.type === "Identifier" && declarator.id.name === name) return {
			declaration: statement,
			declarator
		};
	}
	return null;
}
function readMetaInfo(program) {
	const defaultExportDeclaration = readDefaultExportDeclaration$1(program);
	if (!defaultExportDeclaration || defaultExportDeclaration.declaration.type !== "Identifier") return null;
	const metaBinding = readTopLevelVariableDeclarator(program, defaultExportDeclaration.declaration.name);
	if (!metaBinding || metaBinding.declaration.kind !== "const" || !metaBinding.declarator.init) return null;
	const metaInitializer = unwrapTypeScriptExpression(metaBinding.declarator.init);
	if (metaInitializer.type === "ObjectExpression") return {
		objectExpression: metaInitializer,
		declaratorId: metaBinding.declarator.id
	};
	return null;
}
function readPropertyName$1(property) {
	if (property.computed) return null;
	if (property.key.type === "Identifier") return property.key.name;
	if (property.key.type === "Literal" && typeof property.key.value === "string") return property.key.value;
	return null;
}
function readTitleProperty(metaObjectExpression) {
	for (const property of metaObjectExpression.properties) if (property.type === "Property" && readPropertyName$1(property) === "title") return property;
	return null;
}
function readStaticStringValue(expression) {
	const unwrappedExpression = unwrapTypeScriptExpression(expression);
	if (unwrappedExpression.type === "Literal" && typeof unwrappedExpression.value === "string") return unwrappedExpression.value;
	if (unwrappedExpression.type !== "TemplateLiteral" || unwrappedExpression.expressions.length > 0) return null;
	return unwrappedExpression.quasis[0]?.value.cooked ?? null;
}
function readExpectedStoryTitle(filename) {
	const packageRelativePath = readPackageRelativePath(filename);
	if (packageRelativePath === null) return null;
	const packageName = readNearestPackageName(filename);
	if (!packageName) return null;
	let pathSegments = getPathSegments(packageRelativePath);
	if (pathSegments[0] === "src") pathSegments = pathSegments.slice(1);
	const storiesDirectoryIndex = pathSegments.indexOf("stories");
	if (storiesDirectoryIndex === -1) return null;
	const storyFilename = pathSegments[pathSegments.length - 1];
	if (!storyFilename?.endsWith(".stories.tsx")) return null;
	return [
		packageName,
		...pathSegments.slice(0, storiesDirectoryIndex),
		...pathSegments.slice(storiesDirectoryIndex + 1, -1),
		storyFilename.slice(0, -12)
	].join("/");
}
const storyTitleConventionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require Storybook meta.title to match the package-relative story file path with structural \"src/\" and \"stories/\" segments removed",
			guidance: "Set each story title from the owned component path and role. Do not invent ad-hoc Storybook titles."
		},
		schema: [],
		messages: {
			missingStoryTitle: "Add `title: \"{{ expectedTitle }}\"` to this meta object. Storybook titles must match the package-relative story path without the structural `src/` or `stories/` segments.",
			unexpectedStoryTitle: "Set this title to \"{{ expectedTitle }}\". Storybook titles must match the package-relative story path without the structural `src/` or `stories/` segments."
		}
	},
	create(context) {
		return { Program(node) {
			const expectedTitle = readExpectedStoryTitle(context.filename);
			if (!expectedTitle) return;
			const metaInfo = readMetaInfo(node);
			if (!metaInfo) return;
			const titleProperty = readTitleProperty(metaInfo.objectExpression);
			if (!titleProperty) {
				context.report({
					node: metaInfo.declaratorId,
					messageId: "missingStoryTitle",
					data: { expectedTitle }
				});
				return;
			}
			if (readStaticStringValue(titleProperty.value) === expectedTitle) return;
			context.report({
				node: titleProperty.value,
				messageId: "unexpectedStoryTitle",
				data: { expectedTitle }
			});
		} };
	}
};
// src/oxlint/rules/story-export-contract.ts
function readDefaultExportDeclaration(program) {
	return program.body.find((statement) => statement.type === "ExportDefaultDeclaration") ?? null;
}
function readExpectedComponentNameFromStoryFilename(filename) {
	const storySourceBaseName = getStorySourceBaseName(filename);
	if (!storySourceBaseName) return null;
	if (isPascalCase(storySourceBaseName)) return storySourceBaseName;
	if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u.test(storySourceBaseName)) return null;
	return storySourceBaseName.split("-").map((segment) => `${segment[0]?.toUpperCase() ?? ""}${segment.slice(1)}`).join("");
}
function isStoryTypeReference(typeAnnotation) {
	return typeAnnotation?.type === "TSTypeReference" && typeAnnotation.typeName.type === "Identifier" && typeAnnotation.typeName.name === "Story" && !typeAnnotation.typeArguments;
}
function readStoryAssertionTypeAnnotation(expression) {
	const unwrappedExpression = unwrapExpression(expression);
	if (unwrappedExpression.type !== "TSAsExpression" && unwrappedExpression.type !== "TSSatisfiesExpression") return null;
	return unwrappedExpression.typeAnnotation;
}
function readStoryObjectExpression(expression) {
	const unwrappedExpression = unwrapTypeScriptExpression(expression);
	return unwrappedExpression.type === "ObjectExpression" ? unwrappedExpression : null;
}
function readPropertyName(property) {
	if (property.computed) return null;
	if (property.key.type === "Identifier") return property.key.name;
	if (property.key.type === "Literal" && typeof property.key.value === "string") return property.key.value;
	return null;
}
function readObjectPropertyByName(objectExpression, propertyName) {
	const matchingProperty = objectExpression.properties.find((property) => {
		return property.type === "Property" && readPropertyName(property) === propertyName;
	});
	return matchingProperty?.type === "Property" ? matchingProperty : null;
}
function isExpressionPropertyValue(value) {
	switch (value.type) {
		case "ArrayPattern":
		case "AssignmentPattern":
		case "ObjectPattern":
		case "TSEmptyBodyFunctionExpression": return false;
		default: return true;
	}
}
function readStorybookTestTagDirectivesFromExpression(expression) {
	const objectExpression = readStoryObjectExpression(expression);
	if (!objectExpression) return [];
	const tagsProperty = readObjectPropertyByName(objectExpression, "tags");
	if (!tagsProperty) return [];
	if (!isExpressionPropertyValue(tagsProperty.value)) return [];
	const tagsExpression = unwrapTypeScriptExpression(tagsProperty.value);
	if (tagsExpression.type !== "ArrayExpression") return [];
	return tagsExpression.elements.flatMap((element) => {
		if (element?.type !== "Literal") return [];
		return element.value === "test" || element.value === "!test" ? [element.value] : [];
	});
}
function readStorybookTestTagDirectivesFromMetaBinding(program, metaBindingName) {
	if (!metaBindingName) return [];
	for (const statement of program.body) {
		if (statement.type !== "VariableDeclaration") continue;
		for (const declarator of statement.declarations) {
			if (declarator.id.type !== "Identifier" || declarator.id.name !== metaBindingName || declarator.init === null) continue;
			return readStorybookTestTagDirectivesFromExpression(declarator.init);
		}
	}
	return [];
}
function readRequiresStoryPlay(storyExpression, metaTagDirectives) {
	const storyTagDirectives = readStorybookTestTagDirectivesFromExpression(storyExpression);
	return [...metaTagDirectives, ...storyTagDirectives].reduce((isTestEnabled, tagDirective) => {
		if (tagDirective === "!test") return false;
		return true;
	}, true);
}
function readPlayProperty(expression) {
	const storyObjectExpression = readStoryObjectExpression(expression);
	if (!storyObjectExpression) return null;
	const matchingProperty = storyObjectExpression.properties.find((property) => {
		return property.type === "Property" && readPropertyName(property) === "play";
	});
	return matchingProperty?.type === "Property" ? matchingProperty : null;
}
function isEmptyPlayFunction(expression) {
	const unwrappedExpression = unwrapTypeScriptExpression(expression);
	if (unwrappedExpression.type !== "ArrowFunctionExpression" && unwrappedExpression.type !== "FunctionExpression") return false;
	if (unwrappedExpression.body.type === "BlockStatement") return unwrappedExpression.body.body.length === 0;
	return false;
}
function isStoryDeclarator(declarator) {
	return declarator.id.type === "Identifier" && declarator.init !== null;
}
function readTopLevelStoryCandidateEntries(program) {
	const entriesByName = /* @__PURE__ */ new Map();
	function upsertEntry(variableDeclaration, declarator) {
		if (!isStoryDeclarator(declarator)) return null;
		const existingEntry = entriesByName.get(declarator.id.name);
		if (existingEntry) return existingEntry;
		const entry = {
			name: declarator.id.name,
			declaration: variableDeclaration,
			declarator,
			exports: []
		};
		entriesByName.set(entry.name, entry);
		return entry;
	}
	function recordVariableDeclaration(variableDeclaration, isDirectExport) {
		variableDeclaration.declarations.forEach((declarator) => {
			const entry = upsertEntry(variableDeclaration, declarator);
			if (!entry || !isDirectExport) return;
			entry.exports.push({
				kind: "declaration",
				localName: entry.name,
				exportedName: entry.name,
				node: declarator
			});
		});
	}
	program.body.forEach((statement) => {
		if (statement.type === "VariableDeclaration") {
			recordVariableDeclaration(statement, false);
			return;
		}
		if (statement.type === "ExportNamedDeclaration" && statement.exportKind !== "type" && statement.declaration?.type === "VariableDeclaration") recordVariableDeclaration(statement.declaration, true);
	});
	program.body.forEach((statement) => {
		if (statement.type !== "ExportNamedDeclaration" || statement.declaration || statement.source || statement.exportKind === "type") return;
		statement.specifiers.forEach((specifier) => {
			if (specifier.type !== "ExportSpecifier" || specifier.exportKind === "type" || specifier.local.type !== "Identifier" || specifier.exported.type !== "Identifier") return;
			const entry = entriesByName.get(specifier.local.name);
			if (!entry) return;
			entry.exports.push({
				kind: "specifier",
				localName: specifier.local.name,
				exportedName: specifier.exported.name,
				node: specifier
			});
		});
	});
	return [...entriesByName.values()];
}
function isStoryCandidateEntry(entry, metaBindingName) {
	if (!entry.declarator.init || entry.name === metaBindingName) return false;
	if (!readStoryObjectExpression(entry.declarator.init)) return false;
	const hasStoryTypeContract = isStoryTypeReference(entry.declarator.id.typeAnnotation?.typeAnnotation) || isStoryTypeReference(readStoryAssertionTypeAnnotation(entry.declarator.init));
	return entry.exports.length > 0 || hasStoryTypeContract;
}
const storyExportContractRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require Storybook story exports to use `const StoryName: Story = { ... }` bindings, enforce the single-vs-multiple export contract, and require `play` unless `!test` removes the built-in Storybook test tag",
			guidance: "Keep story exports limited to the approved Storybook surface. Give each exported story a typed `Story` binding and a `play` function unless `meta.tags` or `story.tags` remove the built-in `test` tag with `\"!test\"`. Move helper bindings and support code out of story files."
		},
		schema: [],
		messages: {
			missingStoryExport: "Export at least one story object after the default meta. Keep story files focused on the approved Storybook surface.",
			unexportedStoryBinding: "Export this story binding. Story objects in story files must be part of the public Storybook surface.",
			missingStoryTypeAnnotation: "Annotate this story binding as `: Story`. Do not rely on inference for story objects.",
			unexpectedStoryTypeAssertion: "Replace this story assertion with a const type annotation. Keep story types on the binding, not on the object expression.",
			emptyStoryPlay: "Provide a non-empty `play` function with story assertions.",
			missingStoryPlay: "Add a `play` function to this story object.",
			invalidSingleStoryExportShape: "Declare `const Default: Story = { ... };` locally and re-export it using `export { Default as {{componentName}} };`.",
			invalidMultiStoryExportShape: "Export multiple stories directly from their declarations. Do not re-export local story bindings through an export list."
		}
	},
	create(context) {
		return { Program(node) {
			const defaultExportDeclaration = readDefaultExportDeclaration(node);
			const metaBindingName = defaultExportDeclaration?.declaration.type === "Identifier" ? defaultExportDeclaration.declaration.name : null;
			const metaTagDirectives = readStorybookTestTagDirectivesFromMetaBinding(node, metaBindingName);
			const storyEntries = readTopLevelStoryCandidateEntries(node).filter((entry) => {
				return isStoryCandidateEntry(entry, metaBindingName);
			});
			if (storyEntries.length === 0) {
				context.report({
					node: readProgramReportNode(node),
					messageId: "missingStoryExport"
				});
				return;
			}
			storyEntries.forEach((storyEntry) => {
				if (storyEntry.exports.length === 0) context.report({
					node: storyEntry.declarator.id,
					messageId: "unexportedStoryBinding"
				});
				const storyAssertionTypeAnnotation = readStoryAssertionTypeAnnotation(storyEntry.declarator.init);
				if (storyAssertionTypeAnnotation && isStoryTypeReference(storyAssertionTypeAnnotation)) context.report({
					node: storyEntry.declarator.init,
					messageId: "unexpectedStoryTypeAssertion"
				});
				if (!isStoryTypeReference(storyEntry.declarator.id.typeAnnotation?.typeAnnotation)) context.report({
					node: storyEntry.declarator.id,
					messageId: "missingStoryTypeAnnotation"
				});
				const playProperty = readPlayProperty(storyEntry.declarator.init);
				if (readRequiresStoryPlay(storyEntry.declarator.init, metaTagDirectives)) {
					if (!playProperty) context.report({
						node: readStoryObjectExpression(storyEntry.declarator.init) ?? storyEntry.declarator,
						messageId: "missingStoryPlay"
					});
					else if (isExpressionPropertyValue(playProperty.value) && isEmptyPlayFunction(playProperty.value)) context.report({
						node: playProperty.value,
						messageId: "emptyStoryPlay"
					});
				}
			});
			const exportedStoryEntries = storyEntries.filter((storyEntry) => storyEntry.exports.length > 0);
			if (exportedStoryEntries.length === 0) {
				context.report({
					node: readProgramReportNode(node),
					messageId: "missingStoryExport"
				});
				return;
			}
			if (exportedStoryEntries.length === 1) {
				const singleStoryEntry = exportedStoryEntries[0];
				if (!singleStoryEntry) return;
				const expectedComponentName = readExpectedComponentNameFromStoryFilename(context.filename) ?? "ComponentName";
				const firstExport = singleStoryEntry.exports[0];
				if (!(singleStoryEntry.name === "Default" && singleStoryEntry.exports.length === 1 && firstExport?.kind === "specifier" && firstExport.localName === "Default" && firstExport.exportedName === expectedComponentName)) context.report({
					node: firstExport?.node ?? singleStoryEntry.declarator,
					messageId: "invalidSingleStoryExportShape",
					data: { componentName: expectedComponentName }
				});
				return;
			}
			exportedStoryEntries.forEach((storyEntry) => {
				const firstExport = storyEntry.exports[0];
				if (storyEntry.exports.length === 1 && firstExport?.kind === "declaration" && firstExport.exportedName === storyEntry.name) return;
				context.report({
					node: firstExport?.node ?? storyEntry.declarator,
					messageId: "invalidMultiStoryExportShape"
				});
			});
		} };
	}
};
// src/oxlint/rules/hook-export-location-convention.ts
const HOOK_DIRECTORY_NAMES = /* @__PURE__ */ new Set(["hooks"]);
const ALLOWED_HOOK_EXTENSIONS = /* @__PURE__ */ new Set([".ts", ".tsx"]);
function readExportedSpecifierName$2(specifier) {
	if (specifier.exported.type === "Identifier") return specifier.exported.name;
	return String(specifier.exported.value);
}
function isTypeOnlyExportSpecifier$2(specifier, exportDeclaration) {
	return exportDeclaration.exportKind === "type" || specifier.exportKind === "type";
}
function readRuntimeHookExportEntries(program) {
	return program.body.flatMap((statement) => readStatementRuntimeHookExportEntries(statement));
}
function readStatementRuntimeHookExportEntries(statement) {
	if (statement.type === "ExportAllDeclaration" || statement.type === "ExportDefaultDeclaration" || statement.type === "TSExportAssignment") return [];
	if (statement.type !== "ExportNamedDeclaration") return [];
	if (statement.declaration) {
		if (statement.exportKind === "type" || statement.declaration.type === "TSTypeAliasDeclaration" || statement.declaration.type === "TSInterfaceDeclaration" || statement.declaration.type === "TSModuleDeclaration") return [];
		return readDeclarationRuntimeHookExportEntries(statement.declaration);
	}
	return statement.specifiers.filter((specifier) => !isTypeOnlyExportSpecifier$2(specifier, statement)).filter((specifier) => readExportedSpecifierName$2(specifier).startsWith("use")).map((specifier) => ({ node: specifier }));
}
function readDeclarationRuntimeHookExportEntries(declaration) {
	if (declaration.type === "VariableDeclaration") return readVariableDeclarationRuntimeHookExportEntries(declaration);
	return readDeclarationIdentifierNames(declaration).filter((name) => name.startsWith("use")).map(() => ({ node: declaration }));
}
function readVariableDeclarationRuntimeHookExportEntries(declaration) {
	return declaration.declarations.flatMap((declarator) => {
		return readPatternIdentifierNames(declarator.id).filter((name) => name.startsWith("use")).map(() => ({ node: declarator }));
	});
}
function isCanonicalHookOwnershipFile(filename, filenameStyle) {
	if (isStrictAreaAllowedSupportFile(filename)) return false;
	if (!isDirectChildOfAnyDirectory(filename, HOOK_DIRECTORY_NAMES)) return false;
	return isHookOwnershipFileStem(getFilenameWithoutExtension(filename), filenameStyle);
}
function readFirstLineReportLocation(node, sourceLines) {
	const nodeLocation = node.loc;
	if (nodeLocation.start.line === nodeLocation.end.line) return nodeLocation;
	const sourceLine = sourceLines[nodeLocation.start.line - 1];
	if (sourceLine === void 0) return nodeLocation;
	return {
		start: nodeLocation.start,
		end: {
			line: nodeLocation.start.line,
			column: sourceLine.length
		}
	};
}
const hookExportLocationConventionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require exported runtime bindings whose name starts with \"use\" to live in direct-child configured \"hooks/useThing.ts{,x}\" or \"hooks/use-thing.ts{,x}\" ownership files",
			guidance: "Export hooks from direct-child \"hooks/useThing.ts{,x}\" ownership files by default, or \"hooks/use-thing.ts{,x}\" when the shared config uses `FilenameStyle.DashCase`. Do not leak hook exports from unrelated modules."
		},
		schema: filenameStyleRuleSchema,
		messages: { misplacedHookExport: "Place exported hooks in direct-child \"hooks/{{expectedHookFilePattern}}\" files." }
	},
	create(context) {
		const sourceLines = context.sourceCode.getLines();
		const filenameStyle = readFilenameStyle(context.options);
		const expectedHookFilePattern = readHookFilePattern(filenameStyle);
		if (!ALLOWED_HOOK_EXTENSIONS.has(getExtension(context.filename)) || isStrictAreaAllowedSupportFile(context.filename)) return {};
		if (isCanonicalHookOwnershipFile(context.filename, filenameStyle)) return {};
		return { Program(node) {
			readRuntimeHookExportEntries(node).forEach((hookExportEntry) => {
				context.report({
					loc: readFirstLineReportLocation(hookExportEntry.node, sourceLines),
					node: hookExportEntry.node,
					messageId: "misplacedHookExport",
					data: { expectedHookFilePattern }
				});
			});
		} };
	}
};
// src/oxlint/rules/hooks-directory-file-convention.ts
function isAllowedHookOwnershipBasename(filename, filenameStyle) {
	const extension = getExtension(filename);
	if (extension !== ".ts" && extension !== ".tsx") return false;
	return isHookOwnershipFileStem(getFilenameWithoutExtension(filename), filenameStyle);
}
function isAllowedHooksDirectoryRelativePath(relativePath, filename, filenameStyle) {
	if (!relativePath) return false;
	if (relativePath.startsWith("__tests__/")) return true;
	if (relativePath.includes("/")) return false;
	if (isStrictAreaAllowedSupportFile(filename)) return true;
	return isAllowedHookOwnershipBasename(filename, filenameStyle);
}
const hooksDirectoryFileConventionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Restrict \"hooks\" directories to direct-child configured hook ownership files, exempt support basenames, and sibling \"__tests__\" trees",
			guidance: "Keep hook directories limited to direct-child ownership files named \"useThing.ts{,x}\" by default, or \"use-thing.ts{,x}\" when the shared config uses `FilenameStyle.DashCase`, plus approved support files."
		},
		schema: filenameStyleRuleSchema,
		messages: { invalidHooksDirectoryFile: "Only \"{{expectedHookFilePattern}}\", \"index.ts\", \"types.ts\", and \"__tests__/**\" are allowed in \"hooks/\"." }
	},
	create(context) {
		const filenameStyle = readFilenameStyle(context.options);
		const expectedHookFilePattern = readHookFilePattern(filenameStyle);
		return { Program(node) {
			const relativePath = readPathFromDirectory(context.filename, "hooks");
			if (relativePath === null) return;
			if (isAllowedHooksDirectoryRelativePath(relativePath, context.filename, filenameStyle)) return;
			context.report({
				node: readProgramReportNode(node),
				messageId: "invalidHooksDirectoryFile",
				data: { expectedHookFilePattern }
			});
		} };
	}
};
// src/oxlint/rules/hook-file-contract.ts
function readExportedSpecifierName$1(specifier) {
	if (specifier.exported.type === "Identifier") return specifier.exported.name;
	return String(specifier.exported.value);
}
function isTypeOnlyExportSpecifier$1(specifier, exportDeclaration) {
	return exportDeclaration.exportKind === "type" || specifier.exportKind === "type";
}
function isTypeOnlyExportNamedDeclaration(node) {
	if (node.declaration) return node.exportKind === "type" || isTypeDeclaration(node.declaration);
	return node.exportKind === "type" || node.specifiers.every((specifier) => isTypeOnlyExportSpecifier$1(specifier, node));
}
function readRuntimeExportEntries(program) {
	return program.body.flatMap((statement) => readStatementRuntimeExportEntries(statement));
}
function readStatementRuntimeExportEntries(statement) {
	if (statement.type === "ExportDefaultDeclaration") return [{
		kind: "default-export",
		name: readDefaultExportName(statement.declaration) ?? "default",
		node: statement
	}];
	if (statement.type === "TSExportAssignment") return [{
		kind: "default-export",
		name: "default",
		node: statement
	}];
	if (statement.type === "ExportAllDeclaration") {
		if (statement.exportKind === "type") return [];
		return [{
			kind: "export-all",
			node: statement
		}];
	}
	if (statement.type !== "ExportNamedDeclaration") return [];
	if (isTypeOnlyExportNamedDeclaration(statement)) return [];
	if (!statement.declaration) return statement.specifiers.filter((specifier) => !isTypeOnlyExportSpecifier$1(specifier, statement)).map((specifier) => ({
		kind: "indirect-export",
		name: readExportedSpecifierName$1(specifier),
		node: specifier
	}));
	return readDeclarationRuntimeExportEntries(statement.declaration);
}
function readDeclarationRuntimeExportEntries(declaration) {
	if (declaration.type === "FunctionDeclaration") return declaration.id ? [{
		kind: "function-declaration",
		name: declaration.id.name,
		node: declaration
	}] : [];
	if (declaration.type === "VariableDeclaration") return declaration.declarations.flatMap((declarator) => {
		return readPatternIdentifierNames(declarator.id).map((name) => ({
			kind: declaration.kind === "const" ? "const-variable" : "variable-declaration",
			name,
			node: declarator
		}));
	});
	if (declaration.type === "TSEnumDeclaration") return declaration.id ? [{
		kind: "enum-declaration",
		name: declaration.id.name,
		node: declaration
	}] : [];
	if (declaration.type === "ClassDeclaration") return declaration.id ? [{
		kind: "class-declaration",
		name: declaration.id.name,
		node: declaration
	}] : [];
	return [];
}
function isValidMainHookRuntimeExport(entry) {
	return entry.kind === "function-declaration" && entry.name?.startsWith("use") === true;
}
const hookFileContractRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require hook ownership files to export exactly one direct named hook function and allow only type-only secondary exports",
			guidance: "Use hook files only for the hook contract they own. Keep unrelated runtime exports and file roles out of hook ownership files."
		},
		schema: [],
		messages: {
			missingMainHookExport: "Export exactly one direct named runtime hook from this file. Keep type-only exports separate from the ownership export.",
			invalidMainHookExport: "Export the main hook as a direct named function declaration. Do not wrap it or bind it to a const.",
			unexpectedAdditionalRuntimeExport: "Move this runtime export to its own ownership file. Keep each hook ownership file focused on one hook contract."
		}
	},
	create(context) {
		if (isExemptSupportBasename(context.filename) || isInStoriesDirectory(context.filename) || isInTestsDirectory(context.filename)) return {};
		return { Program(node) {
			const rawRuntimeExportEntries = readRuntimeExportEntries(node);
			const validHookNames = rawRuntimeExportEntries.filter(isValidMainHookRuntimeExport).map((entry) => entry.name);
			const runtimeExportEntries = rawRuntimeExportEntries.filter((entry) => !(entry.kind === "default-export" && entry.name && validHookNames.includes(entry.name)));
			if (runtimeExportEntries.length === 0) {
				context.report({
					node: readProgramReportNode(node),
					messageId: "missingMainHookExport"
				});
				return;
			}
			const [mainRuntimeExportEntry, ...additionalRuntimeExportEntries] = runtimeExportEntries;
			if (!mainRuntimeExportEntry) return;
			if (!isValidMainHookRuntimeExport(mainRuntimeExportEntry)) context.report({
				node: mainRuntimeExportEntry.node,
				messageId: "invalidMainHookExport"
			});
			additionalRuntimeExportEntries.forEach((runtimeExportEntry) => {
				context.report({
					node: runtimeExportEntry.node,
					messageId: "unexpectedAdditionalRuntimeExport"
				});
			});
		} };
	}
};
// src/oxlint/rules/hook-file-naming-convention.ts
function isTypeOnlyExportSpecifier(specifier, exportDeclaration) {
	return exportDeclaration.exportKind === "type" || specifier.exportKind === "type";
}
function readExportedSpecifierName(specifier) {
	if (specifier.exported.type === "Identifier") return specifier.exported.name;
	return String(specifier.exported.value);
}
function readFirstRuntimeExportEntry(program) {
	for (const statement of program.body) {
		const exportEntry = readStatementRuntimeExportEntry(statement);
		if (exportEntry !== null) return exportEntry;
	}
	return null;
}
function readStatementRuntimeExportEntry(statement) {
	if (statement.type !== "ExportNamedDeclaration") return null;
	if (statement.declaration) {
		if (statement.exportKind === "type" || statement.declaration.type === "TSTypeAliasDeclaration" || statement.declaration.type === "TSInterfaceDeclaration" || statement.declaration.type === "TSModuleDeclaration") return null;
		if (statement.declaration.type === "VariableDeclaration") {
			const firstDeclarator = statement.declaration.declarations[0];
			if (!firstDeclarator || firstDeclarator.id.type !== "Identifier") return null;
			return {
				name: firstDeclarator.id.name,
				reportNode: firstDeclarator.id
			};
		}
		const declarationName = readDeclarationIdentifierNames(statement.declaration)[0];
		if (!declarationName) return null;
		return {
			name: declarationName,
			reportNode: "id" in statement.declaration && statement.declaration.id ? statement.declaration.id : statement.declaration
		};
	}
	const runtimeSpecifier = statement.specifiers.find((specifier) => !isTypeOnlyExportSpecifier(specifier, statement));
	if (!runtimeSpecifier) return null;
	return {
		name: readExportedSpecifierName(runtimeSpecifier),
		reportNode: runtimeSpecifier.exported.type === "Identifier" ? runtimeSpecifier.exported : runtimeSpecifier
	};
}
const hookFileNamingConventionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require hook ownership filenames to match their exported hook name in the configured \"useThing.ts{,x}\" or \"use-thing.ts{,x}\" form",
			guidance: "Name hook files after the exported hook using the `use...` contract. Use \"useThing.ts{,x}\" by default, or \"use-thing.ts{,x}\" when the shared config uses `FilenameStyle.DashCase`. Do not use filenames that hide or contradict hook ownership."
		},
		schema: filenameStyleRuleSchema,
		messages: {
			invalidHookFileName: "Rename this hook file to the configured {{expectedHookFilePattern}} form.",
			invalidHookExportName: "Rename this exported hook to the {{expectedHookExportPattern}} form.",
			mismatchedHookFileName: "Rename this file or exported hook so they match in the configured {{expectedHookFilePattern}} / {{expectedHookExportPattern}} form."
		}
	},
	create(context) {
		if (isExemptSupportBasename(context.filename) || isInStoriesDirectory(context.filename) || isInTestsDirectory(context.filename)) return {};
		const filenameStyle = readFilenameStyle(context.options);
		const expectedHookExportPattern = readHookExportPattern();
		const expectedHookFilePattern = readHookFilePattern(filenameStyle);
		return { Program(node) {
			const exportedHookEntry = readFirstRuntimeExportEntry(node);
			if (!exportedHookEntry) return;
			const { name: exportedHookName, reportNode } = exportedHookEntry;
			const expectedHookName = readExpectedHookNameFromFileStem(getFilenameWithoutExtension(context.filename), filenameStyle);
			if (!expectedHookName) {
				context.report({
					node: readProgramReportNode(node),
					messageId: "invalidHookFileName",
					data: { expectedHookFilePattern }
				});
				return;
			}
			if (!/^use[A-Z][A-Za-z0-9]*$/u.test(exportedHookName)) context.report({
				node: reportNode,
				messageId: "invalidHookExportName",
				data: { expectedHookExportPattern }
			});
			if (exportedHookName === expectedHookName) return;
			context.report({
				node: reportNode,
				messageId: "mismatchedHookFileName",
				data: {
					expectedHookExportPattern,
					expectedHookFilePattern
				}
			});
		} };
	}
};
// src/oxlint/rules/hook-test-file-convention.ts
function readRequiredTestsDirectoryPath(filename) {
	return join(dirname(filename), "__tests__");
}
function readRequiredHookTestFileName(filename) {
	return `${getFilenameWithoutExtension(filename)}${getBaseName(filename).endsWith(".tsx") ? ".test.tsx" : ".test.ts"}`;
}
const hookTestFileConventionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require every hook ownership file to have a matching test with the same basename and source extension under a sibling \"__tests__/\" directory",
			guidance: "Place hook tests under the adjacent `__tests__/` directory with the same basename and source extension: `.ts` hooks require `.test.ts`, and `.tsx` hooks require `.test.tsx`. Do not leave hook tests beside runtime hook files or in unrelated folders."
		},
		schema: [],
		messages: { missingHookTestFile: "Create the matching \".test.ts\" or \".test.tsx\" file under a sibling \"__tests__/\" directory, using the same extension as the hook source." }
	},
	create(context) {
		if (isExemptSupportBasename(context.filename) || isInStoriesDirectory(context.filename) || isInTestsDirectory(context.filename)) return {};
		return { Program(node) {
			const requiredTestsDirectoryPath = readRequiredTestsDirectoryPath(context.filename);
			const requiredTestFileName = readRequiredHookTestFileName(context.filename);
			if (findDescendantFilePath(requiredTestsDirectoryPath, requiredTestFileName)) return;
			context.report({
				node: readProgramReportNode(node),
				messageId: "missingHookTestFile"
			});
		} };
	}
};
// src/oxlint/rules/test-file-location-convention.ts
const TEST_FRAMEWORK_MODULES = /* @__PURE__ */ new Set([
	"@jest/globals",
	"bun:test",
	"node:test",
	"vitest"
]);
const TEST_IMPORT_NAMES = /* @__PURE__ */ new Set([
	"describe",
	"it",
	"test"
]);
const REQUIRED_TEST_FILE_NAME_PATTERN = /\.test\.tsx?$/u;
const SPEC_TEST_FILE_NAME_PATTERN = /\.spec\.tsx?$/u;
function readCallTargetName(node) {
	if (node.type === "Identifier") return node.name;
	if (node.type === "MemberExpression" && !node.computed && node.object.type === "Identifier" && node.property.type === "Identifier") return node.object.name;
	return null;
}
const testFileLocationConventionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require non-.spec test files to live under a sibling \"__tests__/\" directory and use the .test.ts/.test.tsx suffix",
			guidance: "Keep committed tests under `__tests__/` and name them `*.test.ts` or `*.test.tsx`. Move misplaced test files into the canonical test area."
		},
		schema: [],
		messages: {
			invalidTestFileName: "Rename this file to \"*.test.ts\" or \"*.test.tsx\".",
			missingTestsDirectory: "Place test files in a sibling \"__tests__/\" directory."
		}
	},
	create(context) {
		const testFunctionNames = /* @__PURE__ */ new Set();
		let hasTestDefinitionCall = false;
		return {
			ImportDeclaration(node) {
				if (!TEST_FRAMEWORK_MODULES.has(String(node.source?.value ?? ""))) return;
				node.specifiers.forEach((specifier) => {
					if (specifier.type !== "ImportSpecifier") return;
					if (specifier.imported.type !== "Identifier" || specifier.local.type !== "Identifier") return;
					if (!TEST_IMPORT_NAMES.has(specifier.imported.name)) return;
					testFunctionNames.add(specifier.local.name);
				});
			},
			CallExpression(node) {
				const callTargetName = readCallTargetName(node.callee);
				if (!callTargetName) return;
				if (!testFunctionNames.has(callTargetName)) return;
				hasTestDefinitionCall = true;
			},
			"Program:exit"(node) {
				const baseName = getBaseName(context.filename);
				if (SPEC_TEST_FILE_NAME_PATTERN.test(baseName)) return;
				if (!(hasTestDefinitionCall || REQUIRED_TEST_FILE_NAME_PATTERN.test(baseName))) return;
				const reportNode = readProgramReportNode(node);
				if (!isInTestsDirectory(context.filename)) context.report({
					node: reportNode,
					messageId: "missingTestsDirectory"
				});
				if (!REQUIRED_TEST_FILE_NAME_PATTERN.test(baseName)) context.report({
					node: reportNode,
					messageId: "invalidTestFileName"
				});
			}
		};
	}
};
// src/oxlint/rules/tests-directory-file-convention.ts
const ALLOWED_ROOT_TEST_FILES_PATTERN = /^[^/]+\.test\.tsx?$/u;
const ALLOWED_SUPPORT_FILES = /* @__PURE__ */ new Set([
	"fixtures.ts",
	"fixtures.tsx",
	"helpers.ts",
	"helpers.tsx"
]);
function isAllowedTestsDirectoryPath(relativePath) {
	if (relativePath.startsWith("fixtures/")) return true;
	if (ALLOWED_SUPPORT_FILES.has(relativePath)) return true;
	return ALLOWED_ROOT_TEST_FILES_PATTERN.test(relativePath);
}
const testsDirectoryFileConventionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Restrict __tests__ directory contents to tests, helpers, and fixtures",
			guidance: "Keep \"__tests__/\" limited to \"*.test.ts{,x}\", \"helpers.ts{,x}\", \"fixtures.ts{,x}\", and \"fixtures/\". Move runtime files and other support roles out of the test tree."
		},
		schema: [],
		messages: { invalidTestsDirectoryFile: "Only \"*.test.ts{,x}\", \"helpers.ts{,x}\", \"fixtures.ts{,x}\", and \"fixtures/**\" are allowed in \"__tests__/\"." }
	},
	create(context) {
		return { Program(node) {
			if (!isInTestsDirectory(context.filename)) return;
			const relativePath = readPathFromTestsDirectory(context.filename);
			if (!relativePath || isAllowedTestsDirectoryPath(relativePath)) return;
			context.report({
				node: readProgramReportNode(node),
				messageId: "invalidTestsDirectoryFile"
			});
		} };
	}
};
// src/oxlint/rules/fixture-file-contract.ts
const fixtureFileContractRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Only allow direct const fixture exports and function factory exports in nested \"fixtures.ts\" or \"fixtures.tsx\" entrypoints under \"__tests__/\" or \"stories/\"",
			guidance: "Use `fixtures.ts`, `fixtures.tsx`, or fixture support files only for shared fixture data and factories. Keep test execution logic and unrelated exports out of fixture entrypoints."
		},
		schema: [],
		messages: {
			unexpectedDefaultExport: "Use named exports only in nested \"fixtures.ts\" or \"fixtures.tsx\" entrypoints.",
			unexpectedExportDeclaration: "Export only \"const fixture_*\" bindings or \"function factory_*()\" declarations from nested \"fixtures.ts\" or \"fixtures.tsx\" entrypoints.",
			unexpectedExportList: "Inline the exported declaration in this nested fixture entrypoint. Do not use export lists or re-exports here.",
			unexpectedExportPattern: "Export fixture consts from direct identifiers only.",
			unexpectedVariableKind: "Export fixture bindings as \"const\"."
		}
	},
	create(context) {
		if (!isFixturesFile(context.filename)) return {};
		return {
			ExportAllDeclaration(node) {
				context.report({
					node,
					messageId: "unexpectedExportList"
				});
			},
			ExportDefaultDeclaration(node) {
				context.report({
					node,
					messageId: "unexpectedDefaultExport"
				});
			},
			ExportNamedDeclaration(node) {
				if (node.source || !node.declaration) {
					context.report({
						node,
						messageId: "unexpectedExportList"
					});
					return;
				}
				const declaration = node.declaration;
				if (declaration.type === "VariableDeclaration") {
					if (declaration.kind !== "const") {
						context.report({
							node: declaration,
							messageId: "unexpectedVariableKind"
						});
						return;
					}
					declaration.declarations.forEach((declarator) => {
						if (declarator.id.type === "Identifier") return;
						context.report({
							node: declarator.id,
							messageId: "unexpectedExportPattern"
						});
					});
					return;
				}
				if (declaration.type === "FunctionDeclaration" && declaration.id) return;
				context.report({
					node: declaration,
					messageId: "unexpectedExportDeclaration"
				});
			}
		};
	}
};
// src/oxlint/rules/fixture-export-naming-convention.ts
const fixtureExportNamingConventionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Enforce fixture_ and factory_ lowerCamelCase export names in the __tests__/fixtures or stories/fixtures entrypoint",
			guidance: "Name fixture exports with the repository fixture prefixes. Use `fixture_...` for data and `factory_...` for factories."
		},
		schema: [],
		messages: {
			invalidFactoryExportName: "Rename this factory export to the \"factory_<lowerCamelCase>\" form. Received \"{{ name }}\".",
			invalidFixtureExportName: "Rename this fixture export to the \"fixture_<lowerCamelCase>\" form. Received \"{{ name }}\"."
		}
	},
	create(context) {
		if (!isFixturesFile(context.filename)) return {};
		return { ExportNamedDeclaration(node) {
			const declaration = node.declaration;
			if (!declaration) return;
			if (declaration.type === "VariableDeclaration" && declaration.kind === "const") {
				declaration.declarations.forEach((declarator) => {
					if (declarator.id.type !== "Identifier") return;
					if (isFixtureConstName(declarator.id.name)) return;
					context.report({
						node: declarator.id,
						messageId: "invalidFixtureExportName",
						data: { name: declarator.id.name }
					});
				});
				return;
			}
			if (declaration.type !== "FunctionDeclaration" || !declaration.id) return;
			if (isFactoryFunctionName(declaration.id.name)) return;
			context.report({
				node: declaration.id,
				messageId: "invalidFactoryExportName",
				data: { name: declaration.id.name }
			});
		} };
	}
};
// src/oxlint/rules/fixture-export-type-contract.ts
function readRootQualifiedIdentifierName(node) {
	if (!node) return null;
	if (node.type === "Identifier") return node.name;
	if (node.type === "ThisExpression") return null;
	return readRootQualifiedIdentifierName(node.left);
}
function readTypeContractNodesForFixtureDeclarator(declarator) {
	const typeContractNodes = [];
	if (declarator.id.type === "Identifier" && declarator.id.typeAnnotation) typeContractNodes.push(declarator.id.typeAnnotation.typeAnnotation);
	if (declarator.init?.type === "TSSatisfiesExpression") typeContractNodes.push(declarator.init.typeAnnotation);
	return typeContractNodes;
}
function analyzeTypeContractNode(typeNode, importedTypeNames) {
	const state = {
		hasImportedTypeReference: false,
		hasAnyKeyword: false,
		hasUnknownKeyword: false
	};
	visitNode(typeNode);
	return state;
	function visitNode(node) {
		if (!node) return;
		if (node.type === "TSAnyKeyword") state.hasAnyKeyword = true;
		if (node.type === "TSUnknownKeyword") state.hasUnknownKeyword = true;
		if (node.type === "TSTypeReference") {
			const rootQualifiedIdentifierName = readRootQualifiedIdentifierName(node.typeName);
			if (rootQualifiedIdentifierName && importedTypeNames.has(rootQualifiedIdentifierName)) state.hasImportedTypeReference = true;
		}
		readChildNodes(node).forEach(visitNode);
	}
}
function readImportedTypeNames(program) {
	const importedTypeNames = /* @__PURE__ */ new Set();
	program.body.forEach((statement) => {
		if (statement.type !== "ImportDeclaration") return;
		statement.specifiers.forEach((specifier) => {
			if (specifier.local.type !== "Identifier") return;
			importedTypeNames.add(specifier.local.name);
		});
	});
	return importedTypeNames;
}
const fixtureExportTypeContractRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require __tests__/fixtures and stories/fixtures exports to use imported types and ban explicit any/unknown type contracts",
			guidance: "Give fixture exports explicit types that expose the intended contract. Do not rely on anonymous or implicit fixture shapes."
		},
		schema: [],
		messages: {
			forbiddenFactoryReturnTypeKeyword: "Replace \"{{ keyword }}\" with an imported concrete return type for factory export \"{{ name }}\". Do not use \"{{ keyword }}\" in fixture entrypoints.",
			forbiddenFixtureTypeKeyword: "Replace \"{{ keyword }}\" with an imported concrete type for fixture export \"{{ name }}\". Do not use \"{{ keyword }}\" in fixture entrypoints.",
			missingFactoryReturnTypeContract: "Add an explicit return type to factory export \"{{ name }}\" and make that return type an imported concrete type.",
			missingFixtureTypeContract: "Add a type annotation or satisfies clause to fixture export \"{{ name }}\" and make it reference an imported concrete type.",
			missingImportedFactoryReturnType: "Change the return type of factory export \"{{ name }}\" so it references at least one imported concrete type.",
			missingImportedFixtureType: "Change the type annotation or satisfies clause of fixture export \"{{ name }}\" so it references at least one imported concrete type."
		}
	},
	create(context) {
		if (!isFixturesFile(context.filename)) return {};
		let importedTypeNames = /* @__PURE__ */ new Set();
		return {
			Program(program) {
				importedTypeNames = readImportedTypeNames(program);
			},
			ExportNamedDeclaration(node) {
				const declaration = node.declaration;
				if (!declaration) return;
				if (declaration.type === "VariableDeclaration") {
					declaration.declarations.forEach((declarator) => {
						if (declarator.id.type !== "Identifier" || !isFixtureConstName(declarator.id.name)) return;
						const typeContractNodes = readTypeContractNodesForFixtureDeclarator(declarator);
						if (typeContractNodes.length === 0) {
							context.report({
								node: declarator.id,
								messageId: "missingFixtureTypeContract",
								data: { name: declarator.id.name }
							});
							return;
						}
						const typeContractAnalyses = typeContractNodes.map((typeContractNode) => {
							return analyzeTypeContractNode(typeContractNode, importedTypeNames);
						});
						if (typeContractAnalyses.some((typeContractAnalysis) => typeContractAnalysis.hasAnyKeyword)) {
							context.report({
								node: declarator.id,
								messageId: "forbiddenFixtureTypeKeyword",
								data: {
									name: declarator.id.name,
									keyword: "any"
								}
							});
							return;
						}
						if (typeContractAnalyses.some((typeContractAnalysis) => typeContractAnalysis.hasUnknownKeyword)) {
							context.report({
								node: declarator.id,
								messageId: "forbiddenFixtureTypeKeyword",
								data: {
									name: declarator.id.name,
									keyword: "unknown"
								}
							});
							return;
						}
						if (typeContractAnalyses.some((typeContractAnalysis) => typeContractAnalysis.hasImportedTypeReference)) return;
						context.report({
							node: declarator.id,
							messageId: "missingImportedFixtureType",
							data: { name: declarator.id.name }
						});
					});
					return;
				}
				if (declaration.type !== "FunctionDeclaration" || !declaration.id || !isFactoryFunctionName(declaration.id.name)) return;
				const returnTypeNode = declaration.returnType?.typeAnnotation;
				if (!returnTypeNode) {
					context.report({
						node: declaration.id,
						messageId: "missingFactoryReturnTypeContract",
						data: { name: declaration.id.name }
					});
					return;
				}
				const returnTypeAnalysis = analyzeTypeContractNode(returnTypeNode, importedTypeNames);
				if (returnTypeAnalysis.hasAnyKeyword) {
					context.report({
						node: declaration.id,
						messageId: "forbiddenFactoryReturnTypeKeyword",
						data: {
							name: declaration.id.name,
							keyword: "any"
						}
					});
					return;
				}
				if (returnTypeAnalysis.hasUnknownKeyword) {
					context.report({
						node: declaration.id,
						messageId: "forbiddenFactoryReturnTypeKeyword",
						data: {
							name: declaration.id.name,
							keyword: "unknown"
						}
					});
					return;
				}
				if (returnTypeAnalysis.hasImportedTypeReference) return;
				context.report({
					node: declaration.id,
					messageId: "missingImportedFactoryReturnType",
					data: { name: declaration.id.name }
				});
			}
		};
	}
};
// src/oxlint/rules/no-fixture-exports-outside-fixture-entrypoint.ts
const noFixtureExportsOutsideFixtureEntrypointRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Keep fixture declarations in nested \"fixtures.ts[x]\" files and allow only owned re-exports from \"fixtures/index.ts\" under \"__tests__/\" or \"stories/\"",
			guidance: "Declare shared fixtures in `fixtures.ts[x]` under `__tests__` or `stories`. A `fixtures/index.ts` barrel may re-export its own nested declaration files with unchanged named exports or bare wildcards; keep fixture exports inside that area."
		},
		schema: [],
		messages: { unexpectedFixtureExport: "Declare fixtures in nested \"fixtures.ts[x]\" files under \"__tests__/\" or \"stories/\". Re-export them only from their owning \"fixtures/index.ts\" barrel with unchanged names or a bare wildcard." }
	},
	create(context) {
		if (isFixturesFile(context.filename)) return {};
		const isFixtureBarrel = isFixturesBarrelFile(context.filename);
		return {
			ExportAllDeclaration(node) {
				const exportPath = node.source.value;
				if (!isFixtureBarrel && !isFixturesReExportPath(exportPath, context.filename)) return;
				if (!node.exported && node.exportKind === "value" && isAllowedFixturesReExportPath(exportPath, context.filename)) return;
				context.report({
					node,
					messageId: "unexpectedFixtureExport"
				});
			},
			ExportNamedDeclaration(node) {
				if (node.declaration) readDeclarationIdentifierNames(node.declaration).forEach((name) => {
					if (!isFixtureLikeName(name)) return;
					context.report({
						node: node.declaration,
						messageId: "unexpectedFixtureExport"
					});
				});
				const exportPath = node.source?.value;
				const isFixtureSource = exportPath !== void 0 && isFixturesReExportPath(exportPath, context.filename);
				const isOwnedSource = exportPath !== void 0 && isAllowedFixturesReExportPath(exportPath, context.filename);
				node.specifiers.forEach((specifier) => {
					if (specifier.type !== "ExportSpecifier") return;
					const localName = specifier.local.type === "Identifier" ? specifier.local.name : String(specifier.local.value);
					const exportedName = specifier.exported.type === "Identifier" ? specifier.exported.name : String(specifier.exported.value);
					if (isOwnedSource && node.exportKind === "value" && specifier.exportKind === "value" && isFixtureLikeName(localName) && localName === exportedName) return;
					if (!isFixtureBarrel && !isFixtureSource && !isFixtureLikeName(localName) && !isFixtureLikeName(exportedName)) return;
					context.report({
						node: specifier,
						messageId: "unexpectedFixtureExport"
					});
				});
			}
		};
	}
};
// src/oxlint/rules/no-inline-fixture-bindings-in-tests.ts
const noInlineFixtureBindingsInTestsRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow inline fixture_ and factory_ bindings inside test and story files",
			guidance: "Define shared fixtures in fixture support files and import them into tests or stories. Do not declare `fixture_` or `factory_` bindings inline inside consumer files."
		},
		schema: [],
		messages: { unexpectedInlineFixtureBinding: "Delete the inline \"{{ name }}\" declaration from this file and import it from a relative \"fixtures\" module under the same \"__tests__/\" or \"stories/\" tree instead." }
	},
	create(context) {
		if (!isFixtureConsumerFile(context.filename)) return {};
		return {
			FunctionDeclaration(node) {
				if (!node.id || !isFixtureLikeName(node.id.name)) return;
				context.report({
					node: node.id,
					messageId: "unexpectedInlineFixtureBinding",
					data: { name: node.id.name }
				});
			},
			VariableDeclarator(node) {
				readPatternIdentifierNames(node.id).forEach((name) => {
					if (!isFixtureLikeName(name)) return;
					context.report({
						node,
						messageId: "unexpectedInlineFixtureBinding",
						data: { name }
					});
				});
			}
		};
	}
};
// src/oxlint/rules/fixture-import-path-convention.ts
function readImportSpecifierNames(specifier) {
	if (specifier.type === "ImportSpecifier") return {
		importedName: specifier.imported.type === "Identifier" ? specifier.imported.name : String(specifier.imported.value),
		localName: specifier.local.type === "Identifier" ? specifier.local.name : "",
		isNamedImport: true
	};
	return {
		importedName: null,
		localName: specifier.local.type === "Identifier" ? specifier.local.name : "",
		isNamedImport: false
	};
}
const fixtureImportPathConventionRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Require test and story files to import fixture_ and factory_ bindings only as named imports from a relative \"fixtures\" module inside the same \"__tests__/\" or \"stories/\" tree",
			guidance: "Import fixtures through the canonical fixture entrypoint path. Do not reach into private fixture implementation files."
		},
		schema: [],
		messages: {
			invalidFixturesImportAlias: "Import fixture bindings from relative \"fixtures\" modules without renaming them.",
			invalidFixturesImportName: "Import only named \"fixture_*\" or \"factory_*\" bindings from relative \"fixtures\" modules.",
			invalidFixturesImportPath: "Import fixture bindings from relative \"fixtures\" modules in the same \"__tests__/\" or \"stories/\" tree.",
			invalidFixturesImportStyle: "Use named imports from relative \"fixtures\" modules."
		}
	},
	create(context) {
		if (!isFixtureConsumerFile(context.filename)) return {};
		return { ImportDeclaration(node) {
			const importPath = typeof node.source.value === "string" ? node.source.value : "";
			if (isAllowedFixturesImportPath(importPath, context.filename)) {
				if (node.specifiers.length === 0) {
					context.report({
						node,
						messageId: "invalidFixturesImportStyle"
					});
					return;
				}
				node.specifiers.forEach((specifier) => {
					const { importedName, localName, isNamedImport } = readImportSpecifierNames(specifier);
					if (!isNamedImport) {
						context.report({
							node: specifier,
							messageId: "invalidFixturesImportStyle"
						});
						return;
					}
					if (!importedName || !isFixtureLikeName(importedName)) {
						context.report({
							node: specifier,
							messageId: "invalidFixturesImportName"
						});
						return;
					}
					if (localName !== importedName) context.report({
						node: specifier,
						messageId: "invalidFixturesImportAlias"
					});
				});
				return;
			}
			node.specifiers.forEach((specifier) => {
				const { importedName, localName, isNamedImport } = readImportSpecifierNames(specifier);
				if (!(isNamedImport ? [importedName, localName].find((name) => typeof name === "string" && isFixtureLikeName(name)) : isFixtureLikeName(localName) ? localName : null)) return;
				context.report({
					node: specifier,
					messageId: "invalidFixturesImportPath"
				});
			});
		} };
	}
};
// src/oxlint/rules/no-local-type-declarations-in-fixture-files.ts
const DECLARATION_MESSAGE_ID_BY_TYPE = {
	TSEnumDeclaration: "unexpectedEnumDeclaration",
	TSInterfaceDeclaration: "unexpectedInterfaceDeclaration",
	TSTypeAliasDeclaration: "unexpectedTypeAliasDeclaration"
};
const noLocalTypeDeclarationsInFixtureFilesRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow local type aliases, interfaces, and enums anywhere in nested fixture files under \"__tests__/\" or \"stories/\"",
			guidance: "Do not declare new local types inside fixture files. Move shared contracts to their owning domain modules and import them."
		},
		schema: [],
		messages: {
			unexpectedEnumDeclaration: "Remove this local enum declaration from the fixture file. Define it elsewhere and import it here.",
			unexpectedInterfaceDeclaration: "Remove this local interface declaration from the fixture file. Define it elsewhere and import it here.",
			unexpectedTypeAliasDeclaration: "Remove this local type alias declaration from the fixture file. Define it elsewhere and import it here."
		}
	},
	create(context) {
		if (!isInFixturesArea(context.filename)) return {};
		return {
			TSEnumDeclaration(node) {
				context.report({
					node,
					messageId: DECLARATION_MESSAGE_ID_BY_TYPE[node.type]
				});
			},
			TSInterfaceDeclaration(node) {
				context.report({
					node,
					messageId: DECLARATION_MESSAGE_ID_BY_TYPE[node.type]
				});
			},
			TSTypeAliasDeclaration(node) {
				context.report({
					node,
					messageId: DECLARATION_MESSAGE_ID_BY_TYPE[node.type]
				});
			}
		};
	}
};
// src/oxlint/rules/single-fixture-entrypoint.ts
const FIXTURE_ENTRYPOINT_CANDIDATE_KEYS = [
	"fixtures.ts",
	"fixtures.tsx",
	"fixtures/"
];
function readFixtureDirectoryMatch(filename) {
	const testsRelativePath = readPathFromTestsDirectory(filename);
	if (testsRelativePath !== null) return {
		directoryLabel: "__tests__",
		relativePath: testsRelativePath
	};
	const storiesRelativePath = readPathFromStoriesDirectory(filename);
	if (storiesRelativePath !== null) return {
		directoryLabel: "stories",
		relativePath: storiesRelativePath
	};
	return null;
}
function readFixtureEntrypointCandidateKey(filename) {
	const fixtureDirectoryMatch = readFixtureDirectoryMatch(filename);
	if (!fixtureDirectoryMatch) return null;
	const relativePathSegments = fixtureDirectoryMatch.relativePath.split("/").filter(Boolean);
	const lastPathSegment = relativePathSegments.at(-1);
	if (lastPathSegment === "fixtures.ts" || lastPathSegment === "fixtures.tsx") return lastPathSegment;
	if (relativePathSegments.includes("fixtures")) return "fixtures/";
	return null;
}
function readFixtureSupportDirectoryPath(filename) {
	const fixtureDirectoryMatch = readFixtureDirectoryMatch(filename);
	if (!fixtureDirectoryMatch) return null;
	const relativePathSegments = fixtureDirectoryMatch.relativePath.split("/").filter(Boolean);
	const fixtureFileIndex = relativePathSegments.findLastIndex((pathSegment) => pathSegment === "fixtures.ts" || pathSegment === "fixtures.tsx");
	const fixtureDirectoryIndex = relativePathSegments.lastIndexOf("fixtures");
	const fixtureSegmentIndex = fixtureFileIndex === -1 ? fixtureDirectoryIndex : fixtureFileIndex;
	if (fixtureSegmentIndex === -1) return null;
	const levelsToAscend = relativePathSegments.length - fixtureSegmentIndex;
	let currentPath = filename;
	for (let levelIndex = 0; levelIndex < levelsToAscend; levelIndex += 1) currentPath = dirname(currentPath);
	return currentPath;
}
function readFixtureSupportDirectoryLabel(filename) {
	return readFixtureDirectoryMatch(filename)?.directoryLabel ?? null;
}
function isExistingDirectory(path) {
	return existsSync(path) && statSync(path).isDirectory();
}
function readExistingFixtureEntrypointCandidateKeys(fixtureSupportDirectoryPath) {
	return FIXTURE_ENTRYPOINT_CANDIDATE_KEYS.filter((candidateKey) => {
		if (candidateKey === "fixtures/") return isExistingDirectory(join(fixtureSupportDirectoryPath, "fixtures"));
		return existsSync(join(fixtureSupportDirectoryPath, candidateKey));
	});
}
const singleFixtureEntrypointRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Allow only one fixture entrypoint shape per fixture-support directory under \"__tests__\" or \"stories\" so imports from \"./fixtures\" stay unambiguous",
			guidance: "Keep each fixture area behind a single entrypoint. Consolidate scattered fixture exports so consumers import from one canonical fixture module."
		},
		schema: [],
		messages: { conflictingFixtureEntrypoints: "Use exactly one fixture entrypoint shape per fixture-support directory." }
	},
	create(context) {
		const currentCandidateKey = readFixtureEntrypointCandidateKey(context.filename);
		if (!currentCandidateKey) return {};
		const fixtureSupportDirectoryPath = readFixtureSupportDirectoryPath(context.filename);
		const directoryLabel = readFixtureSupportDirectoryLabel(context.filename);
		if (!fixtureSupportDirectoryPath || !directoryLabel) return {};
		const existingCandidateKeys = readExistingFixtureEntrypointCandidateKeys(fixtureSupportDirectoryPath);
		if (existingCandidateKeys.length <= 1 || currentCandidateKey !== existingCandidateKeys[0]) return {};
		return { Program(node) {
			context.report({
				node: readProgramReportNode(node),
				messageId: "conflictingFixtureEntrypoints"
			});
		} };
	}
};
// src/oxlint/rules/no-lint-disable-comments.ts
const noLintDisableCommentsRule = {
	meta: {
		type: "problem",
		docs: {
			description: "Disallow inline lint-disable comments for eslint and oxlint",
			guidance: "Fix policy violations in code instead of silencing the linter. Do not commit eslint or oxlint disable comments."
		},
		schema: [],
		messages: { unexpectedLintDisableComment: "Do not use inline lint-disable comments. Fix the code to satisfy the shared policy instead of bypassing it locally." }
	},
	create(context) {
		return { Program() {
			context.sourceCode.getAllComments().forEach((comment) => {
				const value = comment.value.trim();
				if (value.startsWith("eslint-disable") || value.startsWith("eslint-enable") || value.startsWith("oxlint-disable") || value.startsWith("oxlint-enable")) context.report({
					loc: comment.loc,
					messageId: "unexpectedLintDisableComment"
				});
			});
		} };
	}
};
// src/oxlint/rules/no-classname-style-props-outside-component-globs.ts
const noClassNameStylePropsOutsideComponentGlobsRuleModule = {
	meta: {
		type: "problem",
		docs: {
			description: "Ban className and style props outside canonical component areas in TSX files, and ban them on custom components everywhere",
			guidance: "Keep `className` and `style` props only on raw HTML elements inside component-owned TSX files in canonical component areas. Custom/capitalized components must not accept `className` or `style` props in any file."
		},
		schema: [],
		messages: {
			noClassNameOrStylePropOutsideComponentDirectory: "Move styling into a component ownership file. Expose necessary variants instead of passing styling props here.",
			noClassNameOrStylePropOnCustomComponent: "Use layout components or variant props instead of passing className or style."
		}
	},
	create(context) {
		return { JSXAttribute(node) {
			if (node.name.type !== "JSXIdentifier") return;
			if (node.name.name !== "className" && node.name.name !== "style") return;
			const openingElement = node.parent;
			if (!openingElement || openingElement.type !== "JSXOpeningElement") return;
			if (!isIntrinsicElementName(openingElement.name)) {
				context.report({
					node: node.name,
					messageId: "noClassNameOrStylePropOnCustomComponent"
				});
				return;
			}
			if (isStoryOrTestTsxFile(context.filename)) return;
			if (isInComponentOwnershipDirectory(context.filename)) return;
			context.report({
				node: node.name,
				messageId: "noClassNameOrStylePropOutsideComponentDirectory"
			});
		} };
	}
};
// src/oxlint/rules/no-intrinsic-elements-outside-component-globs.ts
const noIntrinsicElementsOutsideComponentGlobsRuleModule = {
	meta: {
		type: "problem",
		docs: {
			description: "Ban intrinsic JSX elements outside canonical component areas in TSX files",
			guidance: `Keep raw intrinsic JSX only in component-owned TSX files inside "components/", "templates/", or "layouts/". Outside that surface, compose imported components instead of writing DOM markup directly.`
		},
		schema: [],
		messages: { noIntrinsicElementOutsideComponentDirectory: `Raw DOM markup only allowed inside component ownership files in ${COMPONENT_OWNERSHIP_DIRECTORY_NAMES.map((directoryName) => `"${directoryName}/"`).join(", ").replace(/, ([^,]+)$/u, ", or $1")}.` }
	},
	create(context) {
		if (isStoryOrTestTsxFile(context.filename)) return {};
		if (isInComponentOwnershipDirectory(context.filename)) return {};
		return { JSXOpeningElement(node) {
			if (!isIntrinsicElementName(node.name)) return;
			context.report({
				node: node.name,
				messageId: "noIntrinsicElementOutsideComponentDirectory"
			});
		} };
	}
};
// src/oxlint/rules/no-arbitrary-child-selectors.ts
const ARBITRARY_CUSTOM_COMPONENT_SELECTOR_REGEX = /\[&[^\s]*[A-Z][A-Za-z0-9]*/;
const ARBITRARY_CHILD_SELECTOR_REGEX = /\[&[^\s]*[_>~+*]/;
const CSS_VARIABLE_OVERRIDE_REGEX = /\[--[a-zA-Z0-9_-]+:/;
function hasArbitraryChildSelectorRegex(node, regex) {
	if (node.type === "Literal" && typeof node.value === "string") return regex.test(node.value);
	if (node.type === "TemplateElement") {
		const value = node.value.cooked ?? node.value.raw;
		return regex.test(value);
	}
	for (const child of readChildNodes(node)) if (hasArbitraryChildSelectorRegex(child, regex)) return true;
	return false;
}
function hasCssVariableStyleProperty(node) {
	if (node.type !== "JSXExpressionContainer" || node.expression.type !== "ObjectExpression") return false;
	return node.expression.properties.some((prop) => {
		if (prop.type !== "Property") return false;
		if (prop.key.type === "Identifier" && prop.key.name.startsWith("--")) return true;
		if (prop.key.type === "Literal" && typeof prop.key.value === "string" && prop.key.value.startsWith("--")) return true;
		return false;
	});
}
function findClassJSXAttribute(node) {
	let current = node.parent;
	while (current) {
		if (current.type === "JSXAttribute" && current.name.type === "JSXIdentifier" && (current.name.name === "className" || current.name.name === "class")) return current;
		current = current.parent;
	}
	return null;
}
// src/oxlint/plugin.ts
const plugin = new Proxy({
	meta: { name: "@alexgorbatchev" },
	rules: {
		"testid-naming-convention": testIdNamingConventionRule,
		"no-react-create-element": noReactCreateElementRule,
		"require-component-root-testid": requireComponentRootTestIdRule,
		"no-non-running-tests": noNonRunningTestsRule,
		"no-conditional-logic-in-tests": noConditionalLogicInTestsRule,
		"no-throw-in-tests": noThrowInTestsRule,
		"require-template-indent": requireTemplateIndentRule,
		"no-module-mocking": noModuleMockingRule,
		"no-test-file-exports": noTestFileExportsRule,
		"no-imports-from-tests-directory": noImportsFromTestsDirectoryRule,
		"index-file-contract": indexFileContractRule,
		"no-type-imports-from-constants": noTypeImportsFromConstantsRule,
		"no-type-exports-from-constants": noTypeExportsFromConstantsRule,
		"no-value-exports-from-types": noValueExportsFromTypesRule,
		"interface-naming-convention": interfaceNamingConventionRule,
		"no-i-prefixed-type-aliases": noIPrefixedTypeAliasesRule,
		"no-direct-interface-to-type-assignment": noDirectInterfaceToTypeAssignmentRule,
		"no-trivial-forwarding-function": noTrivialForwardingFunctionRule,
		"no-inline-type-expressions": noInlineTypeExpressionsRule,
		"no-inline-type-imports": noInlineTypeImportsRule,
		"component-file-location-convention": componentFileLocationConventionRule,
		"component-directory-file-convention": componentDirectoryFileConventionRule,
		"component-file-contract": componentFileContractRule,
		"component-file-naming-convention": componentFileNamingConventionRule,
		"component-story-file-convention": componentStoryFileConventionRule,
		"stories-directory-file-convention": storiesDirectoryFileConventionRule,
		"story-file-location-convention": storyFileLocationConventionRule,
		"story-meta-type-annotation": storyMetaTypeAnnotationRule,
		"story-title-convention": storyTitleConventionRule,
		"story-export-contract": storyExportContractRule,
		"hook-export-location-convention": hookExportLocationConventionRule,
		"hooks-directory-file-convention": hooksDirectoryFileConventionRule,
		"hook-file-contract": hookFileContractRule,
		"hook-file-naming-convention": hookFileNamingConventionRule,
		"hook-test-file-convention": hookTestFileConventionRule,
		"test-file-location-convention": testFileLocationConventionRule,
		"tests-directory-file-convention": testsDirectoryFileConventionRule,
		"fixture-file-contract": fixtureFileContractRule,
		"fixture-export-naming-convention": fixtureExportNamingConventionRule,
		"fixture-export-type-contract": fixtureExportTypeContractRule,
		"no-fixture-exports-outside-fixture-entrypoint": noFixtureExportsOutsideFixtureEntrypointRule,
		"no-inline-fixture-bindings-in-tests": noInlineFixtureBindingsInTestsRule,
		"fixture-import-path-convention": fixtureImportPathConventionRule,
		"no-local-type-declarations-in-fixture-files": noLocalTypeDeclarationsInFixtureFilesRule,
		"single-fixture-entrypoint": singleFixtureEntrypointRule,
		"no-lint-disable-comments": noLintDisableCommentsRule,
		"no-classname-style-props-outside-component-globs": noClassNameStylePropsOutsideComponentGlobsRuleModule,
		"no-intrinsic-elements-outside-component-globs": noIntrinsicElementsOutsideComponentGlobsRuleModule,
		"no-arbitrary-child-selectors": {
			meta: {
				type: "problem",
				docs: {
					description: "Ban arbitrary child and sibling selectors targeting custom components",
					guidance: "Do not use arbitrary child or sibling selectors to target custom components (such as targeting custom elements or nesting tags when wrapping a custom component). Add proper variant props or sub-component slots to the target component instead."
				},
				schema: [],
				messages: {
					noArbitraryChildSelector: "Use explicit variant props or visual primitives on custom components instead of targeting them with arbitrary selectors.",
					noArbitraryChildSelectorOnCustomComponent: "Use explicit variant props on the custom component instead of targeting its nested descendants or overriding its custom properties from the outside."
				}
			},
			create(context) {
				const reportedAttributes = /* @__PURE__ */ new Set();
				function checkNode(node, value) {
					if (ARBITRARY_CUSTOM_COMPONENT_SELECTOR_REGEX.test(value)) {
						const classAttribute = findClassJSXAttribute(node);
						if (classAttribute) {
							if (!reportedAttributes.has(classAttribute)) {
								reportedAttributes.add(classAttribute);
								context.report({
									node: classAttribute.name,
									messageId: "noArbitraryChildSelector"
								});
							}
						} else context.report({
							node,
							messageId: "noArbitraryChildSelector"
						});
					}
				}
				return {
					JSXElement(node) {
						if (!isIntrinsicElementName(node.openingElement.name)) return;
						if (!node.children.some((child) => child.type === "JSXElement" && !isIntrinsicElementName(child.openingElement.name))) return;
						const stylingAttribute = node.openingElement.attributes.find((attr) => attr.type === "JSXAttribute" && attr.name.type === "JSXIdentifier" && (attr.name.name === "className" || attr.name.name === "class" || attr.name.name === "style"));
						if (!stylingAttribute || !stylingAttribute.value) return;
						let isViolation = false;
						if (stylingAttribute.name.name === "style") isViolation = hasCssVariableStyleProperty(stylingAttribute.value);
						else isViolation = hasArbitraryChildSelectorRegex(stylingAttribute.value, ARBITRARY_CHILD_SELECTOR_REGEX) || hasArbitraryChildSelectorRegex(stylingAttribute.value, CSS_VARIABLE_OVERRIDE_REGEX);
						if (isViolation) context.report({
							node: stylingAttribute.name,
							messageId: "noArbitraryChildSelectorOnCustomComponent"
						});
					},
					Literal(node) {
						if (typeof node.value === "string") checkNode(node, node.value);
					},
					TemplateElement(node) {
						checkNode(node, node.value.cooked ?? node.value.raw);
					}
				};
			}
		}
	}
}, { get(target, property, receiver) {
	printPackageUsageNoticeOnce();
	return Reflect.get(target, property, receiver);
} });
export { plugin as t };
