import { describe, expect, test } from "bun:test";
import { memory } from "@/emulator/board";
import { Mega2560 } from "@/emulator/mega2560";

/*
 * ldi r16, 1     1 cycle
 * out 0x1e, r16  1 cycle   phase marker
 * rjmp -2        2 cycles
 */
const markerLoop = [0xe001, 0xbb0e, 0xcffe];

function toFlash(instructions: number[]): Uint8Array {
  const flash = new Uint8Array(memory.flashSize);
  new Uint16Array(flash.buffer).set(instructions);
  return flash;
}

describe("Mega2560", () => {
  test("counts clock cycles like the data sheet", () => {
    const board = new Mega2560(toFlash(markerLoop), 0);
    board.run(300);

    expect(board.frameStatistics()?.averageCycles).toBe(3);
  });

  test("knows how much RAM is untouched", () => {
    const board = new Mega2560(toFlash(markerLoop), 0);
    board.run(300);

    expect(board.untouchedRamBytes()).toBe(memory.sramSize);
  });
});
