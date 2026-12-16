import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { FirmwareInfo, MemoryUsage } from "@/firmware/firmwareInfo";

export const projectRoot = resolve(import.meta.dir, "../..");

/*
 * Separate from PlatformIO's own build folder, so that a rebuild for the
 * simulator never collides with an upload to the board.
 */
export const buildFolder = join(projectRoot, ".pio/simulator");

export const firmwareFile = join(buildFolder, "megaatmega2560/firmware.hex");

export const platformioHelp = `The simulator needs PlatformIO to build the firmware.
Install the PlatformIO extension for VS Code, or run:

  pip install platformio

Then start the simulator again.`;

const longestErrorOutput = 6000;

export type BuildResult =
  | { isSuccessful: true; info: FirmwareInfo }
  | { isSuccessful: false; output: string };

/** Finds PlatformIO in the PATH or where its VS Code extension installs it. */
export function findPlatformio(): string | null {
  const extensionFolder = join(homedir(), ".platformio/penv");
  return (
    Bun.which("pio") ??
    Bun.which("pio", { PATH: join(extensionFolder, "bin") }) ??
    Bun.which("pio", { PATH: join(extensionFolder, "Scripts") })
  );
}

/** Reads the memory summary that PlatformIO prints after a build. */
export function parseMemoryUsage(
  output: string,
  memoryName: "RAM" | "Flash",
): MemoryUsage {
  const pattern = new RegExp(
    `${memoryName}:.*used (\\d+) bytes from (\\d+) bytes`,
  );
  const match = pattern.exec(output);
  if (!match) throw new Error(`No ${memoryName} usage in the build output.`);
  return { usedBytes: Number(match[1]), totalBytes: Number(match[2]) };
}

export async function buildFirmware(platformio: string): Promise<BuildResult> {
  const build = Bun.spawn([platformio, "run"], {
    cwd: projectRoot,
    env: { ...process.env, PLATFORMIO_BUILD_DIR: buildFolder },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [output, errors, exitCode] = await Promise.all([
    new Response(build.stdout).text(),
    new Response(build.stderr).text(),
    build.exited,
  ]);

  if (exitCode !== 0) {
    const details = errors.trim() || output.trim();
    return {
      isSuccessful: false,
      output: details.slice(0, longestErrorOutput),
    };
  }
  return {
    isSuccessful: true,
    info: {
      builtAt: new Date().toISOString(),
      flash: parseMemoryUsage(output, "Flash"),
      ram: parseMemoryUsage(output, "RAM"),
    },
  };
}
