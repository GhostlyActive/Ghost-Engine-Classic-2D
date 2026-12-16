import { clockFrequency } from "@/emulator/board";
import type { Mega2560 } from "@/emulator/mega2560";
import type { ButtonName } from "@/emulator/wiring";

export type Mode = "bsp" | "raycasting" | "editor" | "menu";

/** The buttons that lead from the start menu of the firmware to a mode. */
const pathFromMenu: Record<Mode, ButtonName[]> = {
  bsp: ["action1"],
  raycasting: ["backward", "action1", "action2"],
  editor: ["backward", "action1"],
  menu: [],
};

/** The display driver alone waits 0.4 s for the reset of the display. */
const bootTime = 0.8 * clockFrequency;
const pressDuration = 0.1 * clockFrequency;

/** Time that the firmware needs to draw the next screen. */
const pauseDuration = 0.1 * clockFrequency;

export function isMode(value: string | null | undefined): value is Mode {
  return typeof value === "string" && Object.hasOwn(pathFromMenu, value);
}

/** Boots the board and presses the buttons that lead to the mode. */
export function startMode(board: Mega2560, mode: Mode): void {
  board.run(bootTime);
  for (const button of pathFromMenu[mode]) {
    board.setButton(button, true);
    board.run(pressDuration);
    board.setButton(button, false);
    board.run(pauseDuration);
  }
}
