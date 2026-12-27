import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const toolsRoot = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.dirname(toolsRoot);
const localRequire = createRequire(path.join(packageRoot, "package.json"));
const hermesBinaries = {
  win32: "win64-bin/hermesc.exe",
  darwin: "osx-bin/hermesc",
  linux: "linux64-bin/hermesc",
};

function resolveHermescPath() {
  const relativeBinary = hermesBinaries[process.platform];
  if (!relativeBinary) {
    return null;
  }
  const hermesPackageDir = path.dirname(
    localRequire.resolve("hermes-compiler/package.json"),
  );
  const hermesPath = path.join(hermesPackageDir, "hermesc", relativeBinary);
  if (!existsSync(hermesPath)) {
    throw new Error(
      `Missing hermesc binary for ${process.platform} at ${hermesPath}`,
    );
  }
  return hermesPath;
}

function runHermesCompile(hermesPath, inputPath, outPath, label) {
  try {
    execFileSync(
      hermesPath,
      [
        "-w",
        "-ferror-limit=1",
        "-max-diagnostic-width=100",
        "-emit-binary",
        "-out",
        outPath,
        inputPath,
      ],
      { stdio: "pipe", encoding: "utf8" },
    );
  } catch (error) {
    const stderr = typeof error?.stderr === "string" ? error.stderr.trim() : "";
    const stdout = typeof error?.stdout === "string" ? error.stdout.trim() : "";
    const detail =
      stderr ||
      stdout ||
      (error instanceof Error ? error.message : String(error));
    throw new Error(`hermesc rejected native bundle (${label}): ${detail}`);
  }
}

