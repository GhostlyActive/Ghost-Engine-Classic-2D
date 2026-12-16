import { CPU } from "avr8js";
import { describe, expect, test } from "bun:test";
import { memory, timer0 } from "@/emulator/board";
import { executeInstruction } from "@/emulator/executeInstruction";

const enableInterrupts = 0x9478;
const loadSevenIntoR17 = 0xe017;
const noOperation = 0x0000;

const overflowInterrupt = {
  address: timer0.ovfInterrupt,
  enableRegister: timer0.TIMSK,
  enableMask: timer0.TOIE,
  flagRegister: timer0.TIFR,
  flagMask: timer0.TOV,
};

function createCpu(instructions: number[]): CPU {
  const flash = new Uint16Array(memory.flashSize / 2);
  flash.set(instructions);
  return new CPU(flash);
}

describe("executeInstruction", () => {
  test("runs one more instruction after interrupts have been enabled", () => {
    const cpu = createCpu([enableInterrupts, loadSevenIntoR17]);
    cpu.queueInterrupt(overflowInterrupt);

    executeInstruction(cpu);

    expect(cpu.data[17]).toBe(7);
    expect(cpu.pc).toBe(timer0.ovfInterrupt);
  });

  test("serves an interrupt right away if interrupts were enabled", () => {
    const cpu = createCpu([enableInterrupts, noOperation, noOperation]);
    executeInstruction(cpu);
    cpu.queueInterrupt(overflowInterrupt);

    executeInstruction(cpu);

    expect(cpu.pc).toBe(timer0.ovfInterrupt);
  });
});
