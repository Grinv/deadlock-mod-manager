import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crateTestArgs } from "../test-rust.mjs";

test("tests every crate under packages/ and locks only crates with a committed Cargo.lock", () => {
  const root = mkdtempSync(join(tmpdir(), "test-rust-"));
  try {
    const packages: [string, string[]][] = [
      ["committed-lock", ["Cargo.toml", "Cargo.lock"]],
      ["local-lock", ["Cargo.toml", "Cargo.lock"]],
      ["no-lock", ["Cargo.toml"]],
      ["typescript-only", ["package.json"]],
    ];
    for (const [name, files] of packages) {
      mkdirSync(join(root, "packages", name), { recursive: true });
      for (const file of files)
        writeFileSync(join(root, "packages", name, file), "");
    }
    expect(
      crateTestArgs(root, new Set(["packages/committed-lock/Cargo.lock"])),
    ).toEqual([
      [
        "test",
        "--manifest-path",
        "packages/committed-lock/Cargo.toml",
        "--locked",
      ],
      ["test", "--manifest-path", "packages/local-lock/Cargo.toml"],
      ["test", "--manifest-path", "packages/no-lock/Cargo.toml"],
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
