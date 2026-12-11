import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Cargo arguments for every crate under packages/, so a new crate is tested
 * without listing it anywhere.
 * @param {string} repoRoot
 * @param {Set<string>} trackedLockfiles repo-relative paths of committed Cargo.lock files
 * @returns {string[][]}
 */
export function crateTestArgs(repoRoot, trackedLockfiles) {
  return readdirSync(join(repoRoot, "packages"), { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        existsSync(join(repoRoot, "packages", entry.name, "Cargo.toml")),
    )
    .map((entry) => entry.name)
    .sort()
    .map((name) => {
      const args = ["test", "--manifest-path", `packages/${name}/Cargo.toml`];
      // Library crates such as dmp-parser gitignore their local Cargo.lock.
      if (trackedLockfiles.has(`packages/${name}/Cargo.lock`))
        args.push("--locked");
      return args;
    });
}

function trackedLockfiles() {
  const result = spawnSync("git", ["ls-files", "--", "packages/*/Cargo.lock"], {
    cwd: root,
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(`git ls-files failed: ${result.stderr}`);
  return new Set(result.stdout.split("\n").filter(Boolean));
}

function main() {
  const inActions = Boolean(process.env.GITHUB_ACTIONS);
  const failed = [];
  for (const args of crateTestArgs(root, trackedLockfiles())) {
    const command = `cargo ${args.join(" ")}`;
    console.info(inActions ? `::group::${command}` : command);
    const result = spawnSync("cargo", args, { cwd: root, stdio: "inherit" });
    if (inActions) console.info("::endgroup::");
    if (result.error) throw result.error;
    if (result.status !== 0) failed.push(args[2]);
  }
  if (failed.length) {
    console.error(`Rust tests failed in: ${failed.join(", ")}`);
    process.exitCode = 1;
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main();
}
