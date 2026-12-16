import { describe, expect, test } from "bun:test";
import { FrameTimer } from "@/emulator/frameTimer";

const world = 1;
const hud = 2;
const input = 3;

function markFrame(timer: FrameTimer, start: number, pixels: number): void {
  timer.markPhase(world, start, pixels);
  timer.markPhase(hud, start + 60, pixels);
  timer.markPhase(input, start + 90, pixels);
}

describe("FrameTimer", () => {
  test("has no figures before the first frame is complete", () => {
    const timer = new FrameTimer(1000);
    markFrame(timer, 0, 0);

    expect(timer.statistics(95)).toBeNull();
  });

  test("splits the frame time into its phases", () => {
    const timer = new FrameTimer(1000);
    markFrame(timer, 0, 0);
    timer.markPhase(world, 100, 40);

    expect(timer.statistics(100)).toEqual({
      averageCycles: 100,
      slowestCycles: 100,
      averagePixels: 40,
      averagePhaseCycles: { world: 60, hud: 30, input: 10 },
    });
  });

  test("averages over the frames inside the time window", () => {
    const timer = new FrameTimer(350);
    markFrame(timer, 0, 0);
    markFrame(timer, 100, 10);
    markFrame(timer, 300, 30);
    timer.markPhase(world, 400, 60);

    expect(timer.statistics(400)?.averageCycles).toBe(400 / 3);
    expect(timer.statistics(400)?.slowestCycles).toBe(200);
    expect(timer.statistics(600)?.averageCycles).toBe(150);
  });

  test("reports nothing once the firmware stops drawing frames", () => {
    const timer = new FrameTimer(1000);
    markFrame(timer, 0, 0);
    timer.markPhase(world, 100, 0);

    expect(timer.statistics(1101)).toBeNull();
  });
});
