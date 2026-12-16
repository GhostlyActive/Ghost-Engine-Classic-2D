import { clockFrequency } from "@/emulator/board";
import type { Mega2560 } from "@/emulator/mega2560";

const cyclesPerMillisecond = clockFrequency / 1000;
const longestGap = 100;
const computeBudget = 14;
const speedWindow = 2000;

/**
 * Runs the emulated board in step with the wall clock. If the computer is too
 * slow, the emulation falls behind instead of blocking the page. The cycle
 * counts, and with them all performance figures, stay correct.
 */
export class Simulation {
  /** Emulated time divided by real time, 1 means real time. */
  speed = 1;

  private previousTimestamp: number | null = null;
  private animationFrame = 0;
  private windowStart: number | null = null;
  private windowCycles = 0;

  constructor(
    private readonly machine: Mega2560,
    private readonly onStep: () => void,
  ) {}

  start(): void {
    this.animationFrame = requestAnimationFrame(this.step);
  }

  stop(): void {
    cancelAnimationFrame(this.animationFrame);
  }

  private readonly step = (timestamp: number): void => {
    const elapsed = timestamp - (this.previousTimestamp ?? timestamp);
    this.previousTimestamp = timestamp;

    // Browsers pause hidden pages. The board pauses with them.
    const wasPaused = elapsed > longestGap;
    if (wasPaused) {
      this.startMeasurement(timestamp);
    } else {
      this.runFor(elapsed);
      this.measureSpeed(timestamp);
    }

    this.onStep();
    this.animationFrame = requestAnimationFrame(this.step);
  };

  private runFor(milliseconds: number): void {
    const deadline = performance.now() + computeBudget;
    const start = this.machine.cycles;
    const end = start + milliseconds * cyclesPerMillisecond;

    while (this.machine.cycles < end && performance.now() < deadline) {
      this.machine.run(
        Math.min(cyclesPerMillisecond, end - this.machine.cycles),
      );
    }
    this.windowCycles += this.machine.cycles - start;
  }

  private measureSpeed(timestamp: number): void {
    this.windowStart ??= timestamp;
    const elapsed = timestamp - this.windowStart;
    if (elapsed < speedWindow) return;

    this.speed = this.windowCycles / cyclesPerMillisecond / elapsed;
    this.startMeasurement(timestamp);
  }

  private startMeasurement(timestamp: number): void {
    this.windowStart = timestamp;
    this.windowCycles = 0;
  }
}
