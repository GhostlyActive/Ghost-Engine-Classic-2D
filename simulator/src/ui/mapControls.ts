import { getElement } from "@/ui/element";
import {
  readAddressParameter,
  writeAddressParameter,
} from "@/utils/addressParameters";

const highestMapNumber = 1023;
const mapParameter = "map";

function randomMapNumber(): number {
  return Math.floor(Math.random() * (highestMapNumber + 1));
}

function mapNumberFromAddress(): number {
  const value = readAddressParameter(mapParameter);
  return value === null ? randomMapNumber() : Number(value);
}

function toMapNumber(value: number): number {
  const isUsable = Number.isInteger(value) && value >= 0;
  return isUsable ? Math.min(value, highestMapNumber) : 0;
}

/** Lets the user restart the board and pick a random map. */
export class MapControls {
  private readonly input = getElement("map-number", HTMLInputElement);

  constructor(onRestart: () => void) {
    this.mapNumber = mapNumberFromAddress();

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
    writeAddressParameter(mapParameter, mapNumber.toString());
  }
}
