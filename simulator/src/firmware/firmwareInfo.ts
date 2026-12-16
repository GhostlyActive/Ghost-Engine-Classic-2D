export interface MemoryUsage {
  usedBytes: number;
  totalBytes: number;
}

/** Describes the firmware that the server offers. Shared with scripts/. */
export interface FirmwareInfo {
  builtAt: string;
  flash: MemoryUsage;
  ram: MemoryUsage;
}

export type BuildEvent =
  { type: "building" } | { type: "built" } | { type: "failed"; output: string };
