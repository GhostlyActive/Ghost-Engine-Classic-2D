/** Order and meaning match `FramePhase` in include/Frame_Marker.h. */
export const phaseNames = ["world", "hud", "input"] as const;
export type PhaseName = (typeof phaseNames)[number];
export type PhaseCycles = Record<PhaseName, number>;

const firstPhaseMarker = 1;

interface Frame {
  endCycle: number;
  cycles: number;
  pixels: number;
  phases: PhaseCycles;
}

export interface FrameStatistics {
  averageCycles: number;
  slowestCycles: number;
  averagePixels: number;
  averagePhaseCycles: PhaseCycles;
}

function emptyPhases(): PhaseCycles {
  return { world: 0, hud: 0, input: 0 };
}

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Measures frames by the markers that the firmware sets in each phase. */
export class FrameTimer {
  private frames: Frame[] = [];
  private currentPhase: PhaseName | null = null;
  private phaseStart = 0;
  private frameStart = 0;
  private framePixelsStart = 0;
  private phases = emptyPhases();

  constructor(private readonly windowCycles: number) {}

  markPhase(marker: number, cycle: number, pixelsWritten: number): void {
    if (this.currentPhase !== null) {
      this.phases[this.currentPhase] += cycle - this.phaseStart;
    }
    if (marker === firstPhaseMarker) {
      if (this.currentPhase !== null) this.finishFrame(cycle, pixelsWritten);
      this.frameStart = cycle;
      this.framePixelsStart = pixelsWritten;
      this.phases = emptyPhases();
    }
    this.currentPhase = phaseNames[marker - firstPhaseMarker] ?? null;
    this.phaseStart = cycle;
  }

  /** Averages over the latest frames, or null while no frames are drawn. */
  statistics(currentCycle: number): FrameStatistics | null {
    const oldest = currentCycle - this.windowCycles;
    this.frames = this.frames.filter((frame) => frame.endCycle >= oldest);
    if (this.frames.length === 0) return null;

    const { frames } = this;
    const averagePhase = (name: PhaseName) =>
      average(frames.map((frame) => frame.phases[name]));

    return {
      averageCycles: average(frames.map((frame) => frame.cycles)),
      slowestCycles: Math.max(...frames.map((frame) => frame.cycles)),
      averagePixels: average(frames.map((frame) => frame.pixels)),
      averagePhaseCycles: {
        world: averagePhase("world"),
        hud: averagePhase("hud"),
        input: averagePhase("input"),
      },
    };
  }

  private finishFrame(cycle: number, pixelsWritten: number): void {
    this.frames.push({
      endCycle: cycle,
      cycles: cycle - this.frameStart,
      pixels: pixelsWritten - this.framePixelsStart,
      phases: this.phases,
    });
  }
}
