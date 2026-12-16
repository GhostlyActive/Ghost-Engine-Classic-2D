/*
 * The page keeps its settings in the address, so that a link or a reload
 * leads to the same view again.
 */
export function readAddressParameter(name: string): string | null {
  return new URLSearchParams(location.search).get(name);
}

export function writeAddressParameter(name: string, value: string): void {
  const address = new URL(location.href);
  address.searchParams.set(name, value);
  history.replaceState(null, "", address);
}
