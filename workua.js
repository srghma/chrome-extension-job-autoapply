// ==UserScript==
// @name         WorkUa Quick Apply Pro
// @namespace    http://tampermonkey.net/
// @version      1.1.0
// @description  Automate job applications on Work.ua directly via Tampermonkey
// @author       You
// @match        https://www.work.ua/*
// @grant        none
// ==/UserScript==

(function () {
  "use strict";

  /* ========================================================================
     1. STATE MANAGEMENT (localStorage)
     ======================================================================== */
  const STATE_KEY = "workua_bot_state";
  const POS_KEY = "workua_bot_pos";

  const defaultState = {
    queue: [],
    coverLetter: "Really want to be part of Your team. Ok from Asia? https://srghma.github.io/resume/",
    resumeKeyword: "Full stack developer",
    isRunning: false,
    status: "Idle",
  };

  const Storage = {
    get: () => {
      try {
        const data = localStorage.getItem(STATE_KEY);
        return data ? JSON.parse(data) : defaultState;
      } catch {
        return defaultState;
      }
    },
    set: (state) => {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
      renderUI(); // Automatically sync UI on state change
    },
    update: (updates) => {
      const current = Storage.get();
      const next = { ...current, ...updates };
      Storage.set(next);
      return next;
    },
  };

  /* ========================================================================
     2. DOM UTILITIES & REACT HACKS
     ======================================================================== */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const isVisible = (el) => {
    if (!el || !(el instanceof HTMLElement)) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    return true;
  };

  const waitForVisibleElement = async (selector, timeout = 5000) => {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const el = document.querySelector(selector);
      if (isVisible(el)) return el;
      await sleep(200);
    }
    return null;
  };

  // Necessary to bypass React's synthetic event tracking for inputs
  const setReactInputValue = (element, value) => {
    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
    nativeInputValueSetter.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  };

  /* ========================================================================
     3. AUTOMATION LOGIC (MACRO)
     ======================================================================== */
  const finishJob = (reason, isSuccess = true) => {
    console.log(`[WorkUa Bot] ${reason}`);
    const state = Storage.get();
    state.queue.shift(); // Remove current job
    state.status = isSuccess ? "Job applied! Next..." : `Skipped: ${reason}`;
    Storage.set(state);

    setTimeout(processQueue, 1500);
  };

  const pauseJob = (reason) => {
    console.warn(`[WorkUa Bot] Paused: ${reason}`);
    Storage.update({ isRunning: false, status: reason });
  };

  const runApplyMacro = async () => {
    console.log("[WorkUa Bot] Starting macro...");
    Storage.update({ status: "Running automation..." });
    const state = Storage.get();

    await sleep(1500); // Let the page/modal settle

    // 1. HARD BLOCK: Check for specific "already applied" text on the page natively
    const alreadySentText = document.querySelector('.already-sent');
    if (alreadySentText && isVisible(alreadySentText)) {
      finishJob("Already applied to this job (found .already-sent)", false);
      return;
    }

    // 2. Wait for modal or handle edge cases
    let formElement = await waitForVisibleElement('form[autocomplete="off"].tw-card', 5000);

    // Handle specific "Apply Again?" modal warning
    const noApplyBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Ні, не відгукатися'));
    if (noApplyBtn && isVisible(noApplyBtn)) {
      console.log("[WorkUa Bot] Found 'Apply Again' modal warning, skipping...");
      noApplyBtn.click();
      await sleep(500);
      finishJob("Skipped: Apply again modal detected", false);
      return;
    }

    if (!formElement) {
      // If form is not visible, try clicking the native Apply button manually
      const mainApplyBtn = document.querySelector('button[data-open-react-send-resume-modal="true"]');
      if (mainApplyBtn && isVisible(mainApplyBtn)) {
        console.log("[WorkUa Bot] Modal not open natively, clicking apply button...");
        mainApplyBtn.click();
        formElement = await waitForVisibleElement('form[autocomplete="off"].tw-card', 5000);
      }

      if (!formElement) {
        pauseJob("Modal form did not load in time");
        return;
      }
    }

    // 3. Select the correct resume based on keyword
    const labels = document.querySelectorAll('form.tw-card label');
    let resumeSelected = false;

    for (let label of labels) {
      if (label.innerText.toLowerCase().includes(state.resumeKeyword.toLowerCase())) {
        const radioId = label.getAttribute('for');
        if (radioId) {
          const radio = document.getElementById(radioId);
          if (radio && !radio.disabled) {
            radio.click();
            resumeSelected = true;
            console.log(`[WorkUa Bot] Selected resume matching: ${state.resumeKeyword}`);
            break;
          }
        }
      }
    }

    if (!resumeSelected) {
      // Fallback: Just click the first active resume
      const firstActiveRadio = document.querySelector('input[name="resume"]:not([disabled])');
      if (firstActiveRadio) {
        firstActiveRadio.click();
        console.log("[WorkUa Bot] Fallback: Selected first available resume.");
      } else {
        pauseJob("No valid resume found to select.");
        return;
      }
    }

    await sleep(500);

    // 4. Click "Додати супровідний текст" (Add Cover Letter)
    const addDescCheckbox = document.querySelector('input[name="addDescription"]');
    if (addDescCheckbox && !addDescCheckbox.checked) {
      addDescCheckbox.click();
      await sleep(500);
    }

    // 5. Fill Cover Letter
    const textarea = await waitForVisibleElement('textarea[name="description"]', 3000);
    if (textarea) {
      setReactInputValue(textarea, state.coverLetter);
    } else {
      pauseJob("Description textarea not found after checking the box");
      return;
    }

    await sleep(1000);

    // 6. Submit Application
    const submitBtn = Array.from(document.querySelectorAll('button[type="submit"]')).find(b => b.innerText.includes('Надіслати'));
    if (submitBtn && isVisible(submitBtn)) {
      submitBtn.click();
      console.log("[WorkUa Bot] Submitted application!");
    } else {
      pauseJob("Submit button not found");
      return;
    }

    // 7. Observe Success (Wait blindly for a bit to let request finish)
    await sleep(3000);
    finishJob("Successfully Applied", true);
  };

  /* ========================================================================
     4. QUEUE CONTROLLER
     ======================================================================== */
  const processQueue = () => {
    const state = Storage.get();

    if (!state.isRunning) return;

    if (state.queue.length === 0) {
      Storage.update({ isRunning: false, status: "Queue finished." });
      return;
    }

    const currentJob = state.queue[0];

    if (!currentJob.active) {
      finishJob("Job unchecked, skipping...", false);
      return;
    }

    const match = window.location.href.match(/\/jobs\/(\d+)/);
    const currentIdOnPage = match ? match[1] : null;

    if (currentIdOnPage === currentJob.id) {
      // We are on the target page. Wait 1 sec then run macro.
      setTimeout(runApplyMacro, 1000);
    } else {
      Storage.update({ status: `Loading ${currentJob.title.substring(0, 15)}...` });

      // Ensure we append the modal query parameter so it auto-opens
      const urlObj = new URL(currentJob.url, window.location.origin);
      urlObj.searchParams.set('modal', 'send-resume');
      window.location.href = urlObj.toString();
    }
  };

  /* ========================================================================
     5. UI WIDGET RENDER LOOP
     ======================================================================== */
  const injectStyles = () => {
    if (document.getElementById('wk-bot-styles')) return;
    const style = document.createElement("style");
    style.id = "wk-bot-styles";
    style.textContent = `
      #wk-bot-widget {
        position: fixed; width: 340px; background: white; border: 2px solid #0056b3;
        border-radius: 8px; box-shadow: 0 10px 25px rgba(0,0,0,0.2); z-index: 999999;
        font-family: ui-sans-serif, system-ui, sans-serif; color: #1f2937;
      }
      .wk-drag-handle {
        background: #e6f0fa; color: #0056b3; font-size: 10px; font-weight: bold;
        text-align: center; padding: 6px; cursor: move; user-select: none;
        border-top-left-radius: 6px; border-top-right-radius: 6px; border-bottom: 1px solid #b3d4ff;
      }
      .wk-content { padding: 12px; }
      .wk-input-group { margin-bottom: 8px; }
      .wk-input-group label { display: block; font-size: 11px; font-weight: bold; margin-bottom: 2px; }
      .wk-input-group input, .wk-input-group textarea { width: 100%; padding: 6px; border: 1px solid #d1d5db; border-radius: 4px; box-sizing: border-box; font-size:11px;}
      .wk-input-group textarea { resize: vertical; height: 50px; }

      .wk-queue-container { max-height: 150px; overflow-y: auto; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 4px; padding: 6px; margin-bottom: 12px; }
      .wk-queue-header { font-size: 10px; font-weight: bold; text-transform: uppercase; color: #6b7280; margin-bottom: 6px; }
      .wk-queue-item { display: flex; align-items: center; gap: 8px; padding: 6px; border: 1px solid #e5e7eb; border-radius: 4px; margin-bottom: 4px; background: white; }
      .wk-queue-item.wk-active-item { background: #eff6ff; border-color: #93c5fd; }
      .wk-queue-item a { font-size: 10px; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #0056b3; text-decoration: none; }
      .wk-queue-item button { background: none; border: none; color: #ef4444; cursor: pointer; padding: 2px; font-size: 12px; }

      .wk-actions { display: flex; gap: 8px; }
      .wk-btn { flex: 1; padding: 8px; border: none; border-radius: 4px; font-weight: bold; font-size: 12px; cursor: pointer; display: flex; align-items: center; justify-content: center;}
      .wk-btn:disabled { opacity: 0.5; cursor: not-allowed; }
      .wk-btn-green { background: #16a34a; color: white; }
      .wk-btn-yellow { background: #eab308; color: white; }
      .wk-btn-gray { background: #e5e7eb; color: #4b5563; flex: 0.3; }
      .wk-btn-blue { background: #0056b3; color: white; width: 100%; margin-top: 8px; }
      .wk-btn-blue:hover { background: #004494; }

      .wk-status { margin-top: 10px; font-size: 10px; text-align: center; font-weight: 500; color: #6b7280; }
    `;
    document.head.appendChild(style);
  };

  const createWidget = () => {
    if (document.getElementById('wk-bot-widget')) return;

    const isJobPage = /^\/jobs\/\d+/.test(window.location.pathname);

    const widget = document.createElement("div");
    widget.id = "wk-bot-widget";
    widget.innerHTML = `
      <div class="wk-drag-handle" id="wk-drag-handle">≡ DRAG TO REPOSITION ≡</div>
      <div class="wk-content">
        <div class="wk-input-group">
          <label>Target Resume Name (Keyword)</label>
          <input type="text" id="wk-resume" placeholder="e.g. Full stack developer" />
        </div>
        <div class="wk-input-group">
          <label>Cover Letter Text</label>
          <textarea id="wk-cover"></textarea>
        </div>

        <div class="wk-queue-container">
          <div class="wk-queue-header">Queue (<span id="wk-q-count">0</span>)</div>
          <div id="wk-queue-list"></div>
        </div>

        <div class="wk-actions">
          <button id="wk-btn-run" class="wk-btn wk-btn-green">▶ RUN</button>
          <button id="wk-btn-pause" class="wk-btn wk-btn-yellow" style="display:none">⏸ PAUSE</button>
          <button id="wk-btn-clear" class="wk-btn wk-btn-gray" title="Clear">⏹</button>
        </div>

        ${isJobPage ? `<button id="wk-btn-apply-current" class="wk-btn wk-btn-blue">⚡ Apply for Current Job</button>` : ""}

        <div class="wk-status">Status: <span id="wk-status-text">Idle</span></div>
      </div>
    `;
    document.body.appendChild(widget);

    // Make Draggable
    const handle = document.getElementById("wk-drag-handle");
    let isDragging = false, startX, startY, initialX, initialY;

    try {
      const savedPos = JSON.parse(localStorage.getItem(POS_KEY));
      if (savedPos) {
        widget.style.left = savedPos.left;
        widget.style.top = savedPos.top;
      } else {
        widget.style.left = "20px";
        widget.style.top = "100px";
      }
    } catch {
      widget.style.left = "20px";
      widget.style.top = "100px";
    }

    handle.addEventListener("mousedown", (e) => {
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;
      initialX = widget.offsetLeft;
      initialY = widget.offsetTop;
      document.body.style.userSelect = "none";
    });

    document.addEventListener("mousemove", (e) => {
      if (!isDragging) return;
      widget.style.left = `${initialX + (e.clientX - startX)}px`;
      widget.style.top = `${initialY + (e.clientY - startY)}px`;
    });

    document.addEventListener("mouseup", () => {
      if (isDragging) {
        isDragging = false;
        document.body.style.userSelect = "";
        localStorage.setItem(POS_KEY, JSON.stringify({ left: widget.style.left, top: widget.style.top }));
      }
    });

    // Listeners
    document.getElementById("wk-resume").addEventListener("input", (e) => Storage.update({ resumeKeyword: e.target.value }));
    document.getElementById("wk-cover").addEventListener("input", (e) => Storage.update({ coverLetter: e.target.value }));

    document.getElementById("wk-btn-run").addEventListener("click", () => {
      Storage.update({ isRunning: true });
      processQueue();
    });

    document.getElementById("wk-btn-pause").addEventListener("click", () => Storage.update({ isRunning: false, status: "Paused manually" }));
    document.getElementById("wk-btn-clear").addEventListener("click", () => Storage.update({ isRunning: false, queue: [], status: "Queue cleared" }));

    if (isJobPage) {
      const applyCurrentBtn = document.getElementById("wk-btn-apply-current");
      if (applyCurrentBtn) {
        applyCurrentBtn.addEventListener("click", () => {
          const url = window.location.href.split('?')[0]; // Clean URL without existing modals
          const title = document.querySelector("h1")?.innerText || "Current Job";
          const match = url.match(/\/jobs\/(\d+)/);
          const jobId = match ? match[1] : null;

          if (jobId) {
            const state = Storage.get();
            const filteredQ = state.queue.filter((q) => q.id !== jobId);
            // Place it at the front of the queue
            filteredQ.unshift({ id: jobId, url, title, active: true });

            Storage.update({ queue: filteredQ, isRunning: true });

            // Execute immediately since we are already on the correct page
            processQueue();
          }
        });
      }
    }

    renderUI();
  };

  const renderUI = () => {
    const state = Storage.get();

    const resumeInput = document.getElementById("wk-resume");
    if (resumeInput && document.activeElement !== resumeInput) {
      resumeInput.value = state.resumeKeyword;
      resumeInput.disabled = state.isRunning;
    }

    const coverInput = document.getElementById("wk-cover");
    if (coverInput && document.activeElement !== coverInput) {
      coverInput.value = state.coverLetter;
      coverInput.disabled = state.isRunning;
    }

    const qCount = document.getElementById("wk-q-count");
    if (qCount) qCount.innerText = state.queue.length;

    const listContainer = document.getElementById("wk-queue-list");
    if (listContainer) {
      if (state.queue.length === 0) {
        listContainer.innerHTML = `<div style="font-size:10px; color:#9ca3af;">Select jobs from the search list...</div>`;
      } else {
        listContainer.innerHTML = state.queue.map((item, idx) => `
          <div class="wk-queue-item ${idx === 0 ? "wk-active-item" : ""}">
            <input type="checkbox" class="wk-q-cb" data-id="${item.id}" ${item.active ? "checked" : ""}>
            <a href="${item.url}" target="_blank" title="${item.title}">${item.title}</a>
            <button class="wk-q-del" data-id="${item.id}">✖</button>
          </div>
        `).join("");

        document.querySelectorAll(".wk-q-cb").forEach((cb) => {
          cb.addEventListener("change", (e) => {
            const id = e.target.getAttribute("data-id");
            const st = Storage.get();
            const newQ = st.queue.map((q) => (q.id === id ? { ...q, active: e.target.checked } : q));
            Storage.update({ queue: newQ });
          });
        });

        document.querySelectorAll(".wk-q-del").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            const id = e.target.getAttribute("data-id");
            const st = Storage.get();
            Storage.update({ queue: st.queue.filter((q) => q.id !== id) });
          });
        });
      }
    }

    const btnRun = document.getElementById("wk-btn-run");
    const btnPause = document.getElementById("wk-btn-pause");
    if (btnRun && btnPause) {
      if (state.isRunning) {
        btnRun.style.display = "none";
        btnPause.style.display = "flex";
      } else {
        btnRun.style.display = "flex";
        btnRun.disabled = state.queue.length === 0;
        btnPause.style.display = "none";
      }
    }

    const statusText = document.getElementById("wk-status-text");
    if (statusText) statusText.innerText = state.status;

    // Sync Work.ua checkboxes on the page
    document.querySelectorAll(".helper-cb").forEach((cb) => {
      const jobId = cb.getAttribute("data-jobid");
      cb.checked = state.queue.some((q) => q.id === jobId);
    });
  };

  /* ========================================================================
     6. LIST PAGE CHECKBOX INJECTION
     ======================================================================== */
  const injectCheckboxes = () => {
    // Target Work.ua Job Cards
    const cards = document.querySelectorAll('.card.job-link:not(.helper-ready)');
    if (cards.length === 0) return;

    const state = Storage.get();

    cards.forEach(card => {
      card.classList.add('helper-ready');

      // Check if "Already Applied" marker is inside the HTML card
      if (card.innerHTML.includes('Вже відгукнулися')) {
        return; // Skip adding a fast submit button for already applied jobs
      }

      const hideBtn = card.querySelector('button.js-hide-job');
      if (!hideBtn) return;

      const titleEl = card.querySelector('h2 a');
      if (!titleEl) return;

      const url = titleEl.href.split('?')[0]; // Clean URL
      const title = titleEl.innerText.trim();
      const jobId = card.getAttribute('data-id') || url.match(/\/jobs\/(\d+)/)?.[1];

      // Container
      const groupContainer = document.createElement('label');
      groupContainer.className = 'custom-job-checkbox-group btn btn-tertiary btn-icon btn-icon-left mr-lg';
      Object.assign(groupContainer.style, {
        display: 'inline-flex', alignItems: 'center', cursor: 'pointer',
        padding: '7px 10px', borderRadius: '10px', fontWeight: 'normal',
        marginBottom: '0', fontSize: '18px'
      });

      // Checkbox
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'helper-cb';
      cb.setAttribute('data-jobid', jobId);
      cb.checked = state.queue.some((q) => q.id === jobId);
      cb.style.cssText = `
            appearance: checkbox !important;
            -webkit-appearance: checkbox !important;
            width: 20px !important; height: 20px !important;
            margin: 0 12px 0 0 !important; cursor: pointer !important;
            display: inline-block !important; visibility: visible !important;
            opacity: 1 !important; position: relative !important;
            z-index: 1000 !important; accent-color: #007bff !important;
        `;

      // Label
      const labelText = document.createElement('span');
      labelText.innerText = 'Fast submit';
      labelText.className = 'hidden-xs';

      groupContainer.appendChild(cb);
      groupContainer.appendChild(labelText);

      // Click Event -> Sync with LocalStorage Queue
      cb.addEventListener('change', (e) => {
        const isChecked = e.target.checked;
        const freshState = Storage.get();
        let newQ = [...freshState.queue];

        if (isChecked) {
          if (!newQ.some(q => q.id === jobId)) {
            newQ.push({ id: jobId, url, title, active: true });
          }
        } else {
          newQ = newQ.filter((q) => q.id !== jobId);
        }
        Storage.update({ queue: newQ });
      });

      // Inject right before the "Hide" button
      hideBtn.parentElement.insertBefore(groupContainer, hideBtn);
    });
  };

  /* ========================================================================
     7. INITIALIZATION
     ======================================================================== */
  const init = () => {
    console.log("[WorkUa Bot] Initializing...");
    injectStyles();
    createWidget();

    // Observe changes on the page (e.g., when clicking pagination or "Show more")
    const observer = new MutationObserver(() => injectCheckboxes());
    observer.observe(document.body, { childList: true, subtree: true });
    injectCheckboxes();

    // Auto-resume queue if it was running
    const state = Storage.get();
    if (state.isRunning && state.queue.length > 0) {
      setTimeout(processQueue, 1500);
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
