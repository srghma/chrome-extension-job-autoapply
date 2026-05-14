import { nonEmptyString_afterTrim, type NonEmptyStringTrimmed } from '@gemini-ocr-automate-images-upload-chrome-extension/utils/non-empty-string-trimmed';
import type { FormAnswers } from './types';

export function normalizeLabel(s: NonEmptyStringTrimmed): NonEmptyStringTrimmed {
  return nonEmptyString_afterTrim(s.toLowerCase().replace(/\s+/g, ' ').replace(/\*/g, ''));
}

export function findAnswer(answers: FormAnswers, label: NonEmptyStringTrimmed): NonEmptyStringTrimmed | undefined {
  const normLabel = normalizeLabel(label);

  for (const [key, value] of Object.entries(answers)) {
    // Split by | to handle multiple possible matches as requested
    const options = key.split('|').map(o => normalizeLabel(o));

    if (options.some(opt => normLabel.includes(opt) || opt.includes(normLabel))) {
      return value;
    }
  }
  return undefined;
}

export function getFieldType(container: HTMLElement): 'radio' | 'select' | 'textarea' | 'text' {
  if (container.querySelector('input[type="radio"]')) return 'radio';
  if (container.querySelector('select')) return 'select';
  if (container.querySelector('textarea')) return 'textarea';
  return 'text';
}

export async function fillField(container: HTMLElement, label: string, answers: FormAnswers): Promise<boolean> {
  const answer = findAnswer(answers, label as RawLabel);
  if (!answer) return false;

  const input = container.querySelector('input, textarea, select');
  if (!input) return false;

  const type = getFieldType(container);

  if (type === 'radio') {
    fillRadio(container, answer);
  } else if (type === 'select') {
    fillSelect(container, answer);
  } else {
    if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) return false;
    fillText(input, answer);
  }

  return true;
}

function fillText(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')?.set;
  if (setter) setter.call(input, value);

  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  input.dispatchEvent(new Event('blur', { bubbles: true }));
}

function fillRadio(container: HTMLElement, value: string) {
  const normValue = normalizeLabel(value);
  const labels = container.querySelectorAll('label');

  for (const lbl of labels) {
    const txt = normalizeLabel(lbl.innerText);
    if (txt === normValue || txt.includes(normValue) || normValue.includes(txt)) {
      const radio = lbl.querySelector('input[type="radio"]') as HTMLInputElement;
      if (radio) {
        radio.checked = true;
        radio.click();
        radio.dispatchEvent(new Event('change', { bubbles: true }));
      }
      lbl.click();
      return;
    }
  }
}

function fillSelect(container: HTMLElement, value: string) {
  const select = container.querySelector('select') as HTMLSelectElement;
  if (!select) return;

  const normValue = normalizeLabel(value);
  const option = Array.from(select.options).find(o =>
    normalizeLabel(o.text).includes(normValue) || normValue.includes(normalizeLabel(o.text))
  );

  if (option) {
    select.value = option.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
}
