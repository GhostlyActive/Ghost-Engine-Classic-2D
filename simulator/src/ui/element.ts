/** Looks up an element of index.html and checks that it has the right type. */
export function getElement<ElementType extends HTMLElement>(
  id: string,
  type: new () => ElementType,
): ElementType {
  const element = document.getElementById(id);
  if (!(element instanceof type)) {
    throw new Error(`Element #${id} is missing in index.html.`);
  }
  return element;
}
