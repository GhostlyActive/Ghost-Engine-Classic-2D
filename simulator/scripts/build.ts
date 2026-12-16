import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { collectLicenses } from "./licenses";
import {
  buildFirmware,
  findPlatformio,
  firmwareFile,
  platformioHelp,
} from "./platformio";

const simulatorRoot = resolve(import.meta.dir, "..");
const outputFolder = join(simulatorRoot, "dist");

function stopWith(message: string): never {
  console.error(message);
  process.exit(1);
}

const platformio = findPlatformio() ?? stopWith(platformioHelp);

const firmware = await buildFirmware(platformio);
if (!firmware.isSuccessful) stopWith(firmware.output);

await rm(outputFolder, { recursive: true, force: true });
await Bun.build({
  entrypoints: [join(simulatorRoot, "index.html")],
  outdir: outputFolder,
  publicPath: "./",
  minify: true,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
});

await Promise.all([
  Bun.write(join(outputFolder, "firmware.hex"), Bun.file(firmwareFile)),
  Bun.write(join(outputFolder, "firmware.json"), JSON.stringify(firmware.info)),
  Bun.write(join(outputFolder, "licenses.txt"), await collectLicenses()),
]);

console.log(`The page is ready in ${outputFolder}`);
