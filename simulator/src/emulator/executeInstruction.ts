import { avrInstruction, type CPU } from "avr8js";

const interruptFlag = 0x80;

/**
 * Runs the next instruction and then serves a pending interrupt.
 *
 * After interrupts have been enabled, the processor always runs one more
 * instruction before it serves any. The compiler relies on this whenever it
 * moves the stack pointer in two steps. avr8js leaves the rule out, which
 * would let an interrupt overwrite variables on the stack now and then.
 */
export function executeInstruction(cpu: CPU): void {
  const flagBefore = cpu.SREG & interruptFlag;
  avrInstruction(cpu);

  const flagAfter = cpu.SREG & interruptFlag;
  if (flagAfter > flagBefore) avrInstruction(cpu);

  cpu.tick();
}
