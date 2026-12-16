import { describe, expect, test } from "bun:test";
import type { Mega2560 } from "@/emulator/mega2560";
import { displaySize } from "@/emulator/ssd1351";
import type { ButtonName } from "@/emulator/wiring";
import {
  framesPerSecond,
  isFirmwareBuilt,
  seconds,
  startFirmware,
} from "../helpers/startFirmware";

const white = 0xffff;
const minimapBox = 34;
const minimapSector = 4;

describe.skipIf(!isFirmwareBuilt)("PLAY", () => {
  function minimapRow(board: Mega2560, row: number): Uint16Array {
    const rowEnd = (row + 1) * displaySize;
    return board.display.pixels.subarray(rowEnd - minimapBox, rowEnd);
  }

  test("draws frames at a plausible rate", () => {
    const board = startFirmware("bsp");

    expect(framesPerSecond(board)).toBeGreaterThan(10);
    expect(framesPerSecond(board)).toBeLessThan(100);
  });

  test("turns the view while a button is held", () => {
    const board = startFirmware("bsp");
    const before = board.display.pixels.slice();
    board.setButton("left", true);
    board.run(seconds(0.5));

    expect(board.display.pixels).not.toEqual(before);
  });

  test("never paints the walls over the minimap", () => {
    const board = startFirmware("bsp");
    board.setButton("right", true);

    const isFrameComplete = Array.from({ length: 100 }, () => {
      board.run(seconds(0.01));
      return minimapRow(board, 0).every((color) => color === white);
    });

    expect(isFrameComplete).not.toContain(false);
  });

  // With these map numbers, walls used to close off the first sector.
  test.each([17, 285, 790])(
    "lets the player leave the start on map %d",
    (mapNumber) => {
      const board = startFirmware("bsp", mapNumber);
      const isInFirstSector = () =>
        [1, 2, 3, 4].some((row) =>
          minimapRow(board, row)
            .subarray(1, 1 + minimapSector)
            .includes(white),
        );
      const walk = (turn: ButtonName, turnTime: number) => {
        board.setButton(turn, true);
        board.run(seconds(turnTime));
        board.setButton(turn, false);
        board.setButton("forward", true);
        board.run(seconds(1.5));
        board.setButton("forward", false);
      };

      expect(isInFirstSector()).toBe(true);
      walk("right", 0.35);
      if (isInFirstSector()) walk("left", 0.7);
      expect(isInFirstSector()).toBe(false);
    },
  );
});
