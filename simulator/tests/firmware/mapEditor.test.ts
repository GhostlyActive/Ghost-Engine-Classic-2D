import { describe, expect, test } from "bun:test";
import type { Mega2560 } from "@/emulator/mega2560";
import type { ButtonName } from "@/emulator/wiring";
import {
  isFirmwareBuilt,
  seconds,
  startFirmware,
} from "../helpers/startFirmware";

describe.skipIf(!isFirmwareBuilt)("map editor", () => {
  function press(board: Mega2560, button: ButtonName, duration: number): void {
    board.setButton(button, true);
    board.run(seconds(duration));
    board.setButton(button, false);
    board.run(seconds(0.1));
  }

  // The map used to be redrawn all the time, so short presses got lost.
  test("notices a short press and leaves no traces of the cursor", () => {
    const board = startFirmware("editor");
    const start = board.display.pixels.slice();

    press(board, "right", 0.03);
    expect(board.display.pixels).not.toEqual(start);

    press(board, "left", 0.03);
    expect(board.display.pixels).toEqual(start);
  });

  test("moves the cursor on while a button is held", () => {
    const board = startFirmware("editor");
    press(board, "right", 0.03);
    const oneStep = board.display.pixels.slice();
    press(board, "left", 0.03);
    press(board, "right", 0.6);

    expect(board.display.pixels).not.toEqual(oneStep);
  });

  test("switches a cell through all colors and back", () => {
    const board = startFirmware("editor");
    const start = board.display.pixels.slice();
    const colors = Array.from({ length: 4 }, () => {
      press(board, "action1", 0.03);
      return board.display.pixels.slice();
    });

    expect(colors[0]).not.toEqual(start);
    expect(colors[1]).not.toEqual(colors[0] ?? start);
    expect(colors[2]).not.toEqual(colors[1] ?? start);
    expect(colors[3]).toEqual(start);
  });

  test("starts the raycaster only from an empty cell", () => {
    const board = startFirmware("editor");

    press(board, "action1", 0.03);
    press(board, "action2", 0.03);
    board.run(seconds(0.5));
    expect(board.frameStatistics()).toBeNull();

    for (let presses = 0; presses < 3; presses += 1) {
      press(board, "action1", 0.03);
    }
    press(board, "action2", 0.03);
    board.run(seconds(0.5));
    expect(board.frameStatistics()).not.toBeNull();
  });
});
