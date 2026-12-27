import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type SemanticFixRuntimePaths = {
  lintConfigPath: string;
  bunExecutablePath: string;
  tscExecutablePath: string;
};

const require = createRequire(import.meta.url);

function readInstalledPackageRootPath(packageName: string, resolutionFailureMessage: string): string {
  try {
    const packageJsonPath = require.resolve(`${packageName}/package.json`);
    return dirname(packageJsonPath);
  } catch {
    throw new Error(resolutionFailureMessage);
  }
}

export function readSemanticFixRuntimePaths(): SemanticFixRuntimePaths {
  let tscPackageRootPath: string;
  try {
    tscPackageRootPath = readInstalledPackageRootPath("@typescript/native", "");
  } catch {
    tscPackageRootPath = readInstalledPackageRootPath(
      "typescript",
      'Missing peer dependency "typescript" or "@typescript/native". Install typescript 7+ (or use the @typescript/native alias) in the consuming project to use the semantic-fix CLI.',
    );
  }

  return {
    lintConfigPath: fileURLToPath(
      new URL(
        import.meta.url.endsWith("/readSemanticFixRuntimePaths.ts")
          ? "../oxlint/oxlint.config.ts"
          : "../semantic-fix-config.js",
        import.meta.url,
      ),
    ),
    bunExecutablePath: process.execPath,
    tscExecutablePath: resolve(tscPackageRootPath, "bin/tsc"),
  };
}
