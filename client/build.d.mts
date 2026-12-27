export interface BuiltClientFile {
  path: string;
  sha256: string;
  size: number;
  mediaType: string;
}

export interface BuiltClientModule {
  id: string;
  platform: "web" | "native";
  entry: string;
  files: BuiltClientFile[];
  inject: string[];
  hasSettingsPage?: boolean;
}

export interface BuiltClientArtifact {
  platform: "web" | "native";
  source: string;
  bytes: Buffer;
  file: BuiltClientFile;
}

export function buildClientModules(options?: {
  outputDirectory?: string;
  clientOutputRoot?: string | null;
  write?: boolean;
}): Promise<{
  metadata: {
    schema: string;
    modules: BuiltClientModule[];
  };
  artifacts: BuiltClientArtifact[];
}>;
