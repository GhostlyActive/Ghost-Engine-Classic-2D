import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { clockFrequency, memory } from "@/emulator/board";
import { parseIntelHex } from "@/emulator/intelHex";
import { Mega2560 } from "@/emulator/mega2560";
import { displaySize } from "@/emulator/ssd1351";
import { startPlayMode } from "@/emulator/startPlayMode";
import type { ButtonName } from "@/emulator/wiring";
import { firmwareFile } from "../../scripts/platformio";

const white = 0xffff;
const minimapBox = 34;
const minimapSector = 4;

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

describe.skipIf(!existsSync(firmwareFile))("compiled firmware", () => {
  function startGame(mapNumber: number): Mega2560 {
    const flash = parseIntelHex(
      readFileSync(firmwareFile, "utf8"),
      memory.flashSize,
    );
    const board = new Mega2560(flash, mapNumber);
    startPlayMode(board);
    board.run(clockFrequency / 2);
    return board;
  }

  function minimapRow(board: Mega2560, row: number): Uint16Array {
    const rowEnd = (row + 1) * displaySize;
    return board.display.pixels.subarray(rowEnd - minimapBox, rowEnd);
  }

  test("starts PLAY and draws frames at a plausible rate", () => {
    const statistics = startGame(123).frameStatistics();
    const framesPerSecond =
      clockFrequency / (statistics?.averageCycles ?? Infinity);

    expect(framesPerSecond).toBeGreaterThan(10);
    expect(framesPerSecond).toBeLessThan(100);
  });

  test("turns the view while a button is held", () => {
    const board = startGame(123);
    const before = board.display.pixels.slice();
    board.setButton("left", true);
    board.run(clockFrequency / 2);

    expect(board.display.pixels).not.toEqual(before);
  });

  test("never paints the walls over the minimap", () => {
    const board = startGame(123);
    board.setButton("right", true);

    const isFrameComplete = Array.from({ length: 100 }, () => {
      board.run(clockFrequency / 100);
      return minimapRow(board, 0).every((color) => color === white);
    });

    expect(isFrameComplete).not.toContain(false);
  });

  // With these map numbers, walls used to close off the first sector.
  test.each([17, 285, 790])(
    "lets the player leave the start on map %d",
    (mapNumber) => {
      const board = startGame(mapNumber);
      const isInFirstSector = () =>
        [1, 2, 3, 4].some((row) =>
          minimapRow(board, row)
            .subarray(1, 1 + minimapSector)
            .includes(white),
        );
      const walk = (turn: ButtonName, turnTime: number) => {
        board.setButton(turn, true);
        board.run(turnTime * clockFrequency);
        board.setButton(turn, false);
        board.setButton("forward", true);
        board.run(1.5 * clockFrequency);
        board.setButton("forward", false);
      };

      expect(isInFirstSector()).toBe(true);
      walk("right", 0.35);
      if (isInFirstSector()) walk("left", 0.7);
      expect(isInFirstSector()).toBe(false);
    },
  );
});
