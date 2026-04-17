==== FILE: src/automation.ts ====
import {
  isHTMLInputElement,
  isHTMLTextAreaElement,
  isVisible,
} from "./utils/dom";

let isListenerActive = false;

export function initAutomationListener() {
  if (isListenerActive) return;
  isListenerActive = true;

  console.log("[Djinni Bot] Automation listener initialized.");

  chrome.runtime.onMessage.addListener((req, _sender, sendResponse) => {
    if (req.type === "EXECUTE_APPLY") {
      console.log(
        `[Djinni Bot] Received EXECUTE_APPLY macro command. Target salary: ${req.salary}`,
      );
      runApplyMacro(req.salary);
      sendResponse({ received: true });
    }
  });

  setTimeout(() => {
    console.log("[Djinni Bot] Sending PAGE_READY to background.");
    chrome.runtime.sendMessage({ type: "PAGE_READY" });
  }, 1000);
}

// Helper to wait for elements to be both in DOM AND visible
async function waitForVisibleElement(
  selector: string,
  timeout = 5000,
): Promise<Element | null> {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const el = document.querySelector(selector);
    if (isVisible(el)) return el;
    await new Promise((r) => setTimeout(r, 200));
  }
  return null;
}

async function runApplyMacro(salary: number) {
  console.log("[Djinni Bot] Starting macro...");

  // 1. Initial Checks (Check normalized text to avoid whitespace issues)
  const bodyText = document.body.innerText.replace(/\s+/g, " ");
  const alreadyApplied =
    bodyText.includes("You've applied to this job already") ||
    bodyText.includes("already applied");
  const activeConversation = bodyText.includes(
    "You have a conversation with this recruiter already",
  );

  const existingOkAlert = document.getElementById("applied_ok");
  const isExistingOkVisible = isVisible(existingOkAlert);

  if (alreadyApplied || activeConversation || isExistingOkVisible) {
    console.log(
      `[Djinni Bot] Skipping job. Reasons - AlreadyApplied: ${alreadyApplied}, ActiveConvo: ${activeConversation}, AlertVisible: ${isExistingOkVisible}`,
    );
    chrome.runtime.sendMessage({ type: "JOB_COMPLETED" });
    return;
  }

  // 2. Find and click Apply
  console.log("[Djinni Bot] Looking for Apply button...");
  const applyBtn = await waitForVisibleElement(
    ".js-inbox-toggle-reply-form",
    5000,
  );
  if (!(applyBtn instanceof HTMLElement)) {
    console.log("[Djinni Bot] Could not find visible Apply button.");
    chrome.runtime.sendMessage({
      type: "JOB_PAUSED",
      reason: "Apply button not found",
    });
    return;
  }

  console.log("[Djinni Bot] Clicking Apply button.");
  applyBtn.scrollIntoView({ behavior: "smooth", block: "center" });
  await new Promise((r) => setTimeout(r, 800));
  applyBtn.click();

  // Wait for the form container to actually become visible
  const formTextarea = await waitForVisibleElement("#message", 5000);
  if (!formTextarea) {
    console.log("[Djinni Bot] Form did not open in time.");
    chrome.runtime.sendMessage({
      type: "JOB_PAUSED",
      reason: "Form did not load",
    });
    return;
  }

  // 3. Handle Template
  const textarea = document.getElementById("message");
  if (isHTMLTextAreaElement(textarea) && !textarea.value.trim()) {
    console.log("[Djinni Bot] Filling template...");
    const template = document.querySelector(".js-template-put");
    if (isVisible(template) && template instanceof HTMLElement) {
      template.click();
      let attempts = 0;
      while (!textarea.value.trim() && attempts < 20) {
        await new Promise((r) => setTimeout(r, 200));
        attempts++;
      }
      console.log("[Djinni Bot] Template filled successfully.");
    } else {
      console.log("[Djinni Bot] No visible template found to click.");
    }
  }

  // 4. Handle Salary
  const salaryBtn = document.querySelector(".js-salary-toggle-btn");
  if (isVisible(salaryBtn) && salaryBtn instanceof HTMLElement) {
    console.log("[Djinni Bot] Opening salary input.");
    salaryBtn.click();
  }

  const salaryInput = document.querySelector(".js-salary-input");
  if (isVisible(salaryInput) && isHTMLInputElement(salaryInput)) {
    console.log(`[Djinni Bot] Setting salary to ${salary}.`);
    const maxAttr = salaryInput.getAttribute("max");
    let finalSalary = salary;
    if (maxAttr) {
      const maxVal = parseInt(maxAttr);
      if (salary > maxVal) finalSalary = maxVal;
    }
    salaryInput.value = finalSalary.toString();
    salaryInput.dispatchEvent(new Event("input", { bubbles: true }));
    salaryInput.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // ---> WAIT 1.5 SECONDS before validating fields to allow HTMX bindings to settle
  console.log(
    "[Djinni Bot] Waiting 1.5s for DOM to settle before validation...",
  );
  await new Promise((r) => setTimeout(r, 1500));

  // 5. Check Required Fields
  const allRequiredElements = document.querySelectorAll(
    "input[required], textarea[required], select[required]",
  );
  console.log(
    `[Djinni Bot] Found ${allRequiredElements.length} elements with 'required' attribute in DOM.`,
  );

  const missingField = Array.from(allRequiredElements).find((el) => {
    // 1. Is it actually visible on screen?
    if (!isVisible(el)) return false;

    // 2. Is it empty?
    if (isHTMLInputElement(el) || isHTMLTextAreaElement(el)) {
      if (el.type === "checkbox" || el.type === "radio")
        return !(el as HTMLInputElement).checked;
      return !el.value.trim();
    }

    // (For select boxes)
    if (el instanceof HTMLSelectElement) {
      return !el.value.trim();
    }

    return false;
  });

  if (missingField) {
    console.warn(
      "[Djinni Bot] Missing visible required field detected! Element:",
      missingField.outerHTML,
    );
    chrome.runtime.sendMessage({
      type: "JOB_PAUSED",
      reason: "Fill missing required fields",
    });
    return;
  } else {
    console.log("[Djinni Bot] All visible required fields are filled.");
  }

  // 6. Submit
  const submitBtn = document.getElementById("job_apply");
  if (isVisible(submitBtn) && submitBtn instanceof HTMLElement) {
    console.log("[Djinni Bot] Submitting form.");
    submitBtn.scrollIntoView({ behavior: "smooth", block: "center" });
    await new Promise((r) => setTimeout(r, 500));
    submitBtn.click();
  } else {
    console.warn("[Djinni Bot] Submit button not visible!");
    chrome.runtime.sendMessage({
      type: "JOB_PAUSED",
      reason: "Submit button not visible",
    });
    return;
  }

  // 7. Observe for Success
  console.log("[Djinni Bot] Waiting for success response...");
  let timeSpentWaiting = 0;

  const checkSuccessInterval = setInterval(() => {
    timeSpentWaiting += 500;

    const okAlert = document.getElementById("applied_ok");
    const isOkVisible = isVisible(okAlert);

    const toastAlert = document.getElementById("candidate-notification");
    const isToastVisible = isVisible(toastAlert);

    if (isOkVisible || isToastVisible) {
      console.log(
        `[Djinni Bot] Success alert found! (applied_ok: ${isOkVisible}, toast: ${isToastVisible}). Job completed.`,
      );
      clearInterval(checkSuccessInterval);
      chrome.runtime.sendMessage({ type: "JOB_COMPLETED" });
    }

    if (timeSpentWaiting >= 15000) {
      console.warn("[Djinni Bot] Timed out waiting for success alert.");
      clearInterval(checkSuccessInterval);
      chrome.runtime.sendMessage({
        type: "JOB_PAUSED",
        reason: "Timeout waiting for success message",
      });
    }
  }, 500);
}

==== FILE: src/utils/dom.ts ====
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

==== FILE: src/main.tsx ====
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import cssText from "./index.css?inline";
import { initAutomationListener } from "./automation";

// Initialize the DOM automation listener for background commands
initAutomationListener();

const root = document.createElement("div");
root.id = "djinni-helper-root";
document.body.appendChild(root);

const shadow = root.attachShadow({ mode: "open" });
const shadowRoot = document.createElement("div");
shadowRoot.id = "shadow-wrapper";
shadow.appendChild(shadowRoot);

const styleSheet = new CSSStyleSheet();
styleSheet.replaceSync(cssText);
shadow.adoptedStyleSheets = [styleSheet];

ReactDOM.createRoot(shadowRoot).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

==== FILE: src/index.css ====
@import "tailwindcss";

/* Ensure checkboxes appear on the site */
.helper-cb {
  accent-color: #2563eb;
}

==== FILE: src/App.tsx ====
import { useState, useEffect, useRef } from "react";
import Draggable from "react-draggable";
import { Trash2, Play, Pause, Square } from "lucide-react";
import { isHTMLInputElement } from "./utils/dom";
import { type AppState } from "./types";

const App = () => {
  const nodeRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<AppState>({
    queue: [],
    salary: 3000,
    isRunning: false,
    status: "Loading...",
  });
  const [position, setPosition] = useState({ x: 20, y: -200 });
  const [isLoaded, setIsLoaded] = useState(false);

  // Poll state from Background Worker
  useEffect(() => {
    const fetchState = () => {
      chrome.runtime.sendMessage({ type: "GET_STATE" }, (res: AppState) => {
        if (res) setState(res);
        setIsLoaded(true);
      });
    };

    fetchState();
    // Poll frequently while running to update UI
    const interval = setInterval(fetchState, 1000);
    return () => clearInterval(interval);
  }, []);

  // Sync Position
  useEffect(() => {
    chrome.storage.local.get(["dj_pos"], (res) => {
      const pos = res.dj_pos as { x: number; y: number } | undefined;
      if (pos && typeof pos.x === "number" && typeof pos.y === "number") {
        setPosition(pos);
      }
    });
  }, []);

  const updateState = (updates: Partial<AppState>) => {
    const newState = { ...state, ...updates };
    setState(newState);
    chrome.runtime.sendMessage({ type: "UPDATE_STATE", payload: newState });
  };

  // Inject Checkboxes on Job List
  useEffect(() => {
    const injectCheckboxes = () => {
      const items = document.querySelectorAll(".job-item:not(.helper-ready)");
      items.forEach((item) => {
        if (!(item instanceof HTMLElement)) return;
        item.classList.add("helper-ready");

        const jobId = item.id.replace("job-item-", "");
        const linkEl = item.querySelector(".job_item__header-link");
        if (!(linkEl instanceof HTMLAnchorElement)) return;

        const title = item.querySelector("h2")?.innerText || "Job";
        const url = linkEl.href;

        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "helper-cb";
        cb.style.marginRight = "10px";
        cb.style.transform = "scale(1.5)";

        cb.checked = state.queue.some((q) => q.id === jobId);

        cb.onchange = (e) => {
          const target = e.target;
          if (isHTMLInputElement(target)) {
            const isChecked = target.checked;

            // Get fresh state before mutating queue
            chrome.runtime.sendMessage(
              { type: "GET_STATE" },
              (freshState: AppState) => {
                const currentQ = freshState?.queue || [];
                let newQ;
                if (isChecked) {
                  newQ = [...currentQ, { id: jobId, url, title, active: true }];
                } else {
                  newQ = currentQ.filter((q) => q.id !== jobId);
                }
                updateState({ queue: newQ });
              },
            );
          }
        };
        item.querySelector(".col-auto")?.prepend(cb);
      });
    };

    const observer = new MutationObserver(injectCheckboxes);
    observer.observe(document.body, { childList: true, subtree: true });
    injectCheckboxes();
    return () => observer.disconnect();
  }, [state.queue]); // Only re-run when queue updates

  if (!isLoaded) return null;

  return (
    <Draggable
      nodeRef={nodeRef}
      position={position}
      onStop={(_, data) => {
        const newPos = { x: data.x, y: data.y };
        setPosition(newPos);
        chrome.storage.local.set({ dj_pos: newPos });
      }}
      handle=".drag-handle"
    >
      <div
        ref={nodeRef}
        className="fixed bottom-0 left-0 w-80 bg-white border-2 border-blue-600 rounded-lg shadow-2xl p-4 font-sans text-gray-800 z-[99999]"
      >
        <div className="drag-handle cursor-move bg-blue-50 p-1 mb-2 text-center text-[10px] font-bold text-blue-600 rounded select-none">
          DRAG TO REPOSITION
        </div>

        <div className="mb-4">
          <label className="block text-sm font-bold mb-1">
            Desired Salary ($)
          </label>
          <input
            type="number"
            className="w-full border rounded p-2"
            value={state.salary}
            onChange={(e) =>
              updateState({ salary: parseInt(e.target.value) || 0 })
            }
            disabled={state.isRunning}
          />
        </div>

        <div className="mb-4 h-48 overflow-y-auto border rounded bg-gray-50 p-2">
          <h4 className="text-xs font-bold uppercase text-gray-500 mb-2">
            Queue ({state.queue.length})
          </h4>
          {state.queue.length === 0 && (
            <p className="text-[10px] text-gray-400">
              Select jobs on the list...
            </p>
          )}
          {state.queue.map((item, idx) => (
            <div
              key={item.id}
              className={`flex items-center gap-2 mb-2 p-1 rounded border ${idx === 0 ? "bg-blue-100 border-blue-300" : "bg-white"}`}
            >
              <input
                type="checkbox"
                checked={item.active}
                onChange={() => {
                  const newQ = state.queue.map((i) =>
                    i.id === item.id ? { ...i, active: !i.active } : i,
                  );
                  updateState({ queue: newQ });
                }}
              />
              <a
                href={item.url}
                target="_blank"
                className="text-[10px] truncate flex-1 hover:underline text-blue-700"
                title={item.title}
              >
                {item.title}
              </a>
              <button
                onClick={() =>
                  updateState({
                    queue: state.queue.filter((i) => i.id !== item.id),
                  })
                }
                className="text-red-500 p-1 hover:bg-red-50 rounded"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          {!state.isRunning ? (
            <button
              onClick={() => updateState({ isRunning: true })}
              disabled={state.queue.length === 0}
              className="flex-1 bg-green-600 text-white py-2 rounded flex items-center justify-center gap-2 hover:bg-green-700 font-bold disabled:opacity-50"
            >
              <Play size={16} /> RUN
            </button>
          ) : (
            <button
              onClick={() =>
                updateState({ isRunning: false, status: "Paused" })
              }
              className="flex-1 bg-yellow-500 text-white py-2 rounded flex items-center justify-center gap-2 hover:bg-yellow-600 font-bold"
            >
              <Pause size={16} /> PAUSE
            </button>
          )}
          <button
            onClick={() =>
              updateState({ isRunning: false, queue: [], status: "Cleared" })
            }
            className="bg-gray-200 p-2 rounded hover:bg-gray-300"
            title="Clear Queue"
          >
            <Square size={16} />
          </button>
        </div>
        <div className="mt-2 text-[10px] text-center text-gray-500 font-medium">
          Status: <span className="text-blue-600">{state.status}</span>
        </div>
      </div>
    </Draggable>
  );
};

export default App;

==== FILE: manifest.json ====
{
  "manifest_version": 3,
  "name": "Djinni Quick Apply Pro",
  "version": "1.0.0",
  "permissions": ["storage", "tabs"],
  "action": {},
  "background": {
    "service_worker": "src/background.ts"
  },
  "content_scripts": [
    {
      "js": ["src/main.tsx"],
      "matches": ["https://djinni.co/*"]
    }
  ],
  "web_accessible_resources": [
    {
      "resources": ["assets/*", "*.css"],
      "matches": ["https://djinni.co/*"]
    }
  ]
}

==== FILE: src/types.ts ====
export interface QueueItem {
  id: string;
  url: string;
  title: string;
  active: boolean;
}

export interface AppState {
  queue: QueueItem[];
  salary: number;
  isRunning: boolean;
  status: string;
}

==== FILE: src/background.ts ====
// src/background.ts
import { type AppState } from "./types";

const defaultState: AppState = {
  queue: [],
  salary: 3000,
  isRunning: false,
  status: "Idle",
};

// Helper to reliably get state
const getState = async (): Promise<AppState> => {
  const res = await chrome.storage.local.get(["dj_state"]);
  return (res.dj_state as AppState) || defaultState;
};

// Helper to reliably save state (No more async promise executors)
const saveState = async (newState: Partial<AppState>): Promise<AppState> => {
  const current = await getState();
  const merged = { ...current, ...newState };
  await chrome.storage.local.set({ dj_state: merged });
  return merged;
};

chrome.runtime.onMessage.addListener((req, _sender, sendResponse) => {
  if (req.type === "GET_STATE") {
    getState().then(sendResponse);
    return true;
  }

  if (req.type === "UPDATE_STATE") {
    saveState(req.payload).then((newState) => {
      if (newState.isRunning) processQueue();
      sendResponse(newState);
    });
    return true;
  }

  if (req.type === "JOB_COMPLETED") {
    getState().then((state) => {
      const newQueue = state.queue.slice(1);
      saveState({
        queue: newQueue,
        status: "Job applied! Moving to next...",
      }).then(() => {
        setTimeout(processQueue, 1500);
        sendResponse({ ok: true });
      });
    });
    return true;
  }

  if (req.type === "JOB_PAUSED") {
    saveState({
      isRunning: false,
      status: req.reason || "Paused manually",
    }).then(() => {
      sendResponse({ ok: true });
    });
    return true;
  }

  if (req.type === "PAGE_READY") {
    getState().then((state) => {
      if (!state.isRunning || state.queue.length === 0) {
        sendResponse({ ok: true });
        return;
      }

      const currentJob = state.queue[0];
      if (!currentJob) return;

      if (_sender.tab && _sender.tab.url?.includes(currentJob.id)) {
        saveState({ status: "Running automation..." });
        setTimeout(() => {
          chrome.tabs.sendMessage(_sender.tab!.id!, {
            type: "EXECUTE_APPLY",
            salary: state.salary,
          });
        }, 1500);
      } else if (_sender.tab && _sender.tab.id) {
        chrome.tabs.update(_sender.tab.id, { url: currentJob.url });
      }
      sendResponse({ ok: true });
    });
    return true;
  }
});

async function processQueue() {
  const state = await getState();

  if (!state.isRunning || state.queue.length === 0) {
    await saveState({
      isRunning: false,
      status: state.queue.length === 0 ? "Queue finished." : "Paused.",
    });
    return;
  }

  const currentJob = state.queue[0];
  if (!currentJob) return;

  if (!currentJob.active) {
    await saveState({ queue: state.queue.slice(1) });
    processQueue();
    return;
  }

  await saveState({ status: "Loading job page..." });

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const activeTab = tabs[0];
    if (activeTab && activeTab.id) {
      chrome.tabs.update(activeTab.id, { url: currentJob.url });
    }
  });
}


make this chrome extension a tampermonkey extension

should create modal on list and show job pages

but on show page - also should show button "Apply for current job"

also should not use background worker, but control current state using localstorage (so that it continues to send job applications even after it goes to page)

also on list page when we show checkboxes - there is a bug - if job is already in the list - checkbox is still not selected

also after each action

use functional approach, iife, etc
