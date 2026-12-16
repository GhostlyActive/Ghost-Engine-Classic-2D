import {
  adcConfig,
  portBConfig,
  portDConfig,
  portEConfig,
  portGConfig,
  portHConfig,
  spiConfig,
  timer0Config,
  usart0Config,
} from "avr8js";

/*
 * avr8js ships with the settings of the ATmega328P. The registers used here
 * have the same addresses on the ATmega2560, but the interrupt vectors differ
 * (ATmega2560 data sheet, chapter "Interrupts").
 */
export const timer0 = {
  ...timer0Config,
  compAInterrupt: 0x2a,
  compBInterrupt: 0x2c,
  ovfInterrupt: 0x2e,
  compPortA: portBConfig.PORT,
  compPinA: 7,
  compPortB: portGConfig.PORT,
  compPinB: 5,
};

export const spi = { ...spiConfig, spiInterrupt: 0x30 };

export const usart0 = {
  ...usart0Config,
  rxCompleteInterrupt: 0x32,
  dataRegisterEmptyInterrupt: 0x34,
  txCompleteInterrupt: 0x36,
};

export const adc = { ...adcConfig, adcInterrupt: 0x3a };

const withoutInterrupts = { pinChange: undefined, externalInterrupts: [] };

export const ports = {
  portB: { ...portBConfig, ...withoutInterrupts },
  portD: { ...portDConfig, ...withoutInterrupts },
  portE: { ...portEConfig, ...withoutInterrupts },
  portG: { ...portGConfig, ...withoutInterrupts },
  portH: { ...portHConfig, ...withoutInterrupts },
};

export type PortName = keyof typeof ports;

export interface BoardPin {
  port: PortName;
  bit: number;
}

/** Arduino pin numbers of the Mega 2560 and the port bits behind them. */
export const boardPins = {
  2: { port: "portE", bit: 4 },
  3: { port: "portE", bit: 5 },
  4: { port: "portG", bit: 5 },
  5: { port: "portE", bit: 3 },
  6: { port: "portH", bit: 3 },
  7: { port: "portH", bit: 4 },
  8: { port: "portH", bit: 5 },
  9: { port: "portH", bit: 6 },
  10: { port: "portB", bit: 4 },
  11: { port: "portB", bit: 5 },
  12: { port: "portB", bit: 6 },
  13: { port: "portB", bit: 7 },
} as const satisfies Record<number, BoardPin>;

export const memory = {
  flashSize: 0x40000,
  sramStart: 0x200,
  sramSize: 0x2000,
  /** Spare register that the firmware uses for its phase markers. */
  phaseMarker: 0x3e,
} as const;

export const clockFrequency = 16_000_000;
