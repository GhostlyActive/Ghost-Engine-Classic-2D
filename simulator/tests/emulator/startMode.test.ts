import { describe, expect, test } from "bun:test";
import { isMode } from "@/emulator/startMode";
import { isFirmwareBuilt, startFirmware } from "../helpers/startFirmware";

describe("isMode", () => {
  test("only accepts the names of modes", () => {
    expect(isMode("raycasting")).toBe(true);
    expect(isMode("toString")).toBe(false);
    expect(isMode("")).toBe(false);
    expect(isMode(null)).toBe(false);
  });
});

describe.skipIf(!isFirmwareBuilt)("startMode", () => {
  test("reaches the BSP renderer, which draws a minimap", () => {
    const statistics = startFirmware("bsp").frameStatistics();

    expect(statistics?.averagePhaseCycles.hud).toBeGreaterThan(0);
  });

  test("reaches the raycaster, which has no minimap", () => {
    const statistics = startFirmware("raycasting").frameStatistics();

    expect(statistics?.averagePhaseCycles.hud).toBe(0);
  });

  test.each(["editor", "menu"] as const)(
    "reaches the %s, which does not draw 3D frames",
    (mode) => {
      const board = startFirmware(mode);

      expect(board.frameStatistics()).toBeNull();
      expect(board.display.pixels.some((color) => color !== 0)).toBe(true);
    },
  );
});
