import { isMode, type Mode } from "@/emulator/startMode";
import { getElement } from "@/ui/element";
import {
  readAddressParameter,
  writeAddressParameter,
} from "@/utils/addressParameters";

const modeParameter = "mode";
const defaultMode: Mode = "bsp";

/** Lets the user choose between the renderers, the map editor and the menu. */
export class ModeControls {
  private readonly buttons = getElement("modes", HTMLElement).querySelectorAll(
    "button",
  );
  private readonly modeDependentElements =
    document.querySelectorAll<HTMLElement>("[data-visible-in]");
  private currentMode = defaultMode;

  constructor(onChange: () => void) {
    const requestedMode = readAddressParameter(modeParameter);
    this.mode = isMode(requestedMode) ? requestedMode : defaultMode;

    for (const button of this.buttons) {
      button.addEventListener("click", () => {
        const { mode } = button.dataset;
        if (!isMode(mode)) return;
        this.mode = mode;
        onChange();
      });
    }
  }

  get mode(): Mode {
    return this.currentMode;
  }

  private set mode(mode: Mode) {
    this.currentMode = mode;
    writeAddressParameter(modeParameter, mode);

    for (const button of this.buttons) {
      button.ariaPressed = (button.dataset.mode === mode).toString();
    }
    for (const element of this.modeDependentElements) {
      const modes = element.dataset.visibleIn?.split(" ") ?? [];
      element.hidden = !modes.includes(mode);
    }
  }
}
