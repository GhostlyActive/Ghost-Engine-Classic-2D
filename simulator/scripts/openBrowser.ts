/** The command that opens an address in the default browser. */
export function browserCommand(
  platform: NodeJS.Platform,
  address: string,
): string[] {
  switch (platform) {
    case "darwin":
      return ["open", address];
    case "win32":
      return ["rundll32", "url.dll,FileProtocolHandler", address];
    default:
      return ["xdg-open", address];
  }
}

/** Opens the browser if possible. The address is printed in any case. */
export function openBrowser(address: string): void {
  const command = browserCommand(process.platform, address);
  if (!Bun.which(command[0])) return;
  Bun.spawn(command, { stdout: "ignore", stderr: "ignore" });
}
