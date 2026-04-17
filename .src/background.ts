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
