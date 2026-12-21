import { execFileSync } from "node:child_process";
import {
  access,
  cp,
  mkdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildClientModules } from "./client/build.mjs";
import { verifyAllBundles } from "./tools/verify-bundle.mjs";

const repoRoot = path.dirname(fileURLToPath(import.meta.url));

const allTargets = [
  { platform: "windows", arch: "x64", goos: "windows", goarch: "amd64", ext: ".exe" },
  { platform: "linux", arch: "x64", goos: "linux", goarch: "amd64", ext: "" },
  { platform: "darwin", arch: "x64", goos: "darwin", goarch: "amd64", ext: "" },
  { platform: "darwin", arch: "arm64", goos: "darwin", goarch: "arm64", ext: "" },
];

function currentTarget() {
  const platform =
    process.platform === "win32"
      ? "windows"
      : process.platform === "darwin"
        ? "darwin"
        : "linux";
  const arch = process.arch === "arm64" ? "arm64" : "x64";
  const matched = allTargets.find(
    (target) => target.platform === platform && target.arch === arch,
  );
  if (!matched) {
    throw new Error(`Unsupported host target ${process.platform}/${process.arch}`);
  }
  return matched;
}

function parseArgs(argv) {
  const options = {
    all: false,
    skipPack: false,
    outputDir: path.join(repoRoot, "dist"),
    liyanBin: process.env.LIYAN_CLI || "liyan",
    liyanExplicit: Boolean(process.env.LIYAN_CLI),
  };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--all") {
      options.all = true;
    } else if (token === "--skip-pack") {
      options.skipPack = true;
    } else if (token === "--output-dir" && argv[index + 1]) {
      options.outputDir = path.resolve(argv[++index]);
    } else if (token === "--liyan" && argv[index + 1]) {
      options.liyanBin = argv[++index];
      options.liyanExplicit = true;
    } else {
      throw new Error(
        "Usage: node build.mjs [--all] [--skip-pack] [--liyan <path>] [--output-dir <dir>]",
      );
    }
  }
  return options;
}

async function pathExists(targetPath) {
  try {
    await access(targetPath);
    return true;
  } catch {
    return false;
  }
}

function hasLiyanCli(liyanBin) {
  try {
    execFileSync(liyanBin, ["plugin", "--help"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

async function stageTarget(target, outputDir, manifestTemplate) {
  const targetId = `${target.platform}-${target.arch}`;
  const stageDir = path.join(outputDir, "stage", targetId);
  await rm(stageDir, { recursive: true, force: true });
  await mkdir(path.join(stageDir, "bin"), { recursive: true });
  await mkdir(path.join(stageDir, "client", "dist"), { recursive: true });

  const binaryName = `liyanlabs-plugin-codex${target.ext}`;
  const binaryPath = path.join(stageDir, "bin", binaryName);
  execFileSync(
    "go",
    [
      "build",
      "-trimpath",
      "-ldflags",
      "-s -w",
      "-o",
      binaryPath,
      "./cmd/liyanlabs-plugin-codex",
    ],
    {
      cwd: repoRoot,
      env: {
        ...process.env,
        CGO_ENABLED: "0",
        GOOS: target.goos,
        GOARCH: target.goarch,
      },
      stdio: "inherit",
    },
  );

  const targetManifest = structuredClone(manifestTemplate);
  const providers = targetManifest.extensions?.["com.liyanlabs"]?.localProviders;
  if (Array.isArray(providers) && providers[0]?.entrypoint) {
    providers[0].entrypoint.path = `bin/${binaryName}`;
  }
  await writeFile(
    path.join(stageDir, "plugin.json"),
    JSON.stringify(targetManifest, null, 2) + "\n",
    "utf8",
  );

  for (const staticFile of ["tools.json", "configuration.json"]) {
    const source = path.join(repoRoot, staticFile);
    if (await pathExists(source)) {
      await cp(source, path.join(stageDir, staticFile));
    }
  }
  const iconRelPath = targetManifest.extensions?.["com.liyanlabs"]?.icon;
  if (typeof iconRelPath === "string" && iconRelPath.length > 0) {
    const iconSource = path.join(repoRoot, iconRelPath);
    const iconDest = path.join(stageDir, iconRelPath);
    await mkdir(path.dirname(iconDest), { recursive: true });
    await cp(iconSource, iconDest);
  }
  const skills = targetManifest.extensions?.["com.liyanlabs"]?.skills;
  if (Array.isArray(skills)) {
    for (const skill of skills) {
      if (typeof skill?.path !== "string" || skill.path.length === 0) continue;
      const skillSource = path.join(repoRoot, skill.path);
      const skillDest = path.join(stageDir, skill.path);
      await mkdir(path.dirname(skillDest), { recursive: true });
      await cp(skillSource, skillDest);
    }
  }
  for (const bundleName of ["web.js", "native.js"]) {
    await cp(
      path.join(repoRoot, "client", "dist", bundleName),
      path.join(stageDir, "client", "dist", bundleName),
    );
  }

  return { targetId, stageDir, targetManifest, binaryName };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const targets = options.all ? allTargets : [currentTarget()];

  await buildClientModules();
  verifyAllBundles();

  const manifestTemplate = JSON.parse(
    await readFile(path.join(repoRoot, "plugin.json"), "utf8"),
  );
  const cliAvailable = !options.skipPack && hasLiyanCli(options.liyanBin);
  if (!options.skipPack && options.liyanExplicit && !cliAvailable) {
    throw new Error(`Configured liyan CLI is not executable: ${options.liyanBin}`);
  }
  const canPack = cliAvailable;
  const hostTarget = currentTarget();
  const hostTargetId = `${hostTarget.platform}-${hostTarget.arch}`;
  const results = [];

  for (const target of targets) {
    const { targetId, stageDir } = await stageTarget(
      target,
      options.outputDir,
      manifestTemplate,
    );
    let packedArchive = null;

    if (canPack) {
      if (targetId === hostTargetId) {
        execFileSync(options.liyanBin, ["plugin", "validate", stageDir], {
          stdio: "inherit",
        });
      }
      const packDir = path.join(options.outputDir, "packages", targetId);
      await rm(packDir, { recursive: true, force: true });
      await mkdir(path.dirname(packDir), { recursive: true });
      execFileSync(
        options.liyanBin,
        [
          "plugin",
          "pack",
          "--target",
          targetId,
          "--output",
          packDir,
          stageDir,
        ],
        { stdio: "inherit" },
      );
      const candidateArchive = path.join(packDir, "package.tar.gz");
      if (await pathExists(candidateArchive)) {
        await stat(candidateArchive);
        execFileSync(
          options.liyanBin,
          ["plugin", "validate", candidateArchive],
          { stdio: "inherit" },
        );
        packedArchive = candidateArchive;
      }
    }

    results.push({ target: targetId, stageDir, packedArchive });
  }

  process.stdout.write(JSON.stringify({ packed: canPack, results }, null, 2) + "\n");
}

await main();
