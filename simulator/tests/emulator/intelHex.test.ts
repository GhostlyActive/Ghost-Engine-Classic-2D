import { describe, expect, test } from "bun:test";
import { parseIntelHex } from "@/emulator/intelHex";

const endOfFile = ":00000001FF";

describe("parseIntelHex", () => {
  test("places data at its address and leaves the rest erased", () => {
    const flash = parseIntelHex(
      `:0200040011 22C7\n`.replace(" ", "") + endOfFile,
      8,
    );

    expect([...flash]).toEqual([
      0xff, 0xff, 0xff, 0xff, 0x11, 0x22, 0xff, 0xff,
    ]);
  });

  test("adds the extended linear address to the following records", () => {
    const flash = parseIntelHex(
      [":020000040001F9", ":0100000042BD", endOfFile].join("\r\n"),
      0x10001,
    );

    expect(flash[0x10000]).toBe(0x42);
    expect(flash[0]).toBe(0xff);
  });

  test("ignores everything after the end of file record", () => {
    const flash = parseIntelHex(`${endOfFile}\n:0100000042BD`, 1);

    expect(flash[0]).toBe(0xff);
  });

  test("rejects a record with a wrong checksum", () => {
    expect(() => parseIntelHex(":0100000042BE", 1)).toThrow("line 1");
  });
});
