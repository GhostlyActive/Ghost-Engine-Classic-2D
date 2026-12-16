import type { BuildEvent, FirmwareInfo } from "@/firmware/firmwareInfo";
import { getElement } from "@/ui/element";

const buildTime = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "medium",
});
const kilobytes = new Intl.NumberFormat("en", {
  style: "unit",
  unit: "kilobyte",
  maximumFractionDigits: 1,
});

/** Shows which firmware is running and why a build failed. */
export class FirmwareStatus {
  private readonly line = getElement("firmware-status", HTMLElement);
  private readonly failure = getElement("build-failure", HTMLElement);
  private readonly failureOutput = getElement("build-output", HTMLElement);

  showRunning({ builtAt, flash, ram }: FirmwareInfo): void {
    this.failure.hidden = true;
    this.line.textContent = `Firmware from ${buildTime.format(new Date(builtAt))}, ${kilobytes.format(flash.usedBytes / 1000)} flash, ${kilobytes.format(ram.usedBytes / 1000)} static RAM`;
  }

  showBuild(event: BuildEvent): void {
    if (event.type === "building") {
      this.line.textContent = "Source code changed, building the firmware…";
    } else if (event.type === "failed") {
      this.line.textContent = "Build failed, still running the last firmware.";
      this.failure.hidden = false;
      this.failureOutput.textContent = event.output;
    }
  }

  showError(error: unknown): void {
    this.line.textContent =
      error instanceof Error ? error.message : "Something went wrong.";
  }
}
