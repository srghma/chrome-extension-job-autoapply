// ==UserScript==
// @name         WorkUa Quick Apply Pro
// @namespace    http://tampermonkey.net/
// @version      1.3.0
// @description  Automate job applications on Work.ua directly via Tampermonkey
// @author       You
// @match        https://www.work.ua/*
// @grant        none
// ==/UserScript==

(() => {
  "use strict";

  /* ========================================================================
     1. CONFIG & CONSTANTS
     ======================================================================== */
  const KEYS = { STATE: "workua_bot_state", POS: "workua_bot_pos" };
  const DEFAULT_STATE = {
    queue: [],
    coverLetter: "Really want to be part of Your team. Ok from Asia? https://srghma.github.io/resume/",
    resumeKeyword: "Full stack developer",
    isRunning: false,
    status: "Idle",
  };

  const CLASSES = {
    legacyWrapper: 'custom-job-checkbox-group btn btn-tertiary btn-icon btn-icon-left mr-lg',
    tailwindWrapper: 'tw-font-medium tw-py-[7px] tw-min-h-[40px] tw-rounded-lg tw-whitespace-nowrap md:tw-text-var-md md:tw-font-semibold tw-px-sm tw-text-gray-900 tw-inline-flex tw-items-center tw-justify-center tw-mr-lg',
  };

  /* ========================================================================
     2. UTILS
     ======================================================================== */
  const Utils = {
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),

    isVisible: (el) => {
      if (!el || !(el instanceof HTMLElement)) return false;
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
      return el.getBoundingClientRect().width > 0;
    },

    waitForElement: async (selector, timeout = 5000) => {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        const el = document.querySelector(selector);
        if (Utils.isVisible(el)) return el;
        await Utils.sleep(200);
      }
      return null;
    },

    findByText: (selector, text) =>
      Array.from(document.querySelectorAll(selector)).find(el => el.textContent.includes(text)),

    // React relies on internal state; we must bypass it to set input values natively
    setReactInput: (element, value) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
      setter.call(element, value);
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
    },

    // Blocks events from bubbling up to parent listeners (Fixes the redirect bug)
    stopEventBubbling: (el) => {
      ['click', 'mousedown', 'mouseup', 'pointerdown'].forEach(evt =>
        el.addEventListener(evt, e => e.stopPropagation())
      );
    }
  };

  /* ========================================================================
     3. STATE STORE
     ======================================================================== */
  const Store = {
    get: () => {
      try { return JSON.parse(localStorage.getItem(KEYS.STATE)) || DEFAULT_STATE; }
      catch { return DEFAULT_STATE; }
    },
    set: (state) => {
      localStorage.setItem(KEYS.STATE, JSON.stringify(state));
      UI.render(); // Always sync UI when state changes
    },
    update: (updates) => Store.set({ ...Store.get(), ...updates })
  };

  /* ========================================================================
     4. BOT LOGIC (MACRO)
     ======================================================================== */
  const Bot = {
    finishJob: (reason, isSuccess = true) => {
      console.log(`[WorkUa Bot] ${reason}`);
      const state = Store.get();
      Store.update({
        queue: state.queue.slice(1),
        status: isSuccess ? "Job applied! Next..." : `Skipped: ${reason}`
      });
      setTimeout(Bot.processQueue, 1500);
    },

    pause: (reason) => {
      console.warn(`[WorkUa Bot] Paused: ${reason}`);
      Store.update({ isRunning: false, status: reason });
    },

    processQueue: () => {
      const state = Store.get();
      if (!state.isRunning) return;
      if (state.queue.length === 0) return Store.update({ isRunning: false, status: "Queue finished." });

      const currentJob = state.queue[0];
      if (!currentJob.active) return Bot.finishJob("Job unchecked, skipping...", false);

      const currentIdOnPage = window.location.href.match(/\/jobs\/(\d+)/)?.[1];

      if (currentIdOnPage === currentJob.id) {
        setTimeout(Bot.runMacro, 1000); // Execute Macro
      } else {
        Store.update({ status: `Loading ${currentJob.title.substring(0, 15)}...` });
        const urlObj = new URL(currentJob.url, window.location.origin);
        urlObj.searchParams.set('modal', 'send-resume');
        window.location.href = urlObj.toString(); // Navigate
      }
    },

    runMacro: async () => {
      console.log("[WorkUa Bot] Starting macro...");
      Store.update({ status: "Running automation..." });
      const state = Store.get();

      await Utils.sleep(1500);

      // 1. Check if already applied
      if (Utils.isVisible(document.querySelector('.already-sent'))) {
        return Bot.finishJob("Already applied to this job", false);
      }

      // 2. Locate or trigger the modal form
      let formEl = await Utils.waitForElement('form[autocomplete="off"].tw-card', 5000);

      const noApplyBtn = Utils.findByText('button', 'Ні, не відгукатися');
      if (noApplyBtn && Utils.isVisible(noApplyBtn)) {
        noApplyBtn.click();
        await Utils.sleep(500);
        return Bot.finishJob("Skipped: Apply again modal detected", false);
      }

      if (!formEl) {
        const applyBtn = document.querySelector('button[data-open-react-send-resume-modal="true"]');
        if (applyBtn && Utils.isVisible(applyBtn)) {
          applyBtn.click();
          formEl = await Utils.waitForElement('form[autocomplete="off"].tw-card', 5000);
        }
        if (!formEl) return Bot.pause("Modal form did not load in time");
      }

      // 3. Select Resume
      const labels = Array.from(document.querySelectorAll('form.tw-card label'));
      const targetLabel = labels.find(l => l.innerText.toLowerCase().includes(state.resumeKeyword.toLowerCase()));

      if (targetLabel) {
        const radio = document.getElementById(targetLabel.getAttribute('for'));
        if (radio && !radio.disabled) radio.click();
      } else {
        const fallbackRadio = document.querySelector('input[name="resume"]:not([disabled])');
        if (fallbackRadio) fallbackRadio.click();
        else return Bot.pause("No valid resume found to select.");
      }

      await Utils.sleep(500);

      // 4. Fill Cover Letter
      const addDescCheckbox = document.querySelector('input[name="addDescription"]');
      if (addDescCheckbox && !addDescCheckbox.checked) {
        addDescCheckbox.click();
        await Utils.sleep(500);
      }

      const textarea = await Utils.waitForElement('textarea[name="description"]', 3000);
      if (textarea) Utils.setReactInput(textarea, state.coverLetter);
      else return Bot.pause("Description textarea not found");

      await Utils.sleep(1000);

      // 5. Submit
      const submitBtn = Utils.findByText('button[type="submit"]', 'Надіслати');
      if (submitBtn && Utils.isVisible(submitBtn)) {
        submitBtn.click();
      } else {
        return Bot.pause("Submit button not found");
      }

      await Utils.sleep(3000);
      Bot.finishJob("Successfully Applied", true);
    }
  };

  /* ========================================================================
     5. UI MODIFIERS (Widget & List Injector)
     ======================================================================== */
  const UI = {
    init: () => {
      UI.injectGlobalStyles();
      UI.createWidget();

      const observer = new MutationObserver(() => UI.injectCheckboxesToList());
      observer.observe(document.body, { childList: true, subtree: true });
      UI.injectCheckboxesToList();
    },

    injectGlobalStyles: () => {
      if (document.getElementById('wk-bot-styles')) return;
      document.head.insertAdjacentHTML('beforeend', `
        <style id="wk-bot-styles">
          #wk-bot-widget { position: fixed; width: 340px; background: white; border: 2px solid #0056b3; border-radius: 8px; box-shadow: 0 10px 25px rgba(0,0,0,0.2); z-index: 999999; font-family: ui-sans-serif, system-ui, sans-serif; color: #1f2937; }
          .wk-drag-handle { background: #e6f0fa; color: #0056b3; font-size: 10px; font-weight: bold; text-align: center; padding: 6px; cursor: move; user-select: none; border-radius: 6px 6px 0 0; border-bottom: 1px solid #b3d4ff; }
          .wk-content { padding: 12px; }
          .wk-input-group { margin-bottom: 8px; }
          .wk-input-group label { display: block; font-size: 11px; font-weight: bold; margin-bottom: 2px; }
          .wk-input-group input, .wk-input-group textarea { width: 100%; padding: 6px; border: 1px solid #d1d5db; border-radius: 4px; box-sizing: border-box; font-size:11px;}
          .wk-input-group textarea { resize: vertical; height: 50px; }
          .wk-queue-container { max-height: 150px; overflow-y: auto; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 4px; padding: 6px; margin-bottom: 12px; }
          .wk-queue-header { font-size: 10px; font-weight: bold; text-transform: uppercase; color: #6b7280; margin-bottom: 6px; }
          .wk-queue-item { display: flex; align-items: center; gap: 8px; padding: 6px; border: 1px solid #e5e7eb; border-radius: 4px; margin-bottom: 4px; background: white; }
          .wk-queue-item.wk-active { background: #eff6ff; border-color: #93c5fd; }
          .wk-queue-item a { font-size: 10px; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #0056b3; text-decoration: none; }
          .wk-queue-item button { background: none; border: none; color: #ef4444; cursor: pointer; padding: 2px; font-size: 12px; }
          .wk-actions { display: flex; gap: 8px; }
          .wk-btn { flex: 1; padding: 8px; border: none; border-radius: 4px; font-weight: bold; font-size: 12px; cursor: pointer; }
          .wk-btn:disabled { opacity: 0.5; cursor: not-allowed; }
          .wk-btn-green { background: #16a34a; color: white; }
          .wk-btn-yellow { background: #eab308; color: white; }
          .wk-btn-gray { background: #e5e7eb; color: #4b5563; flex: 0.3; }
          .wk-btn-blue { background: #0056b3; color: white; width: 100%; margin-top: 8px; }
          .wk-status { margin-top: 10px; font-size: 10px; text-align: center; font-weight: 500; color: #6b7280; }
        </style>
      `);
    },

    makeDraggable: (handle, widget) => {
      let isDragging = false, startX, startY, initX, initY;

      handle.addEventListener("mousedown", (e) => {
        isDragging = true; startX = e.clientX; startY = e.clientY;
        initX = widget.offsetLeft; initY = widget.offsetTop;
        document.body.style.userSelect = "none";
      });
      document.addEventListener("mousemove", (e) => {
        if (!isDragging) return;
        widget.style.left = `${initX + (e.clientX - startX)}px`;
        widget.style.top = `${initY + (e.clientY - startY)}px`;
      });
      document.addEventListener("mouseup", () => {
        if (!isDragging) return;
        isDragging = false;
        document.body.style.userSelect = "";
        localStorage.setItem(KEYS.POS, JSON.stringify({ left: widget.style.left, top: widget.style.top }));
      });
    },

    createWidget: () => {
      if (document.getElementById('wk-bot-widget')) return;

      const isJobPage = /^\/jobs\/\d+/.test(window.location.pathname);
      const pos = JSON.parse(localStorage.getItem(KEYS.POS) || '{"left":"20px","top":"100px"}');

      document.body.insertAdjacentHTML('beforeend', `
        <div id="wk-bot-widget" style="left:${pos.left}; top:${pos.top};">
          <div class="wk-drag-handle" id="wk-drag-handle">≡ DRAG TO REPOSITION ≡</div>
          <div class="wk-content">
            <div class="wk-input-group"><label>Resume Keyword</label><input type="text" id="wk-resume" /></div>
            <div class="wk-input-group"><label>Cover Letter Text</label><textarea id="wk-cover"></textarea></div>
            <div class="wk-queue-container">
              <div class="wk-queue-header">Queue (<span id="wk-q-count">0</span>)</div>
              <div id="wk-queue-list"></div>
            </div>
            <div class="wk-actions">
              <button id="wk-btn-run" class="wk-btn wk-btn-green">▶ RUN</button>
              <button id="wk-btn-pause" class="wk-btn wk-btn-yellow" style="display:none">⏸ PAUSE</button>
              <button id="wk-btn-clear" class="wk-btn wk-btn-gray">⏹</button>
            </div>
            ${isJobPage ? `<button id="wk-btn-apply-current" class="wk-btn wk-btn-blue">⚡ Apply for Current Job</button>` : ""}
            <div class="wk-status">Status: <span id="wk-status-text">Idle</span></div>
          </div>
        </div>
      `);

      UI.makeDraggable(document.getElementById("wk-drag-handle"), document.getElementById("wk-bot-widget"));
      UI.attachWidgetListeners();
      UI.render();
    },

    attachWidgetListeners: () => {
      const el = id => document.getElementById(id);

      el("wk-resume").addEventListener("input", e => Store.update({ resumeKeyword: e.target.value }));
      el("wk-cover").addEventListener("input", e => Store.update({ coverLetter: e.target.value }));
      el("wk-btn-clear").addEventListener("click", () => Store.update({ isRunning: false, queue: [], status: "Queue cleared" }));
      el("wk-btn-pause").addEventListener("click", () => Store.update({ isRunning: false, status: "Paused manually" }));
      el("wk-btn-run").addEventListener("click", () => {
        Store.update({ isRunning: true });
        Bot.processQueue();
      });

      // Handle individual queue items
      document.getElementById("wk-queue-list").addEventListener("change", (e) => {
        if (e.target.classList.contains("wk-q-cb")) {
          const queue = Store.get().queue.map(q => q.id === e.target.dataset.id ? { ...q, active: e.target.checked } : q);
          Store.update({ queue });
        }
      });
      document.getElementById("wk-queue-list").addEventListener("click", (e) => {
        if (e.target.classList.contains("wk-q-del")) {
          const queue = Store.get().queue.filter(q => q.id !== e.target.dataset.id);
          Store.update({ queue });
        }
      });

      const applyCurrentBtn = el("wk-btn-apply-current");
      if (applyCurrentBtn) {
        applyCurrentBtn.addEventListener("click", () => {
          const jobId = window.location.href.match(/\/jobs\/(\d+)/)?.[1];
          if (!jobId) return;
          const url = window.location.href.split('?')[0];
          const title = document.querySelector("h1")?.innerText || "Current Job";
          const queue = [{ id: jobId, url, title, active: true }, ...Store.get().queue.filter(q => q.id !== jobId)];
          Store.update({ queue, isRunning: true });
          Bot.processQueue();
        });
      }
    },

    render: () => {
      const state = Store.get();
      const el = id => document.getElementById(id);

      // Update Inputs safely
      if (document.activeElement !== el("wk-resume")) {
        el("wk-resume").value = state.resumeKeyword;
        el("wk-resume").disabled = state.isRunning;
      }
      if (document.activeElement !== el("wk-cover")) {
        el("wk-cover").value = state.coverLetter;
        el("wk-cover").disabled = state.isRunning;
      }

      el("wk-q-count").innerText = state.queue.length;
      el("wk-status-text").innerText = state.status;

      // Update Queue HTML
      el("wk-queue-list").innerHTML = state.queue.length === 0
        ? `<div style="font-size:10px; color:#9ca3af;">Select jobs from the search list...</div>`
        : state.queue.map((item, i) => `
            <div class="wk-queue-item ${i === 0 ? "wk-active" : ""}">
              <input type="checkbox" class="wk-q-cb" data-id="${item.id}" ${item.active ? "checked" : ""}>
              <a href="${item.url}" target="_blank" title="${item.title}">${item.title}</a>
              <button class="wk-q-del" data-id="${item.id}">✖</button>
            </div>
          `).join("");

      // Update Action Buttons
      el("wk-btn-run").style.display = state.isRunning ? "none" : "flex";
      el("wk-btn-run").disabled = state.queue.length === 0;
      el("wk-btn-pause").style.display = state.isRunning ? "flex" : "none";

      // Sync injected page checkboxes
      document.querySelectorAll(".helper-cb").forEach(cb => {
        cb.checked = state.queue.some(q => q.id === cb.dataset.jobid);
      });
    },

    parseCardForInjection: (card) => {
      if (card.classList.contains('helper-ready') || card.innerHTML.includes('Вже відгукнулися')) return null;

      const isNew = card.classList.contains('tw-card');
      const titleEl = card.querySelector('h2 a');
      if (!titleEl) return null;

      const url = titleEl.href.split('?')[0];
      const title = titleEl.innerText.trim();
      const jobId = isNew ? card.id.replace('job-', '') : (card.getAttribute('data-id') || url.match(/\/jobs\/(\d+)/)?.[1]);

      const refElement = isNew
        ? Array.from(card.querySelectorAll('button')).find(b => b.innerHTML.includes('icon-visibility-off') || b.innerText.includes('Не показувати'))
        : card.querySelector('button.js-hide-job');

      if (!refElement || !refElement.parentElement) return null;

      return { card, isNew, url, title, jobId, actionContainer: refElement.parentElement, refElement };
    },

    injectCheckboxesToList: () => {
      const rawCards = Array.from(document.querySelectorAll('.card.job-link, .tw-card[id^="job-"]'));
      const validCards = rawCards.map(UI.parseCardForInjection).filter(Boolean);

      validCards.forEach(({ card, isNew, url, title, jobId, actionContainer, refElement }) => {
        card.classList.add('helper-ready');

        const wrapper = document.createElement('label');
        wrapper.className = isNew ? CLASSES.tailwindWrapper : CLASSES.legacyWrapper;

        Object.assign(wrapper.style, isNew
          ? { cursor: 'pointer', marginBottom: '0' }
          : { display: 'inline-flex', alignItems: 'center', cursor: 'pointer', padding: '7px 10px', borderRadius: '10px', fontWeight: 'normal', marginBottom: '0', fontSize: '18px' }
        );

        // PREVENT REDIRECT BUG: Blocks all parent click listeners from hijacking the event
        Utils.stopEventBubbling(wrapper);

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'helper-cb';
        cb.dataset.jobid = jobId;
        cb.checked = Store.get().queue.some(q => q.id === jobId);
        cb.style.cssText = `appearance: checkbox !important; width: 20px !important; height: 20px !important; margin: 0 12px 0 0 !important; cursor: pointer !important; position: relative !important; z-index: 1000 !important; accent-color: #007bff !important;`;

        const text = document.createElement('span');
        text.innerText = 'Fast submit';
        text.className = isNew ? 'tw-hidden md:tw-inline-block' : 'hidden-xs';

        wrapper.append(cb, text);

        // Sync with local storage safely
        cb.addEventListener('change', (e) => {
          const state = Store.get();
          const exists = state.queue.some(q => q.id === jobId);
          if (e.target.checked && !exists) {
            Store.update({ queue: [...state.queue, { id: jobId, url, title, active: true }] });
          } else if (!e.target.checked && exists) {
            Store.update({ queue: state.queue.filter(q => q.id !== jobId) });
          }
        });

        actionContainer.insertBefore(wrapper, refElement);
      });
    }
  };

  /* ========================================================================
     6. BOOTSTRAP
     ======================================================================== */
  const init = () => {
    console.log("[WorkUa Bot] Initializing...");
    UI.init();

    // Auto-resume queue if it was running
    const state = Store.get();
    if (state.isRunning && state.queue.length > 0) {
      setTimeout(Bot.processQueue, 1500);
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
