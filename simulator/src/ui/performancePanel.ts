import { clockFrequency } from "@/emulator/board";
import {
  type FrameStatistics,
  type PhaseName,
  phaseNames,
} from "@/emulator/frameTimer";
import { getElement } from "@/ui/element";

const noValue = "–";
const realTimeTolerance = 0.95;
const wholeNumber = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("en", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const percent = new Intl.NumberFormat("en", { style: "percent" });

function milliseconds(cycles: number): string {
  return `${oneDecimal.format((cycles / clockFrequency) * 1000)} ms`;
}

export interface PerformanceReading {
  statistics: FrameStatistics | null;
  untouchedRamBytes: number;
  speed: number;
}

/** Shows how long the board needs for a frame and what it spends it on. */
export class PerformancePanel {
  private readonly framesPerSecond = getElement(
    "frames-per-second",
    HTMLElement,
  );
  private readonly frameTime = getElement("frame-time", HTMLElement);
  private readonly slowestFrame = getElement("slowest-frame", HTMLElement);
  private readonly pixelsPerFrame = getElement("pixels-per-frame", HTMLElement);
  private readonly untouchedRam = getElement("untouched-ram", HTMLElement);
  private readonly speedNotice = getElement("speed-notice", HTMLElement);

  update({ statistics, untouchedRamBytes, speed }: PerformanceReading): void {
    this.framesPerSecond.textContent = statistics
      ? oneDecimal.format(clockFrequency / statistics.averageCycles)
      : noValue;
    this.frameTime.textContent = statistics
      ? milliseconds(statistics.averageCycles)
      : noValue;
    this.slowestFrame.textContent = statistics
      ? milliseconds(statistics.slowestCycles)
      : noValue;
    this.pixelsPerFrame.textContent = statistics
      ? wholeNumber.format(statistics.averagePixels)
      : noValue;
    this.untouchedRam.textContent = `${wholeNumber.format(untouchedRamBytes)} bytes`;

    for (const name of phaseNames) this.updatePhase(name, statistics);

    this.speedNotice.hidden = speed >= realTimeTolerance;
    this.speedNotice.textContent = `Your computer reaches ${percent.format(speed)} of real time. The picture moves slower than on the board, the figures are still correct.`;
  }

  private updatePhase(
    name: PhaseName,
    statistics: FrameStatistics | null,
  ): void {
    const cycles = statistics?.averagePhaseCycles[name] ?? 0;
    const share = statistics ? cycles / statistics.averageCycles : 0;

    getElement(`phase-${name}-bar`, HTMLElement).style.flexGrow =
      share.toString();
    getElement(`phase-${name}-time`, HTMLElement).textContent = statistics
      ? milliseconds(cycles)
      : noValue;
    getElement(`phase-${name}-share`, HTMLElement).textContent = statistics
      ? percent.format(share)
      : noValue;
  }
}
