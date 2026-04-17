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
