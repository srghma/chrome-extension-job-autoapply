import { storageGetSafeParse, storageSet } from '../common/storage';
import { loadAnswers } from '../common/answers';
import { fillField } from '../common/filler';
import { type DjinniState, DjinniStateSchema } from '../common/types';
import { assertNever } from '../utils/asserts';
import { 
  toConstructor_orThrow
} from '../utils/dom';
import { 
  type NonEmptyStringTrimmed,
  nonEmptyString_afterTrim 
} from '../utils/non-empty-string-trimmed';

(async function () {
  const answers = await loadAnswers();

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
          salary: 3000,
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

  const DjinniAutomation = {
    waitForElement: async (selector: string, timeout = 5000) => {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        const el = document.querySelector(selector);
        if (el && toConstructor_orThrow(HTMLElement, el).offsetParent !== null) return el;
        await new Promise(r => setTimeout(r, 200));
      }
      return null;
    },

    runMacro: async (salary: number) => {
      console.log('[SmartApply] Djinni Macro initiated');

      const bodyText = document.body.innerText;
      if (bodyText.includes("already applied") || bodyText.includes("conversation with this recruiter")) {
        return DjinniAutomation.finishJob(nonEmptyString_afterTrim('Already applied'));
      }

      const applyBtn = await DjinniAutomation.waitForElement('.js-inbox-toggle-reply-form');
      if (!applyBtn) return;
      toConstructor_orThrow(HTMLElement, applyBtn).click();

      const textarea = await DjinniAutomation.waitForElement('#message');
      if (!textarea) return;
      const textAreaEl = toConstructor_orThrow(HTMLTextAreaElement, textarea);

      // Handle template if empty
      if (!textAreaEl.value.trim()) {
        const template = document.querySelector('.js-template-put');
        if (template) toConstructor_orThrow(HTMLElement, template).click();
      }

      // Handle salary
      const salaryBtn = document.querySelector('.js-salary-toggle-btn');
      if (salaryBtn) toConstructor_orThrow(HTMLElement, salaryBtn).click();

      const salaryInput = document.querySelector('.js-salary-input');
      if (salaryInput) {
        const inputEl = toConstructor_orThrow(HTMLInputElement, salaryInput);
        inputEl.value = salary.toString();
        inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      }

      // Auto-fill other fields using common engine
      const formGroups = document.querySelectorAll('.form-group');
      for (const group of Array.from(formGroups)) {
        const groupEl = toConstructor_orThrow(HTMLElement, group);
        const labelText = groupEl.innerText || "";
        await fillField(groupEl, labelText, answers);
      }

      await new Promise(r => setTimeout(r, 1000));

      const submitBtn = document.getElementById('job_apply');
      if (submitBtn) toConstructor_orThrow(HTMLElement, submitBtn).click();
    },

    finishJob: async (reason: NonEmptyStringTrimmed) => {
      const state = await getState();
      state.queue.shift();
      state.status = reason;
      await updateState(state);

      if (state.queue.length > 0 && state.queue[0]) {
        window.location.href = state.queue[0].url;
      } else {
        await updateState({ isRunning: false, status: nonEmptyString_afterTrim('Completed') });
      }
    },

    injectCheckboxes: async () => {
      const items = document.querySelectorAll('.job-item:not(.helper-ready)');
      const state = await getState();

      items.forEach(item => {
        const itemEl = toConstructor_orThrow(HTMLElement, item);
        itemEl.classList.add('helper-ready');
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
          if (toConstructor_orThrow(HTMLInputElement, e.target).checked) {
            s.queue.push({ 
              id: nonEmptyString_afterTrim(jobId), 
              url: nonEmptyString_afterTrim(anchor.href), 
              title: nonEmptyString_afterTrim(item.querySelector('h2')?.innerText || 'Job') 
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
  };

  // Main loop
  setInterval(() => {
    DjinniAutomation.injectCheckboxes();
  }, 2000);

  const state = await getState();
  if (state.isRunning && state.queue.length > 0 && state.queue[0]) {
    if (window.location.href.includes(state.queue[0].id)) {
      DjinniAutomation.runMacro(state.salary);
    } else {
      window.location.href = state.queue[0].url;
    }
  }

  console.log('[SmartApply] Djinni automation active');
})();
