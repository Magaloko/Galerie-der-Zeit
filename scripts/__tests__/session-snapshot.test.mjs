import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../session-snapshot.sh", import.meta.url));
const tempDirs = [];
// Git Bash understands Windows checkout paths; the system bash may launch WSL.
const bash = process.platform === "win32"
  ? join(execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(), "..", "..", "..", "bin", "bash.exe")
  : "bash";

function run(cwd, command, args = []) {
  return execFileSync(command, args, { cwd, encoding: "utf8" });
}

function createRepo(logName = "SESSION_LOG.md") {
  const dir = mkdtempSync(join(tmpdir(), "gdt-session-snapshot-"));
  tempDirs.push(dir);
  run(dir, "git", ["init", "-q"]);
  run(dir, "git", ["config", "user.email", "test@example.invalid"]);
  run(dir, "git", ["config", "user.name", "Snapshot Test"]);
  writeFileSync(join(dir, logName), [
    "# Session",
    "<!-- AUTO-SNAPSHOT-START -->",
    "alt",
    "<!-- AUTO-SNAPSHOT-END -->",
    "",
  ].join("\n"));
  writeFileSync(join(dir, "docs.md"), "alt\n");
  run(dir, "git", ["add", "."]);
  run(dir, "git", ["commit", "-qm", "initial"]);
  writeFileSync(join(dir, "docs.md"), "neu\n");
  run(dir, "git", ["add", "docs.md"]);
  return dir;
}

function expectSelfStatusOmitted(dir) {
  run(dir, bash, [script, "refresh"]);
  const result = readFileSync(join(dir, "SESSION_LOG.md"), "utf8").replace(/\r\n/g, "\n");
  const workingTree = result.match(/\*\*Working Tree:\*\*[\s\S]*?```text\n([\s\S]*?)\n```/)?.[1];
  expect(workingTree).toBeDefined();
  expect(workingTree).toContain("M  docs.md");
  expect(workingTree).not.toContain("SESSION_LOG.md");
  expect(result).toContain("selbstreferenzielle Snapshot-Datei nicht aufgeführt");
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("session-snapshot refresh", () => {
  it("filtert einen nur unstaged geänderten SESSION_LOG", () => {
    const dir = createRepo();
    writeFileSync(join(dir, "SESSION_LOG.md"), readFileSync(join(dir, "SESSION_LOG.md"), "utf8") + "unstaged\n");
    expectSelfStatusOmitted(dir);
  });

  it("filtert einen staged und unstaged geänderten SESSION_LOG", () => {
    const dir = createRepo();
    writeFileSync(join(dir, "SESSION_LOG.md"), readFileSync(join(dir, "SESSION_LOG.md"), "utf8") + "staged\n");
    run(dir, "git", ["add", "SESSION_LOG.md"]);
    writeFileSync(join(dir, "SESSION_LOG.md"), readFileSync(join(dir, "SESSION_LOG.md"), "utf8") + "unstaged\n");
    expectSelfStatusOmitted(dir);
  });

  it("filtert einen staged Rename zu SESSION_LOG", () => {
    const dir = createRepo("OLD_LOG.md");
    run(dir, "git", ["mv", "OLD_LOG.md", "SESSION_LOG.md"]);
    expectSelfStatusOmitted(dir);
  });
});
