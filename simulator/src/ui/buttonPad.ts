import { type ButtonName, buttonPins } from "@/emulator/wiring";

const keys = new Map<string, ButtonName>([
  ["KeyW", "forward"],
  ["ArrowUp", "forward"],
  ["KeyS", "backward"],
  ["ArrowDown", "backward"],
  ["KeyA", "left"],
  ["ArrowLeft", "left"],
  ["KeyD", "right"],
  ["ArrowRight", "right"],
  ["KeyE", "action1"],
  ["KeyQ", "action2"],
]);

type ButtonListener = (name: ButtonName, isPressed: boolean) => void;

function isButtonName(name: string | undefined): name is ButtonName {
  return name !== undefined && name in buttonPins;
}

/** Connects the keyboard and the buttons on the page to the six inputs. */
export function connectButtonPad(
  container: HTMLElement,
  onChange: ButtonListener,
): void {
  const elements = new Map<ButtonName, HTMLButtonElement>();

  const setPressed: ButtonListener = (name, isPressed) => {
    elements.get(name)?.classList.toggle("is-pressed", isPressed);
    onChange(name, isPressed);
  };

  for (const element of container.querySelectorAll("button")) {
    const name = element.dataset.button;
    if (!isButtonName(name)) continue;

    elements.set(name, element);
    element.addEventListener("pointerdown", (event) => {
      element.setPointerCapture(event.pointerId);
      setPressed(name, true);
    });
    for (const release of ["pointerup", "pointercancel"] as const) {
      element.addEventListener(release, () => {
        setPressed(name, false);
      });
    }
  }

  const handleKey = (event: KeyboardEvent): void => {
    const name = keys.get(event.code);
    const isTyping = event.target instanceof HTMLInputElement;
    if (!name || isTyping || event.ctrlKey || event.metaKey) return;

    event.preventDefault();
    if (!event.repeat) setPressed(name, event.type === "keydown");
  };
  window.addEventListener("keydown", handleKey);
  window.addEventListener("keyup", handleKey);
  window.addEventListener("blur", () => {
    for (const name of elements.keys()) setPressed(name, false);
  });
}
