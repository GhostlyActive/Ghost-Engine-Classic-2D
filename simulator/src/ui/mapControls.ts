import { getElement } from "@/ui/element";

const highestMapNumber = 1023;
const mapParameter = "map";
const skipMenuKey = "skipMenu";

function randomMapNumber(): number {
  return Math.floor(Math.random() * (highestMapNumber + 1));
}

function mapNumberFromAddress(): number {
  const value = new URLSearchParams(location.search).get(mapParameter);
  return value === null ? randomMapNumber() : Number(value);
}

function toMapNumber(value: number): number {
  const isUsable = Number.isInteger(value) && value >= 0;
  return isUsable ? Math.min(value, highestMapNumber) : 0;
}

/** Lets the user restart the board, pick a map and skip the start menu. */
export class MapControls {
  private readonly input = getElement("map-number", HTMLInputElement);
  private readonly skipMenu = getElement("skip-menu", HTMLInputElement);

  constructor(onRestart: () => void) {
    this.mapNumber = mapNumberFromAddress();
    this.skipMenu.checked = localStorage.getItem(skipMenuKey) !== "false";

    this.skipMenu.addEventListener("change", () => {
      localStorage.setItem(skipMenuKey, this.skipMenu.checked.toString());
    });
    this.input.addEventListener("change", () => {
      this.mapNumber = this.input.valueAsNumber;
      this.input.blur();
      onRestart();
    });
    getElement("restart", HTMLButtonElement).addEventListener("click", () => {
      onRestart();
    });
    getElement("random-map", HTMLButtonElement).addEventListener(
      "click",
      () => {
        this.mapNumber = randomMapNumber();
        onRestart();
      },
    );
  }

  get mapNumber(): number {
    return this.input.valueAsNumber;
  }

  private set mapNumber(value: number) {
    const mapNumber = toMapNumber(value);
    this.input.valueAsNumber = mapNumber;

    const address = new URL(location.href);
    address.searchParams.set(mapParameter, mapNumber.toString());
    history.replaceState(null, "", address);
  }

  get startsInGame(): boolean {
    return this.skipMenu.checked;
  }
}
