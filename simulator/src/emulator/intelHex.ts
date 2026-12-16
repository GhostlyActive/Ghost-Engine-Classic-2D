const recordType = {
  data: 0x00,
  endOfFile: 0x01,
  extendedSegmentAddress: 0x02,
  extendedLinearAddress: 0x04,
} as const;

const erasedFlash = 0xff;

interface HexRecord {
  type: number;
  address: number;
  data: Uint8Array;
}

function parseRecord(line: string, lineNumber: number): HexRecord {
  const bytes = Uint8Array.fromHex(line.slice(1));
  const checksum = bytes.reduce((sum, byte) => sum + byte, 0) & 0xff;
  if (checksum !== 0 || bytes.length !== bytes[0] + 5) {
    throw new Error(`Firmware file is damaged in line ${lineNumber}.`);
  }
  return {
    type: bytes[3],
    address: (bytes[1] << 8) | bytes[2],
    data: bytes.subarray(4, -1),
  };
}

/** Turns an Intel HEX file, as written by the compiler, into flash contents. */
export function parseIntelHex(text: string, flashSize: number): Uint8Array {
  const flash = new Uint8Array(flashSize).fill(erasedFlash);
  let baseAddress = 0;

  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line.startsWith(":")) continue;

    const record = parseRecord(line.trim(), index + 1);
    if (record.type === recordType.endOfFile) break;

    if (record.type === recordType.data) {
      flash.set(record.data, baseAddress + record.address);
    } else if (record.type === recordType.extendedSegmentAddress) {
      baseAddress = ((record.data[0] << 8) | record.data[1]) << 4;
    } else if (record.type === recordType.extendedLinearAddress) {
      baseAddress = ((record.data[0] << 8) | record.data[1]) << 16;
    }
  }
  return flash;
}
