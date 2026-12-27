import { execa } from "execa";
import { readCheckoutFiles } from "./readCheckoutFiles.ts";

export async function runCheckoutTool(root: string, args: readonly string[]): Promise<number> {
  const [tool, ...options] = args;
  if (tool !== "lint" && tool !== "fmt") throw new Error("Expected the lint or fmt checkout tool");
  const files = await readCheckoutFiles(root);
  if (files.length === 0) throw new Error("No regular files belong to this checkout");
  // The checkout holds files that have no formatter, such as LICENSE and the justfile.
  const fileHandling = tool === "fmt" ? ["--ignore-unknown", "--no-error-on-unmatched-pattern"] : [];
  const result = await execa(process.execPath, [tool, "--no-script", ...fileHandling, ...options, "--", ...files], {
    cwd: root,
    stdio: "inherit",
    killDescendants: true,
    reject: false,
  });
  return result.exitCode ?? 1;
}

if (import.meta.main) {
  try {
    process.exitCode = await runCheckoutTool(process.cwd(), process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
