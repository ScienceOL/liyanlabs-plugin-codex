import { createHash } from "node:crypto";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformAsync } from "@babel/core";
import transformBlockScoping from "@babel/plugin-transform-block-scoping";
import transformClasses from "@babel/plugin-transform-classes";
import * as esbuild from "esbuild";

const clientRoot = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.dirname(clientRoot);
const moduleId = "codex";
const defaultInject = ["react", "react/jsx-runtime", "@liyanlabs/plugin-ui"];
const allExternals = [
  "react",
  "react/jsx-runtime",
  "react-native",
  "@liyanlabs/plugin-ui",
];
const requiredEsbuildVersion = "0.27.7";
const maxBundleBytes = 8 * 1024 * 1024;

async function readManifestDeclarations() {
  const manifestPath = path.join(packageRoot, "plugin.json");
  try {
    await access(manifestPath);
  } catch {
    return null;
  }
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const modules = manifest?.extensions?.["com.liyanlabs"]?.clientModules;
  if (!Array.isArray(modules)) {
    throw new Error("plugin.json is missing extensions['com.liyanlabs'].clientModules");
  }
  return modules;
}

export async function buildClientModules({
  outputDirectory = path.join(clientRoot, "dist"),
  clientOutputRoot = null,
  write = true,
} = {}) {
  if (esbuild.version !== requiredEsbuildVersion) {
    throw new Error(
      `Codex client build requires esbuild ${requiredEsbuildVersion}, found ${esbuild.version}`,
    );
  }

  const declarations = await readManifestDeclarations();
  const artifacts = [];
  const modules = [];

  for (const platform of ["web", "native"]) {
    const expectedEntry = `client/dist/${platform}.js`;
    let allowedInject = defaultInject;
    let declaration = {
      id: moduleId,
      platform,
      entry: expectedEntry,
      files: [expectedEntry],
      inject: defaultInject,
    };

    if (declarations) {
      const matched = declarations.find(
        (entry) => entry.id === moduleId && entry.platform === platform,
      );
      if (
        !matched ||
        matched.entry !== expectedEntry ||
        JSON.stringify(matched.files) !== JSON.stringify([expectedEntry]) ||
        !Array.isArray(matched.inject)
      ) {
        throw new Error(
          `Codex ${platform} clientModules declaration in plugin.json does not match build`,
        );
      }
      declaration = matched;
      allowedInject = matched.inject;
    }

    const result = await esbuild.build({
      absWorkingDir: packageRoot,
      entryPoints: [`client/${platform}/index.tsx`],
      bundle: true,
      write: false,
      format: "cjs",
      platform: "browser",
      target: platform === "native" ? "es2015" : "es2022",
      jsx: "automatic",
      external: allExternals,
      minify: true,
      metafile: true,
      logLevel: "silent",
    });

    for (const output of Object.values(result.metafile.outputs)) {
      for (const dependency of output.imports) {
        if (dependency.external && !allowedInject.includes(dependency.path)) {
          throw new Error(
            `Undeclared external dependency "${dependency.path}" in ${platform} client bundle`,
          );
        }
      }
    }

    if (result.outputFiles.length !== 1) {
      throw new Error(`Codex ${platform} build emitted unexpected file count`);
    }

    let code = result.outputFiles[0].text;
    if (platform === "native") {
      const transformed = await transformAsync(code, {
        babelrc: false,
        configFile: false,
        plugins: [transformClasses, transformBlockScoping],
        compact: true,
        comments: false,
      });
      if (!transformed?.code) {
        throw new Error("Codex native Babel transform emitted empty code");
      }
      const minified = await esbuild.transform(transformed.code, {
        format: "cjs",
        minifyIdentifiers: true,
        minifyWhitespace: true,
        minifySyntax: false,
      });
      code = minified.code;
    }

    const source = `register({id:"${moduleId}",factory(require){const module={exports:{}};const exports=module.exports;${code}\nreturn module.exports;}});\n`;
    const bytes = Buffer.from(source, "utf8");
    if (bytes.length >= maxBundleBytes) {
      throw new Error(
        `Codex ${platform} bundle exceeds 8 MiB (${bytes.length} bytes)`,
      );
    }

    const file = {
      path: expectedEntry,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      size: bytes.length,
      mediaType: "text/javascript; charset=utf-8",
    };
    artifacts.push({ platform, source, bytes, file });
    modules.push({ ...declaration, files: [file] });

    if (write) {
      const destination = clientOutputRoot
        ? path.join(clientOutputRoot, expectedEntry)
        : path.join(outputDirectory, `${platform}.js`);
      await mkdir(path.dirname(destination), { recursive: true });
      await writeFile(destination, bytes);
    }
  }

  const metadata = {
    schema: "liyanlabs.codex-client-build/1",
    modules,
  };

  if (write && clientOutputRoot) {
    await mkdir(clientOutputRoot, { recursive: true });
    await writeFile(
      path.join(clientOutputRoot, "client-build.json"),
      JSON.stringify(metadata) + "\n",
      "utf8",
    );
  }

  return {
    metadata,
    artifacts,
  };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  let outputDirectory;
  let clientOutputRoot = null;
  if (process.argv.length === 4 && process.argv[2] === "--output-dir") {
    outputDirectory = path.resolve(process.argv[3]);
  } else if (process.argv.length === 4 && process.argv[2] === "--client-root") {
    clientOutputRoot = path.resolve(process.argv[3]);
  } else if (process.argv.length !== 2) {
    throw new Error(
      "Usage: node client/build.mjs [--output-dir <directory> | --client-root <directory>]",
    );
  }
  const result = await buildClientModules({ outputDirectory, clientOutputRoot });
  process.stdout.write(JSON.stringify(result.metadata) + "\n");
}
