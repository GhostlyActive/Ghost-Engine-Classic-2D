import { displaySize, type Ssd1351 } from "@/emulator/ssd1351";
import { rgb565ToCanvas } from "@/ui/rgb565";

const black = rgb565ToCanvas(0);
const colorTable = Uint32Array.from({ length: 0x10000 }, (_, color) =>
  rgb565ToCanvas(color),
);

/** Shows the memory of the display controller, including half-drawn frames. */
export class DisplayCanvas {
  private readonly context: CanvasRenderingContext2D;
  private readonly image = new ImageData(displaySize, displaySize);
  private readonly imagePixels = new Uint32Array(this.image.data.buffer);

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser does not support canvas.");
    this.context = context;
  }

  draw({ isOn, pixels }: Ssd1351): void {
    for (let index = 0; index < pixels.length; index += 1) {
      this.imagePixels[index] = isOn ? colorTable[pixels[index]] : black;
    }
    this.context.putImageData(this.image, 0, 0);
  }
}
