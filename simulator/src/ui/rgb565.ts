const opaque = 0xff000000;

function expand(value: number, bits: number): number {
  return Math.round((value * 255) / ((1 << bits) - 1));
}

/** Converts RGB565 to the byte order of canvas image data (ABGR). */
export function rgb565ToCanvas(color: number): number {
  const red = expand(color >> 11, 5);
  const green = expand((color >> 5) & 0x3f, 6);
  const blue = expand(color & 0x1f, 5);
  return (opaque | (blue << 16) | (green << 8) | red) >>> 0;
}
