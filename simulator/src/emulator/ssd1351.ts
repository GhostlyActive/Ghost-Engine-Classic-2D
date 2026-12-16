export const displaySize = 128;

const command = {
  setColumn: 0x15,
  writeRam: 0x5c,
  setRow: 0x75,
  setRemap: 0xa0,
  displayOff: 0xae,
  displayOn: 0xaf,
} as const;

const verticalIncrement = 0b1;
const lastLine = displaySize - 1;

/**
 * The part of the SSD1351 display controller that the Adafruit driver uses.
 * Pixels are stored as RGB565, exactly as the firmware sends them.
 */
export class Ssd1351 {
  readonly pixels = new Uint16Array(displaySize * displaySize);
  pixelsWritten = 0;
  isOn = false;

  private activeCommand = 0;
  private parameterCount = 0;
  private pendingHighByte: number | null = null;
  private firstColumn = 0;
  private lastColumn = lastLine;
  private firstRow = 0;
  private lastRow = lastLine;
  private column = 0;
  private row = 0;
  private columnsFirst = true;

  writeCommand(value: number): void {
    this.activeCommand = value;
    this.parameterCount = 0;
    this.pendingHighByte = null;

    if (value === command.writeRam) {
      this.column = this.firstColumn;
      this.row = this.firstRow;
    } else if (value === command.displayOn) {
      this.isOn = true;
    } else if (value === command.displayOff) {
      this.isOn = false;
    }
  }

  writeData(value: number): void {
    if (this.activeCommand === command.writeRam) {
      this.writePixelByte(value);
      return;
    }

    const isFirstParameter = this.parameterCount === 0;
    this.parameterCount += 1;

    if (this.activeCommand === command.setColumn) {
      if (isFirstParameter) this.firstColumn = value & lastLine;
      else this.lastColumn = value & lastLine;
    } else if (this.activeCommand === command.setRow) {
      if (isFirstParameter) this.firstRow = value & lastLine;
      else this.lastRow = value & lastLine;
    } else if (this.activeCommand === command.setRemap) {
      this.columnsFirst = (value & verticalIncrement) === 0;
    }
  }

  private writePixelByte(value: number): void {
    if (this.pendingHighByte === null) {
      this.pendingHighByte = value;
      return;
    }
    this.pixels[this.row * displaySize + this.column] =
      (this.pendingHighByte << 8) | value;
    this.pendingHighByte = null;
    this.pixelsWritten += 1;
    this.advance();
  }

  private advance(): void {
    if (this.columnsFirst) {
      if (this.nextColumn()) this.nextRow();
    } else if (this.nextRow()) {
      this.nextColumn();
    }
  }

  private nextColumn(): boolean {
    const wraps = this.column === this.lastColumn;
    this.column = wraps ? this.firstColumn : (this.column + 1) & lastLine;
    return wraps;
  }

  private nextRow(): boolean {
    const wraps = this.row === this.lastRow;
    this.row = wraps ? this.firstRow : (this.row + 1) & lastLine;
    return wraps;
  }
}
