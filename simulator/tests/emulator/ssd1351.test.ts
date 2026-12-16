import { describe, expect, test } from "bun:test";
import { displaySize, Ssd1351 } from "@/emulator/ssd1351";

const red = 0xf800;
const green = 0x07e0;

function selectWindow(
  display: Ssd1351,
  [left, right]: [number, number],
  [top, bottom]: [number, number],
): void {
  display.writeCommand(0x15);
  display.writeData(left);
  display.writeData(right);
  display.writeCommand(0x75);
  display.writeData(top);
  display.writeData(bottom);
  display.writeCommand(0x5c);
}

function sendPixels(display: Ssd1351, colors: number[]): void {
  for (const color of colors) {
    display.writeData(color >> 8);
    display.writeData(color & 0xff);
  }
}

function pixelAt(display: Ssd1351, x: number, y: number): number {
  return display.pixels[y * displaySize + x];
}

describe("Ssd1351", () => {
  test("fills the selected window row by row", () => {
    const display = new Ssd1351();
    selectWindow(display, [10, 11], [20, 21]);
    sendPixels(display, [red, green, green, red]);

    expect(pixelAt(display, 10, 20)).toBe(red);
    expect(pixelAt(display, 11, 20)).toBe(green);
    expect(pixelAt(display, 10, 21)).toBe(green);
    expect(pixelAt(display, 11, 21)).toBe(red);
    expect(display.pixelsWritten).toBe(4);
  });

  test("starts again at the top left when the window is full", () => {
    const display = new Ssd1351();
    selectWindow(display, [5, 5], [5, 6]);
    sendPixels(display, [red, red, green]);

    expect(pixelAt(display, 5, 5)).toBe(green);
    expect(pixelAt(display, 5, 6)).toBe(red);
  });

  test("fills column by column in vertical address mode", () => {
    const display = new Ssd1351();
    display.writeCommand(0xa0);
    display.writeData(0b0110_0101);
    selectWindow(display, [0, 1], [0, 1]);
    sendPixels(display, [red, green]);

    expect(pixelAt(display, 0, 0)).toBe(red);
    expect(pixelAt(display, 0, 1)).toBe(green);
    expect(pixelAt(display, 1, 0)).toBe(0);
  });

  test("drops half a pixel when the next command arrives", () => {
    const display = new Ssd1351();
    selectWindow(display, [0, 0], [0, 0]);
    display.writeData(0xff);
    selectWindow(display, [0, 0], [0, 0]);
    sendPixels(display, [green]);

    expect(pixelAt(display, 0, 0)).toBe(green);
  });

  test("follows the display on and off commands", () => {
    const display = new Ssd1351();
    expect(display.isOn).toBe(false);

    display.writeCommand(0xaf);
    expect(display.isOn).toBe(true);

    display.writeCommand(0xae);
    expect(display.isOn).toBe(false);
  });
});
