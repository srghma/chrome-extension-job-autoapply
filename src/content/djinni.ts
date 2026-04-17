import { storageGet, storageSet } from '../common/storage';
import { loadAnswers } from '../common/answers';
import { fillField } from '../common/filler';

(async function () {
  const answers = await loadAnswers();

  const STATE_KEY = 'djinni_state';

  interface DjinniState {
    queue: Array<{ id: string; url: string; title: string }>;
    salary: number;
    isRunning: boolean;
    status: string;
  }

  const getState = async (): Promise<DjinniState> => await storageGet(STATE_KEY, {
    queue: [],
    salary: 3000,
    isRunning: false,
    status: 'Idle'
  });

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
        if (el && (el as HTMLElement).offsetParent !== null) return el;
        await new Promise(r => setTimeout(r, 200));
      }
      return null;
    },

    runMacro: async (salary: number) => {
      console.log('[SmartApply] Djinni Macro initiated');

      const bodyText = document.body.innerText;
      if (bodyText.includes("already applied") || bodyText.includes("conversation with this recruiter")) {
        return DjinniAutomation.finishJob('Already applied');
      }

      const applyBtn = await DjinniAutomation.waitForElement('.js-inbox-toggle-reply-form') as HTMLElement;
      if (!applyBtn) return;

      applyBtn.click();

      const textarea = await DjinniAutomation.waitForElement('#message') as HTMLTextAreaElement;
      if (!textarea) return;

      // Handle template if empty
      if (!textarea.value.trim()) {
        const template = document.querySelector('.js-template-put') as HTMLElement;
        if (template) template.click();
      }

      // Handle salary
      const salaryBtn = document.querySelector('.js-salary-toggle-btn') as HTMLElement;
      if (salaryBtn) salaryBtn.click();

      const salaryInput = document.querySelector('.js-salary-input') as HTMLInputElement;
      if (salaryInput) {
        salaryInput.value = salary.toString();
        salaryInput.dispatchEvent(new Event('input', { bubbles: true }));
      }

      // Auto-fill other fields using common engine
      const formGroups = document.querySelectorAll('.form-group');
      for (const group of Array.from(formGroups)) {
        const labelText = (group as HTMLElement).innerText || "";
        await fillField(group as HTMLElement, labelText, answers);
      }

      await new Promise(r => setTimeout(r, 1000));

      const submitBtn = document.getElementById('job_apply') as HTMLButtonElement;
      if (submitBtn) submitBtn.click();
    },

    finishJob: async (reason: string) => {
      const state = await getState();
      state.queue.shift();
      state.status = reason;
      await updateState(state);

      if (state.queue.length > 0 && state.queue[0]) {
        window.location.href = state.queue[0].url;
      } else {
        await updateState({ isRunning: false, status: 'Completed' });
      }
    },

    injectCheckboxes: async () => {
      const items = document.querySelectorAll('.job-item:not(.helper-ready)');
      const state = await getState();

      items.forEach(item => {
        item.classList.add('helper-ready');
        const linkEl = item.querySelector('.job_item__header-link') as HTMLAnchorElement;
        if (!linkEl) return;

        const jobId = linkEl.href.match(/\/jobs\/(\d+)/)?.[1];
        if (!jobId) return;

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.style.marginRight = '10px';
        cb.checked = state.queue.some((q) => q.id === jobId);

        cb.onchange = async (e) => {
          const s = await getState();
          if ((e.target as HTMLInputElement).checked) {
            s.queue.push({ id: jobId, url: linkEl.href, title: item.querySelector('h2')?.innerText || 'Job' });
          } else {
            s.queue = s.queue.filter((q) => q.id !== jobId);
          }
          await updateState({ queue: s.queue });
        };

        const target = item.querySelector('.col-auto') || item;
        target.prepend(cb);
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
