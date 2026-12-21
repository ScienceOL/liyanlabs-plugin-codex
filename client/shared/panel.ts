import { getLocale } from "@liyanlabs/plugin-ui";
import { capabilityKey } from "./contractTypes";
import type { CapsuleExtensionDefinition } from "./hostTypes";
import { labels } from "./translations";

export const workspaceAddress = `liyanlabs-resource://${capabilityKey}/workspace`;
const threadPrefix = `liyanlabs-resource://${capabilityKey}/thread/`;

export interface ParsedCodexAddress {
  kind: "workspace" | "thread";
  homeId?: string;
  threadId?: string;
}

export function threadAddress(homeId: string, threadId: string): string {
  return `${threadPrefix}${encodeURIComponent(homeId)}/${encodeURIComponent(threadId)}`;
}

export function parseCodexAddress(address: string | undefined): ParsedCodexAddress | null {
  if (!address) return null;
  if (address === workspaceAddress) {
    return { kind: "workspace" };
  }
  if (!address.startsWith(threadPrefix)) {
    return null;
  }
  const remainder = address.slice(threadPrefix.length);
  const slashIndex = remainder.indexOf("/");
  if (slashIndex <= 0 || slashIndex >= remainder.length - 1) {
    return null;
  }
  const extraSlash = remainder.indexOf("/", slashIndex + 1);
  if (extraSlash !== -1) {
    return null;
  }
  try {
    const homeId = decodeURIComponent(remainder.slice(0, slashIndex));
    const threadId = decodeURIComponent(remainder.slice(slashIndex + 1));
    if (!homeId || !threadId) return null;
    return { kind: "thread", homeId, threadId };
  } catch {
    return null;
  }
}

export const codexPanel: CapsuleExtensionDefinition = {
  id: capabilityKey,
  kind: capabilityKey,
  patterns: [`liyanlabs-resource://${capabilityKey}/**`],
  initialAddress: workspaceAddress,
  workspaceAddress,
  keepMounted: true,
  canOpen: (address) => parseCodexAddress(address) !== null,
  title: () => labels(getLocale()).title,
};
