import { existsSync, watch } from "node:fs";
import { join } from "node:path";
import type { FirmwareInfo } from "@/firmware/firmwareInfo";
import page from "../index.html";
import { BuildEvents } from "./buildEvents";
import { openBrowser } from "./openBrowser";
import {
  buildFirmware,
  buildFolder,
  findPlatformio,
  firmwareFile,
  platformioHelp,
  projectRoot,
} from "./platformio";

const preferredPort = 3000;
const anyFreePort = 0;
const settleTime = 150;
const watchedPaths = ["src", "include", "platformio.ini"];

const buildEvents = new BuildEvents();
let firmwareInfo: FirmwareInfo | null = null;

async function rebuild(platformio: string): Promise<void> {
  console.log("Building the firmware…");
  buildEvents.announce({ type: "building" });

  const result = await buildFirmware(platformio);
  if (result.isSuccessful) {
    firmwareInfo = result.info;
    console.log("Firmware is ready.");
    buildEvents.announce({ type: "built" });
  } else {
    console.error(result.output);
    buildEvents.announce({ type: "failed", output: result.output });
  }
}

function rebuildOnChange(platformio: string): void {
  let runningBuild: Promise<void> = Promise.resolve();
  let pendingChange: Timer | undefined;

  const scheduleBuild = (): void => {
    clearTimeout(pendingChange);
    pendingChange = setTimeout(() => {
      runningBuild = runningBuild.then(() => rebuild(platformio));
    }, settleTime);
  };
  for (const path of watchedPaths) {
    watch(join(projectRoot, path), { recursive: true }, scheduleBuild);
  }
}

function notBuiltYet(): Response {
  return new Response(null, { status: 404 });
}

function startServer(port: number) {
  return Bun.serve({
    port,
    development: true,
    idleTimeout: 0,
    routes: {
      "/": page,
      "/events": () => buildEvents.openStream(),
      "/firmware.hex": () =>
        firmwareInfo ? new Response(Bun.file(firmwareFile)) : notBuiltYet(),
      "/firmware.json": () =>
        firmwareInfo ? Response.json(firmwareInfo) : notBuiltYet(),
    },
  });
}

function isPortTaken(error: unknown): boolean {
  return (
    error instanceof Error && "code" in error && error.code === "EADDRINUSE"
  );
}

function startServerOnFreePort() {
  try {
    return startServer(preferredPort);
  } catch (error) {
    if (!isPortTaken(error)) throw error;
    return startServer(anyFreePort);
  }
}

const platformio = findPlatformio();
if (!platformio) {
  console.error(platformioHelp);
  process.exit(1);
}

if (!existsSync(buildFolder)) {
  console.log(
    "The first build downloads the libraries and takes a few minutes.",
  );
}
await rebuild(platformio);
rebuildOnChange(platformio);

const address = startServerOnFreePort().url.href;
console.log(`Simulator is running at ${address}`);
console.log("Press Ctrl+C to stop it.");
if (process.argv.includes("--open")) openBrowser(address);
