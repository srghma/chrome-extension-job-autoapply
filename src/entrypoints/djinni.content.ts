import { storageGetSafeParse, storageSet } from '@/common/storage';
import { loadAnswers } from '@/common/answers';
import { fillField } from '@/common/filler';
import { type DjinniState, DjinniStateSchema, type FormAnswers } from '@/common/types';
import { assertNever } from '@gemini-ocr-automate-images-upload-chrome-extension/utils/asserts';
import {
  toConstructor_orThrow,
  toConstructor_orThrow_curried,
  waitForElement,
  querySelectorOrThrow,
  querySelectorAllOrThrow,
  unlessUndefined_use,
} from '@gemini-ocr-automate-images-upload-chrome-extension/utils/dom';
import {
  type NonEmptyStringTrimmed,
  nonEmptyString_afterTrim
} from '@gemini-ocr-automate-images-upload-chrome-extension/utils/non-empty-string-trimmed';
import { delay } from '@gemini-ocr-automate-images-upload-chrome-extension/utils/delay';
import { number_toValidNonNegativeInt_unsafe } from '@gemini-ocr-automate-images-upload-chrome-extension/utils/toNumber/validNonNegativeInt';

async function DjinniAutomation_runMacro(salary: number, answers: FormAnswers) {
  console.log('[SmartApply] Djinni Macro initiated');

  const bodyText = document.body.innerText;
  if (bodyText.includes("already applied") || bodyText.includes("conversation with this recruiter")) {
    return DjinniAutomation_finishJob(nonEmptyString_afterTrim('Already applied'));
  }

  unlessUndefined_use(await waitForElement('.js-inbox-toggle-reply-form'), toConstructor_orThrow_curried(HTMLElement))?.click()

  const textarea = unlessUndefined_use(await waitForElement('#message'), toConstructor_orThrow_curried(HTMLTextAreaElement));

  // Handle template if empty
  if (textarea && !textarea.value.trim()) {
    unlessUndefined_use(
      document.querySelector('.js-template-put'),
      toConstructor_orThrow_curried(HTMLElement)
    )?.click();
  }

  // Handle salary
  unlessUndefined_use(
    document.querySelector('.js-salary-toggle-btn'),
    toConstructor_orThrow_curried(HTMLElement)
  )?.click();

  unlessUndefined_use(
    document.querySelector('.js-salary-input'),
    (el: Element) => {
      const input = toConstructor_orThrow(HTMLInputElement, el);
      input.value = salary.toString();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return input;
    }
  );

  // Auto-fill other fields using common engine
  const formGroups = querySelectorAllOrThrow('.form-group', HTMLElement);
  for (const group of formGroups) {
    const labelText = group.innerText || "";
    await fillField(group, labelText, answers);
  }

  await delay(1000);

  const submitBtn = querySelectorOrThrow('#job_apply', HTMLButtonElement);
  submitBtn.click();
}

async function DjinniAutomation_finishJob(reason: NonEmptyStringTrimmed) {
  const state = await getState();
  state.queue.shift();
  state.status = reason;
  await updateState(state);

  if (state.queue.length > 0 && state.queue[0]) {
    window.location.href = state.queue[0].url;
  } else {
    await updateState({ isRunning: false, status: nonEmptyString_afterTrim('Completed') });
  }
}

async function DjinniAutomation_injectCheckboxes() {
  const items = querySelectorAllOrThrow('.job-item:not(.helper-ready)', HTMLElement);
  const state = await getState();

  items.forEach((item: HTMLElement) => {
    item.classList.add('helper-ready');
    const linkEl = item.querySelector('.job_item__header-link');
    if (!linkEl) return;
    const anchor = toConstructor_orThrow(HTMLAnchorElement, linkEl);

    const jobId = anchor.href.match(/\/jobs\/(\d+)/)?.[1];
    if (!jobId) return;

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.style.marginRight = '10px';
    cb.checked = state.queue.some((q) => q.id === jobId);

    cb.onchange = async (e) => {
      const s = await getState();
      const targetEl = e.target;
      const input = toConstructor_orThrow(HTMLInputElement, targetEl);
      if (input.checked) {
        s.queue.push({
          id: nonEmptyString_afterTrim(jobId),
          url: nonEmptyString_afterTrim(anchor.href),
          title: nonEmptyString_afterTrim(item.querySelector('h2')?.innerText || 'Job'),
          active: false
        });
      } else {
        s.queue = s.queue.filter((q) => q.id !== jobId);
      }
      await updateState({ queue: s.queue });
    };

    const target = item.querySelector('.col-auto') || item;
    toConstructor_orThrow(HTMLElement, target).prepend(cb);
  });
}

const STATE_KEY = 'djinni_state';

const getState = async (): Promise<DjinniState> => {
  const result = await storageGetSafeParse(STATE_KEY, DjinniStateSchema);
  switch (result.t) {
    case 'success':
      return result.v;
    case 'empty':
    case 'parse_error':
      return {
        queue: [],
        salary: number_toValidNonNegativeInt_unsafe(2000),
        isRunning: false,
        status: nonEmptyString_afterTrim('Idle')
      };
    default:
      return assertNever(result);
  }
};

const updateState = async (updates: Partial<DjinniState>) => {
  const current = await getState();
  const next = { ...current, ...updates };
  await storageSet(STATE_KEY, next);
  return next;
};

const answers = await loadAnswers();

// Main loop
await DjinniAutomation_injectCheckboxes();

const state = await getState();
if (state.isRunning && state.queue.length > 0 && state.queue[0]) {
  if (window.location.href.includes(state.queue[0].id)) {
    DjinniAutomation_runMacro(state.salary, answers);
  } else {
    window.location.href = state.queue[0].url;
  }
}

console.log('[SmartApply] Djinni automation active');
