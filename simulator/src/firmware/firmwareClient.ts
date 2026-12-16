import { memory } from "@/emulator/board";
import { parseIntelHex } from "@/emulator/intelHex";
import type { BuildEvent, FirmwareInfo } from "@/firmware/firmwareInfo";

export interface Firmware {
  flash: Uint8Array;
  info: FirmwareInfo;
}

async function request(path: string): Promise<Response> {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw new Error(`${path} could not be loaded.`);
  return response;
}

export async function loadFirmware(): Promise<Firmware> {
  const [hexFile, info] = await Promise.all([
    request("firmware.hex").then((response) => response.text()),
    request("firmware.json").then(
      (response) => response.json() as Promise<FirmwareInfo>,
    ),
  ]);
  return { flash: parseIntelHex(hexFile, memory.flashSize), info };
}

export function watchBuilds(onEvent: (event: BuildEvent) => void): void {
  const source = new EventSource("events");
  source.onmessage = (message: MessageEvent<string>) => {
    onEvent(JSON.parse(message.data) as BuildEvent);
  };
}
