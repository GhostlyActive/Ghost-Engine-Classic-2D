import { AVRADC, AVRIOPort, AVRSPI, AVRTimer, AVRUSART, CPU } from "avr8js";
import {
  adc,
  boardPins,
  type BoardPin,
  clockFrequency,
  memory,
  ports,
  type PortName,
  spi,
  timer0,
  usart0,
} from "@/emulator/board";
import { executeInstruction } from "@/emulator/executeInstruction";
import { FrameTimer } from "@/emulator/frameTimer";
import { Ssd1351 } from "@/emulator/ssd1351";
import { type ButtonName, buttonPins, displayPins } from "@/emulator/wiring";

const avr8jsRegisterSpace = 0x100;
const untouchedRam = 0xa5;
const supplyVoltage = 5;
const analogSteps = 1024;
const idleBus = 0xff;
const statisticsWindow = clockFrequency;

/** An Arduino Mega 2560 with the OLED and the six buttons of this project. */
export class Mega2560 {
  readonly display = new Ssd1351();
  onSerialLine: (line: string) => void = () => undefined;

  private readonly cpu: CPU;
  private readonly portsByName: Record<PortName, AVRIOPort>;
  private readonly frameTimer = new FrameTimer(statisticsWindow);

  /**
   * @param flash contents of the program memory
   * @param analogNoise reading of the open analog pin (0 to 1023), which the
   *   firmware uses as the seed for its random map
   */
  constructor(flash: Uint8Array, analogNoise: number) {
    this.cpu = new CPU(
      new Uint16Array(flash.slice().buffer),
      memory.sramStart + memory.sramSize - avr8jsRegisterSpace,
    );
    this.cpu.data.fill(untouchedRam, memory.sramStart);

    this.portsByName = {
      portB: new AVRIOPort(this.cpu, ports.portB),
      portD: new AVRIOPort(this.cpu, ports.portD),
      portE: new AVRIOPort(this.cpu, ports.portE),
      portG: new AVRIOPort(this.cpu, ports.portG),
      portH: new AVRIOPort(this.cpu, ports.portH),
    };
    for (const name of Object.keys(buttonPins) as ButtonName[]) {
      this.setButton(name, false);
    }

    new AVRTimer(this.cpu, timer0);
    this.connectDisplay();
    this.connectSerial();
    this.connectAnalogNoise(analogNoise);
    this.connectPhaseMarker();
  }

  get cycles(): number {
    return this.cpu.cycles;
  }

  run(cycles: number): void {
    const { cpu } = this;
    const end = cpu.cycles + cycles;
    while (cpu.cycles < end) {
      executeInstruction(cpu);
    }
  }

  setButton(name: ButtonName, isPressed: boolean): void {
    const pin: BoardPin = boardPins[buttonPins[name]];
    this.portsByName[pin.port].setPin(pin.bit, !isPressed);
  }

  frameStatistics() {
    return this.frameTimer.statistics(this.cpu.cycles);
  }

  /** Bytes between heap and stack that have not been used since the start. */
  untouchedRamBytes(): number {
    let longest = 0;
    let current = 0;
    for (
      let address = memory.sramStart;
      address < this.cpu.data.length;
      address += 1
    ) {
      current = this.cpu.data[address] === untouchedRam ? current + 1 : 0;
      if (current > longest) longest = current;
    }
    return longest;
  }

  private connectDisplay(): void {
    const { cpu, display } = this;
    const bus = new AVRSPI(cpu, spi, clockFrequency);
    const chipSelect = this.outputReader(boardPins[displayPins.chipSelect]);
    const dataCommand = this.outputReader(boardPins[displayPins.dataCommand]);

    bus.onByte = (value) => {
      cpu.addClockEvent(() => {
        bus.completeTransfer(idleBus);
      }, bus.transferCycles);

      if (chipSelect()) return;
      if (dataCommand()) display.writeData(value);
      else display.writeCommand(value);
    };
  }

  private outputReader(pin: BoardPin): () => boolean {
    const register = ports[pin.port].PORT;
    const mask = 1 << pin.bit;
    return () => (this.cpu.data[register] & mask) !== 0;
  }

  private connectSerial(): void {
    const serial = new AVRUSART(this.cpu, usart0, clockFrequency);
    serial.onLineTransmit = (line) => {
      this.onSerialLine(line.trimEnd());
    };
  }

  private connectAnalogNoise(analogNoise: number): void {
    const converter = new AVRADC(this.cpu, adc);
    const middleOfStep = analogNoise + 0.5;
    converter.channelValues[0] = (middleOfStep / analogSteps) * supplyVoltage;
  }

  private connectPhaseMarker(): void {
    const { cpu, display, frameTimer } = this;
    cpu.writeHooks[memory.phaseMarker] = (marker) => {
      frameTimer.markPhase(marker, cpu.cycles, display.pixelsWritten);
    };
  }
}
