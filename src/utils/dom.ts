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

export function isVisible(el: Element | null | undefined): boolean {
  if (!el) return false;
  if (!(el instanceof HTMLElement)) return false;
  if (
    el.tagName.toLowerCase() === "input" &&
    (el as HTMLInputElement).type === "hidden"
  )
    return false;

  const style = window.getComputedStyle(el);
  if (style.display === "none") return false;
  if (style.visibility === "hidden") return false;
  if (style.opacity === "0") return false;

  // If the element takes up no space, it's effectively invisible
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;

  return true;
}
