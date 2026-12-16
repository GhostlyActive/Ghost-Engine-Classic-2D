import { describe, expect, test } from "bun:test";
import type { ButtonName } from "@/emulator/wiring";
import {
  framesPerSecond,
  isFirmwareBuilt,
  seconds,
  startFirmware,
} from "../helpers/startFirmware";

describe.skipIf(!isFirmwareBuilt)("raycaster", () => {
  // Each press used to be a single step, no matter how long it was.
  test.each<ButtonName>(["left", "right", "forward", "backward"])(
    "keeps moving while %s is held",
    (button) => {
      const board = startFirmware("raycasting");
      board.setButton(button, true);

      const hasMoved = Array.from({ length: 5 }, () => {
        const before = board.display.pixels.slice();
        board.run(seconds(0.1));
        return board.display.pixels.some(
          (color, index) => color !== before[index],
        );
      });

      expect(hasMoved).not.toContain(false);
    },
  );

  // It used to reach 18 frames per second.
  test("stays smooth while the player turns", () => {
    const board = startFirmware("raycasting");
    board.setButton("right", true);
    board.run(seconds(1));

    expect(framesPerSecond(board)).toBeGreaterThan(35);
  });

  test("stands still while no button is pressed", () => {
    const board = startFirmware("raycasting");
    const before = board.display.pixels.slice();
    board.run(seconds(0.5));

    expect(board.display.pixels).toEqual(before);
  });
});