function verifyNativeHermesBundle(bundlePath, source) {
  const babel = localRequire("@babel/core");
  const transformBlockScoping = localRequire(
    "@babel/plugin-transform-block-scoping",
  );
  babel.transformSync(source, {
    babelrc: false,
    configFile: false,
    plugins: [[transformBlockScoping, { throwIfClosureRequired: true }]],
  });

  const hermesPath = resolveHermescPath();
  if (!hermesPath) {
    return;
  }

  const tempDir = mkdtempSync(path.join(tmpdir(), "codex-hermes-verify-"));
  try {
    runHermesCompile(
      hermesPath,
      bundlePath,
      path.join(tempDir, "native.hbc"),
      "raw bundle",
    );
    const wrappedPath = path.join(tempDir, "native-wrapped.js");
    writeFileSync(
      wrappedPath,
      `(function(register){"use strict";\n${source}})`,
      "utf8",
    );
    runHermesCompile(
      hermesPath,
      wrappedPath,
      path.join(tempDir, "native-wrapped.hbc"),
      "Function wrapper",
    );
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

const webUiExports = {
  getLocale: () => "en",
  useTranslation: () => ({ i18n: { resolvedLanguage: "en" } }),
  useIsDarkMode: () => false,
  Button: () => null,
  StatefulButton: () => null,
  Input: () => null,
  Textarea: () => null,
  FieldGroup: () => null,
  Switch: () => null,
  Loader: () => null,
  Select: () => null,
  SelectTrigger: () => null,
  SelectContent: () => null,
  SelectItem: () => null,
  SelectValue: () => null,
  Accordion: () => null,
  AccordionContent: () => null,
  AccordionItem: () => null,
  AccordionTrigger: () => null,
};

const nativeUiExports = {
  getLocale: () => "en",
  useTranslation: () => ({ i18n: { resolvedLanguage: "en" } }),
  View: () => null,
  Text: () => null,
  ScrollView: () => null,
  TextInput: () => null,
  Pressable: () => null,
  StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
  useThemeColors: () => ({ colors: {}, isDark: false }),
  Button: () => null,
  Select: () => null,
  Input: () => null,
  ProgressBar: () => null,
  SegmentedControl: () => null,
  CapsuleContentViewport: () => null,
  openExternalUrl: async () => true,
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, "2xl": 24 },
  typography: {
    body: {},
    bodyMedium: {},
    bodySemibold: {},
    caption: {},
    captionMedium: {},
    footnote: {},
  },
};

function strictExportProxy(target, platform) {
  return new Proxy(target, {
    get(obj, prop, receiver) {
      if (prop === "__esModule" || typeof prop === "symbol") {
        return Reflect.get(obj, prop, receiver);
      }
      if (!(prop in obj)) {
        throw new Error(
          `Bundle for ${platform} accessed unsupported @liyanlabs/plugin-ui export "${String(prop)}"`,
        );
      }
      return Reflect.get(obj, prop, receiver);
    },
  });
}

export function verifyPlatformBundle(platform, bundlePath) {
  const bytes = readFileSync(bundlePath);
  const source = bytes.toString("utf8");
  const sha256 = createHash("sha256").update(bytes).digest("hex");

  if (platform === "native") {
    verifyNativeHermesBundle(bundlePath, source);
  }

  let registration = null;
  const appendedStyles = [];
  let removedStyles = 0;

  const globals = {
    register(value) {
      registration = value;
    },
    console,
    URL,
    URLSearchParams,
    AbortController,
    setTimeout,
    clearTimeout,
  };

  if (platform === "web") {
    globals.document = {
      createElement(tag) {
        return {
          tag,
          dataset: {},
          textContent: "",
          remove() {
            removedStyles += 1;
          },
        };
      },
      head: {
        append(node) {
          appendedStyles.push(node);
        },
      },
    };
  }

  const context = vm.createContext(globals);
  vm.runInContext(source, context, { filename: `${platform}.js` });

  if (!registration || registration.id !== "codex") {
    throw new Error(`${platform} bundle did not register id "codex"`);
  }
  if (typeof registration.factory !== "function") {
    throw new Error(`${platform} registration missing factory()`);
  }

  const usedExternals = new Set();
  const exportsValue = registration.factory((specifier) => {
    usedExternals.add(specifier);
    if (specifier === "react") return localRequire("react");
    if (specifier === "react/jsx-runtime") {
      return localRequire("react/jsx-runtime");
    }
    if (specifier === "@liyanlabs/plugin-ui") {
      return strictExportProxy(
        platform === "web" ? webUiExports : nativeUiExports,
        platform,
      );
    }
    throw new Error(`Unexpected external import "${specifier}" in ${platform}`);
  });

  if (typeof exportsValue?.apply !== "function") {
    throw new Error(`${platform} module does not export apply()`);
  }

  const registrations = [];
  const settingsPages = [];
  const resources = [];
  const cleanups = [];
  const controller = new AbortController();

  const ctx = {
    signal: controller.signal,
    sidebarRightTabs: {
      register(definition, Body) {
        registrations.push({ definition, Body });
        return () => {};
      },
    },
    settings: {
      register(Body) {
        settingsPages.push(Body);
        return async () => {};
      },
    },
    resources: {
      register(provider) {
        resources.push(provider);
        return async () => {};
      },
      source() {
        return {
          getSnapshot: () => ({ status: "none", value: undefined, failure: undefined }),
          subscribe: () => () => {},
        };
      },
      pin() {
        return () => {};
      },
    },
    effect(factory) {
      const cleanup = factory();
      if (typeof cleanup === "function") cleanups.push(cleanup);
      return async () => {
        if (typeof cleanup === "function") await cleanup();
      };
    },
    tools: {
      call: async () => ({ content: [], isError: false }),
      callAction: async () => ({ content: [], isError: false }),
    },
  };

  let rejectedNonEmptyConfig = false;
  try {
    exportsValue.apply(ctx, { unexpected: true });
  } catch {
    rejectedNonEmptyConfig = true;
  }
  if (!rejectedNonEmptyConfig) {
    throw new Error(`${platform} apply() must reject non-empty config`);
  }

  exportsValue.apply(ctx, {});

  if (settingsPages.length !== 1 || typeof settingsPages[0] !== "function") {
    throw new Error(`${platform} apply() must register a settings page component`);
  }

  const tab = registrations[0];
  if (!tab) {
    throw new Error(`${platform} apply() did not register a sidebar tab`);
  }
  const expectedWorkspace = "liyanlabs-resource://codex/workspace";
  if (
    tab.definition.id !== "codex" ||
    tab.definition.kind !== "codex" ||
    tab.definition.initialAddress !== expectedWorkspace ||
    tab.definition.workspaceAddress !== expectedWorkspace ||
    tab.definition.keepMounted !== true
  ) {
    throw new Error(`${platform} tab definition does not match contract`);
  }
  if (!tab.definition.canOpen?.(expectedWorkspace)) {
    throw new Error(`${platform} canOpen rejected workspace address`);
  }
  if (
    !tab.definition.canOpen?.("liyanlabs-resource://codex/thread/default/thr_1")
  ) {
    throw new Error(`${platform} canOpen rejected thread deep-link`);
  }
  if (tab.definition.canOpen?.("liyanlabs-resource://other/workspace")) {
    throw new Error(`${platform} canOpen accepted foreign address`);
  }
  if (!tab.definition.title(expectedWorkspace)) {
    throw new Error(`${platform} title() returned empty string`);
  }
  if (typeof tab.Body !== "function") {
    throw new Error(`${platform} registered Body is not a component function`);
  }
  if (resources.length !== 1 || resources[0].protocol !== "codex") {
    throw new Error(`${platform} did not register "codex" resource provider`);
  }

  if (platform === "web" && appendedStyles.length !== 1) {
    throw new Error("web bundle must inject exactly one <style> element");
  }

  for (const cleanup of cleanups) {
    cleanup();
  }
  controller.abort();

  if (platform === "web" && removedStyles !== 1) {
    throw new Error("web bundle style cleanup did not remove injected <style>");
  }

  return {
    platform,
    size: bytes.length,
    sha256,
    externals: [...usedExternals].sort(),
    workspaceAddress: tab.definition.workspaceAddress,
  };
}

export function verifyAllBundles(distDir = path.join(packageRoot, "client", "dist")) {
  const web = verifyPlatformBundle("web", path.join(distDir, "web.js"));
  const native = verifyPlatformBundle("native", path.join(distDir, "native.js"));
  return { web, native };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  let distDir;
  if (process.argv.length === 4 && process.argv[2] === "--dist-dir") {
    distDir = path.resolve(process.argv[3]);
  } else if (process.argv.length !== 2) {
    throw new Error(
      "Usage: node tools/verify-bundle.mjs [--dist-dir <directory>]",
    );
  }
  const summary = verifyAllBundles(distDir);
  process.stdout.write(JSON.stringify(summary, null, 2) + "\n");
}
