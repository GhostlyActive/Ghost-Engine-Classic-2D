import { expect, test } from "bun:test";
import { rgb565ToCanvas } from "@/ui/rgb565";

test.each([
  ["black", 0x0000, 0xff000000],
  ["white", 0xffff, 0xffffffff],
  ["red", 0xf800, 0xff0000ff],
  ["green", 0x07e0, 0xff00ff00],
  ["blue", 0x001f, 0xffff0000],
])("converts %s to the byte order of the canvas", (_, color, expected) => {
  expect(rgb565ToCanvas(color)).toBe(expected);
});
