/*
 * How the project is wired. These pin numbers have to match
 * include/Controls.h and include/Display_Driver.h.
 */
export const buttonPins = {
  forward: 2,
  backward: 3,
  left: 4,
  right: 5,
  action1: 6,
  action2: 7,
} as const;

export type ButtonName = keyof typeof buttonPins;

export const displayPins = { dataCommand: 9, chipSelect: 10 } as const;
