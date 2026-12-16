import { clockFrequency } from "@/emulator/board";
import type { Mega2560 } from "@/emulator/mega2560";

/** The display driver alone waits 0.4 s for the reset of the display. */
const bootTime = 0.8 * clockFrequency;
const pressDuration = 0.1 * clockFrequency;

/** Boots the board and confirms PLAY, the first entry of the start menu. */
export function startPlayMode(board: Mega2560): void {
  board.run(bootTime);
  board.setButton("action1", true);
  board.run(pressDuration);
  board.setButton("action1", false);
}
