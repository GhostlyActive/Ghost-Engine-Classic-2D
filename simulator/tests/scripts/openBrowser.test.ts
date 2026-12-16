import { expect, test } from "bun:test";
import { browserCommand } from "../../scripts/openBrowser";

const address = "http://localhost:3000/";

test.each([
  ["darwin", ["open", address]],
  ["linux", ["xdg-open", address]],
  ["win32", ["rundll32", "url.dll,FileProtocolHandler", address]],
] as const)("opens the browser on %s", (platform, command) => {
  expect(browserCommand(platform, address)).toEqual([...command]);
});
