// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildClientModules } from "../build.mjs";
import type { OverviewSnapshot } from "./contract";
import type {
  ClientModuleContext,
  ClientModuleToolResult,
  ResourceProvider,
} from "./hostTypes";
import { resourcePollIntervalMs } from "./resources";

const packageJsonUrl = new URL("../../package.json", import.meta.url);
const localRequire = createRequire(fileURLToPath(packageJsonUrl));
const hermesBinaries: Partial<Record<NodeJS.Platform, string>> = {
  win32: "win64-bin/hermesc.exe",
  darwin: "osx-bin/hermesc",
  linux: "linux64-bin/hermesc",
};

const nativeUiExports = {
  getLocale: () => "en",
  useTranslation: () => ({ i18n: { resolvedLanguage: "en" } }),
  View: () => null,
  Text: () => null,
  ScrollView: () => null,
  TextInput: () => null,
  Pressable: () => null,
  StyleSheet: {
    create: <Styles extends Record<string, unknown>>(styles: Styles) => styles,
    hairlineWidth: 1,
  },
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

function overviewReply(version: string): ClientModuleToolResult {
  return {
    content: [
      {
        type: "json",
        json: {
          runtime: {
            available: true,
            version,
            appServerSupported: true,
          },
          defaultHomeId: "default",
          homes: [
            {
              homeId: "default",
              label: "Default Home",
              kind: "default",
              profiles: ["fast"],
              defaultModel: "gpt-5.4",
              magpieDetected: false,
              authMode: "chatgpt",
              email: "dev@example.com",
              planType: "pro",
            },
          ],
        },
      },
    ],
    isError: false,
  };
}

let tempDirectory: string | undefined;

afterEach(async () => {
  vi.useRealTimers();
  if (tempDirectory) {
    const resolvedTemp = path.resolve(tempDirectory);
    if (!resolvedTemp.startsWith(path.resolve(tmpdir()) + path.sep)) {
      throw new Error("Unexpected nativeBuild test temp directory");
    }
    await rm(resolvedTemp, { recursive: true, force: true });
    tempDirectory = undefined;
  }
});

describe("native client module build and Hermes compatibility", () => {
  it("produces deterministic web/native artifacts and Hermes-compatible native bytecode", async () => {
    const firstBuild = await buildClientModules({ write: false });
    const secondBuild = await buildClientModules({ write: false });

    expect(firstBuild.metadata).toEqual(secondBuild.metadata);
    expect(firstBuild.artifacts.map((artifact) => artifact.platform)).toEqual([
      "web",
      "native",
    ]);
    expect(firstBuild.artifacts.map((artifact) => artifact.source)).toEqual(
      secondBuild.artifacts.map((artifact) => artifact.source),
    );

    const nativeArtifact = firstBuild.artifacts.find(
      (artifact) => artifact.platform === "native",
    );
    expect(nativeArtifact).toBeDefined();
    const source = nativeArtifact!.source;

    const babel = localRequire("@babel/core") as {
      transformSync: (
        code: string,
        options: Record<string, unknown>,
      ) => unknown;
    };
    const transformBlockScoping = localRequire(
      "@babel/plugin-transform-block-scoping",
    );
    expect(() =>
      babel.transformSync(source, {
        babelrc: false,
        configFile: false,
        plugins: [[transformBlockScoping, { throwIfClosureRequired: true }]],
      }),
    ).not.toThrow();

    const relativeBinary = hermesBinaries[process.platform];
    if (relativeBinary) {
      const hermesPackageDir = path.dirname(
        localRequire.resolve("hermes-compiler/package.json"),
      );
      const hermesPath = path.join(hermesPackageDir, "hermesc", relativeBinary);
      expect(existsSync(hermesPath)).toBe(true);

      tempDirectory = await mkdtemp(path.join(tmpdir(), "codex-native-test-"));
      const rawBundlePath = path.join(tempDirectory, "native.js");
      const wrappedBundlePath = path.join(tempDirectory, "native-wrapped.js");
      await writeFile(rawBundlePath, source, "utf8");
      await writeFile(
        wrappedBundlePath,
        `(function(register){"use strict";\n${source}})`,
        "utf8",
      );

      execFileSync(
        hermesPath,
        [
          "-w",
          "-ferror-limit=1",
          "-max-diagnostic-width=100",
          "-emit-binary",
          "-out",
          path.join(tempDirectory, "native.hbc"),
          rawBundlePath,
        ],
        { stdio: "pipe", encoding: "utf8" },
      );
      execFileSync(
        hermesPath,
        [
          "-w",
          "-ferror-limit=1",
          "-max-diagnostic-width=100",
          "-emit-binary",
          "-out",
          path.join(tempDirectory, "native-wrapped.hbc"),
          wrappedBundlePath,
        ],
        { stdio: "pipe", encoding: "utf8" },
      );
    }
  }, 20000);

  it("evaluates lowered native bundle and preserves overview async iterator lifecycle", async () => {
    const built = await buildClientModules({ write: false });
    const nativeArtifact = built.artifacts.find(
      (artifact) => artifact.platform === "native",
    );
    expect(nativeArtifact).toBeDefined();
    const source = nativeArtifact!.source;

    interface RegisteredModule {
      id: string;
      factory: (requireModule: (specifier: string) => unknown) => {
        apply: (
          context: ClientModuleContext<unknown, unknown>,
          config?: Record<string, unknown>,
        ) => void;
      };
    }

    let registration: RegisteredModule | null = null;
    new Function("register", `"use strict";\n${source}`)(
      (value: RegisteredModule) => {
        registration = value;
      },
    );
    expect(registration).not.toBeNull();
    expect(registration!.id).toBe("codex");
    expect(typeof registration!.factory).toBe("function");

    const moduleExports = registration!.factory((specifier) => {
      if (specifier === "react") {
        return localRequire("react");
      }
      if (specifier === "react/jsx-runtime") {
        return localRequire("react/jsx-runtime");
      }
      if (specifier === "@liyanlabs/plugin-ui") {
        return nativeUiExports;
      }
      throw new Error(`Unexpected external import "${specifier}"`);
    });

    vi.useFakeTimers();
    let registeredProvider: ResourceProvider<OverviewSnapshot> | undefined;
    let resolveFirstCall!: (value: ClientModuleToolResult) => void;
    const firstCallPromise = new Promise<ClientModuleToolResult>((resolve) => {
      resolveFirstCall = resolve;
    });
    const providerFailure = new Error("codex provider unavailable");
    const callTool = vi
      .fn()
      .mockReturnValueOnce(firstCallPromise)
      .mockRejectedValueOnce(providerFailure)
      .mockResolvedValueOnce(overviewReply("0.175.0"));

    const lifecycleController = new AbortController();
    const context: ClientModuleContext<unknown, unknown> = {
      signal: lifecycleController.signal,
      effect: () => async () => {},
      sidebarRightTabs: {
        register: () => () => {},
      },
      settings: {
        register: () => async () => {},
      },
      resources: {
        register(provider) {
          registeredProvider =
            provider as unknown as ResourceProvider<OverviewSnapshot>;
          return async () => {};
        },
        source() {
          return {
            getSnapshot: () => ({
              status: "none",
              value: undefined,
              failure: undefined,
            }),
            subscribe: () => () => {},
          };
        },
        pin: () => () => {},
      },
      tools: {
        call: callTool,
        callAction: callTool,
      },
    };

    moduleExports.apply(context, {});
    expect(registeredProvider?.protocol).toBe("codex");

    const resourceController = new AbortController();
    const resource = registeredProvider!.open(
      "liyanlabs-resource://codex/overview?refresh=0",
      { signal: resourceController.signal },
    );
    const iterator = resource[Symbol.asyncIterator]();

    let firstSettled = false;
    const firstFramePromise = iterator.next().then((step) => {
      firstSettled = true;
      return step;
    });
    await Promise.resolve();
    expect(firstSettled).toBe(false);

    resolveFirstCall(overviewReply("0.174.0"));
    const firstFrame = await firstFramePromise;
    expect(firstFrame).toEqual({
      done: false,
      value: {
        ok: true,
        value: {
          overview: expect.objectContaining({
            defaultHomeId: "default",
            runtime: expect.objectContaining({ version: "0.174.0" }),
          }),
          receivedAt: expect.any(Number),
        },
      },
    });

    const secondFramePromise = iterator.next();
    await vi.advanceTimersByTimeAsync(resourcePollIntervalMs);
    await expect(secondFramePromise).resolves.toEqual({
      done: false,
      value: { ok: false, error: providerFailure },
    });

    const thirdFramePromise = iterator.next();
    await vi.advanceTimersByTimeAsync(resourcePollIntervalMs);
    const thirdFrame = await thirdFramePromise;
    expect(thirdFrame).toEqual({
      done: false,
      value: {
        ok: true,
        value: {
          overview: expect.objectContaining({
            defaultHomeId: "default",
            runtime: expect.objectContaining({ version: "0.175.0" }),
          }),
          receivedAt: expect.any(Number),
        },
      },
    });

    const stoppedFramePromise = iterator.next();
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(1);
    resourceController.abort();
    await expect(stoppedFramePromise).resolves.toEqual({
      done: true,
      value: undefined,
    });

    await vi.advanceTimersByTimeAsync(resourcePollIntervalMs * 2);
    expect(callTool).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(0);
    lifecycleController.abort();
  }, 20000);
});
