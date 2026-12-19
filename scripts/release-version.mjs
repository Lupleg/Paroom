import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function parseVersion(value) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(value);
  if (!match) {
    throw new Error(`Version must look like 0.1.0, got ${value}`);
  }
  return match.slice(1).map(Number);
}

export function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) {
      return a[index] - b[index];
    }
  }
  return 0;
}

export function bumpPatch(version) {
  const [major, minor, patch] = parseVersion(version);
  return `${major}.${minor}.${patch + 1}`;
}

export function nextReleaseVersion(configured, released) {
  parseVersion(configured);
  const published = released.filter((version) => /^\d+\.\d+\.\d+$/.test(version));
  if (published.length === 0) {
    return configured;
  }
  const highest = published.slice().sort(compareVersions).at(-1);
  if (compareVersions(configured, highest) > 0) {
    return configured;
  }
  return bumpPatch(highest);
}

function readJson(relativePath) {
  return JSON.parse(readFileSync(path.join(root, relativePath), "utf8"));
}

function writeJson(relativePath, value) {
  writeFileSync(path.join(root, relativePath), `${JSON.stringify(value, null, 2)}\n`);
}

export function configuredVersion() {
  return readJson("src-tauri/tauri.conf.json").version;
}

export function writeVersion(version) {
  parseVersion(version);

  const packageJson = readJson("package.json");
  packageJson.version = version;
  writeJson("package.json", packageJson);

  const packageLock = readJson("package-lock.json");
  packageLock.version = version;
  if (packageLock.packages?.[""]) {
    packageLock.packages[""].version = version;
  }
  writeJson("package-lock.json", packageLock);

  const tauri = readJson("src-tauri/tauri.conf.json");
  tauri.version = version;
  writeJson("src-tauri/tauri.conf.json", tauri);

  const cargoTomlPath = path.join(root, "src-tauri/Cargo.toml");
  const cargoToml = readFileSync(cargoTomlPath, "utf8").replace(
    /^version = "[^"]+"/m,
    `version = "${version}"`,
  );
  writeFileSync(cargoTomlPath, cargoToml);

  const cargoLockPath = path.join(root, "src-tauri/Cargo.lock");
  const cargoLock = readFileSync(cargoLockPath, "utf8").replace(
    /(\[\[package\]\]\nname = "paroom"\nversion = ")[^"]+(")/,
    `$1${version}$2`,
  );
  writeFileSync(cargoLockPath, cargoLock);
}

function releasedVersions() {
  const result = spawnSync("gh", ["release", "list", "--limit", "200", "--json", "tagName"], {
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(result.stderr.trim() || "Could not list GitHub releases.");
  }
  const releases = JSON.parse(result.stdout || "[]");
  return releases
    .map((release) => String(release.tagName ?? "").replace(/^v/, ""))
    .filter((version) => /^\d+\.\d+\.\d+$/.test(version));
}

function selfTest() {
  const cases = [
    [nextReleaseVersion("0.1.0", []), "0.1.0"],
    [nextReleaseVersion("0.1.0", ["0.1.0"]), "0.1.1"],
    [nextReleaseVersion("0.1.0", ["0.1.0", "0.1.4"]), "0.1.5"],
    [nextReleaseVersion("0.2.0", ["0.1.9"]), "0.2.0"],
    [bumpPatch("0.1.9"), "0.1.10"],
  ];
  for (const [actual, expected] of cases) {
    if (actual !== expected) {
      throw new Error(`Expected ${expected}, got ${actual}`);
    }
  }
}

const command = process.argv[2];

if (command === "--self-test") {
  selfTest();
  process.stdout.write("release version checks passed\n");
} else if (command === "--next") {
  process.stdout.write(`${nextReleaseVersion(configuredVersion(), releasedVersions())}\n`);
} else if (command === "--write") {
  const version = process.argv[3];
  if (!version) {
    throw new Error("Pass the version to write, for example --write 0.1.1");
  }
  writeVersion(version);
  process.stdout.write(`${version}\n`);
} else if (!command) {
  process.stdout.write(`${configuredVersion()}\n`);
} else {
  throw new Error("Use --next, --write <version>, or --self-test");
}
