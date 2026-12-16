import { join, resolve } from "node:path";
import { projectRoot } from "./platformio";

const simulatorRoot = resolve(import.meta.dir, "..");
const firmwareLibraries = join(projectRoot, ".pio/libdeps/megaatmega2560");

const licenseFiles = [
  { title: "Ghost Engine Classic 2D", path: join(projectRoot, "LICENSE") },
  {
    title: "Third-party code in the engine",
    path: join(projectRoot, "THIRD_PARTY_NOTICES.txt"),
  },
  {
    title: "avr8js, emulates the processor",
    path: join(simulatorRoot, "node_modules/avr8js/LICENSE"),
  },
  {
    title: "Adafruit GFX Library, part of the firmware",
    path: join(firmwareLibraries, "Adafruit GFX Library/license.txt"),
  },
  {
    title: "Adafruit SSD1351 library, part of the firmware",
    path: join(firmwareLibraries, "Adafruit SSD1351 library/license.txt"),
  },
  {
    title: "Adafruit BusIO, part of the firmware",
    path: join(firmwareLibraries, "Adafruit BusIO/LICENSE"),
  },
  {
    title: "Bounce2, part of the firmware",
    path: join(firmwareLibraries, "Bounce2/LICENSE"),
  },
];

const boardSupport = `The firmware also contains the Arduino core for AVR boards (LGPL 2.1 or later,
https://github.com/arduino/ArduinoCore-avr) and avr-libc (modified BSD license,
https://github.com/avrdudes/avr-libc). The source code of the firmware and
everything needed to build it is available at
https://github.com/GhostlyActive/Ghost-Engine-Classic-2D.
`;

function section(title: string, text: string): string {
  const line = "=".repeat(76);
  return `${line}\n${title}\n${line}\n\n${text.trim()}\n`;
}

/** Collects the licenses of everything that the published page contains. */
export async function collectLicenses(): Promise<string> {
  const sections = await Promise.all(
    licenseFiles.map(async ({ title, path }) =>
      section(title, await Bun.file(path).text()),
    ),
  );
  return [
    ...sections,
    section("Arduino core and avr-libc, part of the firmware", boardSupport),
  ].join("\n\n");
}
