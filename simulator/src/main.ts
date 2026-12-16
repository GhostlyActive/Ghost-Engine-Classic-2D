import { Mega2560 } from "@/emulator/mega2560";
import { startMode } from "@/emulator/startMode";
import type { ButtonName } from "@/emulator/wiring";
import { isPublishedPage } from "@/environment";
import {
  type Firmware,
  loadFirmware,
  watchBuilds,
} from "@/firmware/firmwareClient";
import { Simulation } from "@/simulation";
import { connectButtonPad } from "@/ui/buttonPad";
import { DisplayCanvas } from "@/ui/displayCanvas";
import { getElement } from "@/ui/element";
import { FirmwareStatus } from "@/ui/firmwareStatus";
import { MapControls } from "@/ui/mapControls";
import { ModeControls } from "@/ui/modeControls";
import { PerformancePanel } from "@/ui/performancePanel";
import { SerialLog } from "@/ui/serialLog";

const panelInterval = 250;

const canvas = new DisplayCanvas(getElement("display", HTMLCanvasElement));
const panel = new PerformancePanel();
const serialLog = new SerialLog(getElement("serial-log", HTMLElement));
const status = new FirmwareStatus();

let firmware: Firmware | null = null;
let machine: Mega2560 | null = null;
let simulation: Simulation | null = null;

function restart(): void {
  if (!firmware) return;
  simulation?.stop();
  serialLog.clear();

  const board = new Mega2560(firmware.flash, mapControls.mapNumber);
  board.onSerialLine = (line) => {
    serialLog.append(line);
  };
  startMode(board, modeControls.mode);

  machine = board;
  simulation = new Simulation(board, () => {
    canvas.draw(board.display);
  });
  simulation.start();
}

async function loadAndStart(): Promise<void> {
  try {
    firmware = await loadFirmware();
    status.showRunning(firmware.info);
    restart();
  } catch (error) {
    status.showError(error);
  }
}

const modeControls = new ModeControls(restart);
const mapControls = new MapControls(restart);

connectButtonPad(
  getElement("button-pad", HTMLElement),
  (name: ButtonName, isPressed: boolean) => {
    machine?.setButton(name, isPressed);
  },
);

setInterval(() => {
  if (!machine || !simulation) return;
  panel.update({
    statistics: machine.frameStatistics(),
    untouchedRamBytes: machine.untouchedRamBytes(),
    speed: simulation.speed,
  });
}, panelInterval);

await loadAndStart();

if (isPublishedPage) {
  getElement("licenses", HTMLElement).hidden = false;
} else {
  watchBuilds((event) => {
    if (event.type === "built") void loadAndStart();
    else status.showBuild(event);
  });
}
