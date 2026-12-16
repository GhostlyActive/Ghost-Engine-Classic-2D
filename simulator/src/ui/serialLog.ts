const longestLog = 200;

/** Shows what the firmware prints to the serial port. */
export class SerialLog {
  private lines: string[] = [];

  constructor(private readonly output: HTMLElement) {}

  append(line: string): void {
    this.lines = [...this.lines, line].slice(-longestLog);
    this.output.textContent = this.lines.join("\n");
    this.output.scrollTop = this.output.scrollHeight;
  }

  clear(): void {
    this.lines = [];
    this.output.textContent = "";
  }
}
