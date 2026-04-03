export function assertIsHTMLElement(el: unknown): asserts el is HTMLElement {
  if (!(el instanceof HTMLElement)) {
    throw new Error(`Element is not an HTMLElement`);
  }
}

export function isHTMLInputElement(el: unknown): el is HTMLInputElement {
  return el instanceof HTMLInputElement;
}

export function isHTMLTextAreaElement(el: unknown): el is HTMLTextAreaElement {
  return el instanceof HTMLTextAreaElement;
}
