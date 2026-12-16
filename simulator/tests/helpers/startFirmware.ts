import { existsSync, readFileSync } from "node:fs";
import { clockFrequency, memory } from "@/emulator/board";
import { parseIntelHex } from "@/emulator/intelHex";
import { Mega2560 } from "@/emulator/mega2560";
import { type Mode, startMode } from "@/emulator/startMode";
import { firmwareFile } from "../../scripts/platformio";

const anyMapNumber = 123;

/** The firmware exists after `bun run dev` or `bun run build`. */
export const isFirmwareBuilt = existsSync(firmwareFile);

export function seconds(duration: number): number {
  return duration * clockFrequency;
}

/** Boots the compiled firmware and waits until the first picture is done. */
export function startFirmware(mode: Mode, mapNumber = anyMapNumber): Mega2560 {
  const flash = parseIntelHex(
    readFileSync(firmwareFile, "utf8"),
    memory.flashSize,
  );
  const board = new Mega2560(flash, mapNumber);
  startMode(board, mode);
  board.run(seconds(0.5));
  return board;
}

export function framesPerSecond(board: Mega2560): number {
  const statistics = board.frameStatistics();
  return statistics ? clockFrequency / statistics.averageCycles : 0;
}
