import { describe, expect, test } from "bun:test";
import { parseMemoryUsage } from "../../scripts/platformio";

const buildOutput = `
Checking size .pio/build/megaatmega2560/firmware.elf
RAM:   [===       ]  28.6% (used 2346 bytes from 8192 bytes)
Flash: [=         ]  12.7% (used 32358 bytes from 253952 bytes)
`;

describe("parseMemoryUsage", () => {
  test("reads RAM and flash from the build summary", () => {
    expect(parseMemoryUsage(buildOutput, "RAM")).toEqual({
      usedBytes: 2346,
      totalBytes: 8192,
    });
    expect(parseMemoryUsage(buildOutput, "Flash")).toEqual({
      usedBytes: 32358,
      totalBytes: 253952,
    });
  });

  test("fails clearly if the summary is missing", () => {
    expect(() => parseMemoryUsage("", "RAM")).toThrow("No RAM usage");
  });
});
