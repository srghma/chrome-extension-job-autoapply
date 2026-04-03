import { useState, useEffect, useRef } from "react";
import Draggable from "react-draggable";
import { Trash2, Play, Pause, Square } from "lucide-react";
import { isHTMLInputElement, isHTMLTextAreaElement } from "./utils/dom";

interface QueueItem {
  id: string;
  url: string;
  title: string;
  active: boolean;
}

interface StorageData {
  dj_queue?: QueueItem[];
  dj_salary?: number;
  dj_pos?: { x: number; y: number };
  dj_running?: boolean;
}

const App = () => {
  const nodeRef = useRef<HTMLDivElement>(null);

  // State
  const [isLoaded, setIsLoaded] = useState(false); // <--- CRITICAL FIX
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [salary, setSalary] = useState(3000);
  const [isRunning, setIsRunning] = useState(false);
  const [position, setPosition] = useState({ x: 20, y: -200 });
  const [status, setStatus] = useState("Idle");

  // Keep a ref for the observer
  const queueRef = useRef(queue);
  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  // 1. Initial Load from Storage
  useEffect(() => {
    chrome.storage.local.get(
      ["dj_queue", "dj_salary", "dj_pos", "dj_running"],
      (result) => {
        const res = result as StorageData;
        if (Array.isArray(res.dj_queue)) setQueue(res.dj_queue);
        if (typeof res.dj_salary === "number") setSalary(res.dj_salary);
        if (res.dj_pos && typeof res.dj_pos.x === "number")
          setPosition(res.dj_pos);
        if (typeof res.dj_running === "boolean") setIsRunning(res.dj_running);

        setIsLoaded(true); // Mark storage as successfully loaded
      },
    );
  }, []);

  // 2. Save State to Storage (Only AFTER initial load)
  useEffect(() => {
    if (!isLoaded) return; // <--- Prevents overwriting storage with empty queue on page reload

    chrome.storage.local.set({
      dj_queue: queue,
      dj_salary: salary,
      dj_pos: position,
      dj_running: isRunning,
    });
  }, [queue, salary, position, isRunning, isLoaded]);

  // 3. Inject Checkboxes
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

        cb.checked = queueRef.current.some((q) => q.id === jobId);

        cb.onchange = (e) => {
          const target = e.target;
          if (isHTMLInputElement(target)) {
            const isChecked = target.checked;
            setQueue((prev) => {
              if (isChecked)
                return [...prev, { id: jobId, url, title, active: true }];
              return prev.filter((q) => q.id !== jobId);
            });
          }
        };

        item.querySelector(".col-auto")?.prepend(cb);
      });
    };

    const observer = new MutationObserver(injectCheckboxes);
    observer.observe(document.body, { childList: true, subtree: true });
    injectCheckboxes();
    return () => observer.disconnect();
  }, []);

  // 4. Automation Flow
  useEffect(() => {
    if (!isLoaded || !isRunning || queue.length === 0) return;

    const currentUrl = window.location.href;
    const currentJob = queue[0];
    if (!currentJob) return;

    // Navigation Check
    if (!currentUrl.includes(currentJob.id)) {
      if (currentJob.active) {
        setStatus("Navigating to job...");
        window.location.href = currentJob.url; // Triggers page reload
      } else {
        setQueue((prev) => prev.slice(1));
      }
      return;
    }

    // Execution Loop for HTMX
    let isAutomating = false;

    const checkState = async () => {
      // STRICT CHECK 1: Ensure `#applied_ok` exists and is visible
      const successAlert = document.getElementById("applied_ok");
      const isSuccessVisible =
        successAlert &&
        window.getComputedStyle(successAlert).display !== "none";

      // STRICT CHECK 2: Look for "Already applied" ONLY inside visible alert elements
      const alerts = Array.from(document.querySelectorAll(".alert"));
      const isAlreadyApplied = alerts.some((alert) => {
        if (alert instanceof HTMLElement) {
          return (
            alert.innerText.includes("applied to this job already") &&
            window.getComputedStyle(alert).display !== "none"
          );
        }
        return false;
      });

      // If finished, remove from queue and wait for the next render to trigger navigation
      if (isSuccessVisible || isAlreadyApplied) {
        setStatus("Success / Applied! Moving to next...");
        setQueue((prev) => prev.slice(1));
        return;
      }

      if (isAutomating) return;

      const applyBtn = document.querySelector(".js-inbox-toggle-reply-form");
      if (applyBtn instanceof HTMLElement) {
        isAutomating = true;
        setStatus("Opening form...");

        applyBtn.scrollIntoView({ behavior: "smooth", block: "center" });
        await new Promise((r) => setTimeout(r, 800));
        applyBtn.click();

        await new Promise((r) => setTimeout(r, 1000));

        // Handle Template
        const textarea = document.getElementById("message");
        if (isHTMLTextAreaElement(textarea) && !textarea.value.trim()) {
          const template = document.querySelector(".js-template-put");
          if (template instanceof HTMLElement) {
            template.click();
            let attempts = 0;
            while (!textarea.value.trim() && attempts < 20) {
              await new Promise((r) => setTimeout(r, 200));
              attempts++;
            }
          }
        }

        // Handle Salary
        const salaryBtn = document.querySelector(".js-salary-toggle-btn");
        if (salaryBtn instanceof HTMLElement) salaryBtn.click();

        const salaryInput = document.querySelector(".js-salary-input");
        if (isHTMLInputElement(salaryInput)) {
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

        // Handle Required Fields Check
        const requiredFields = document.querySelectorAll(
          "input[required], textarea[required]",
        );
        const isMissingFields = Array.from(requiredFields).some((el) => {
          if (isHTMLInputElement(el) || isHTMLTextAreaElement(el)) {
            if (el.type === "checkbox" || el.type === "radio")
              return !(el as HTMLInputElement).checked;
            return !el.value.trim();
          }
          return false;
        });

        if (isMissingFields) {
          setStatus("Paused: Fill missing fields manually");
          setIsRunning(false);
          return;
        }

        // Submit
        const submitBtn = document.getElementById("job_apply");
        if (submitBtn instanceof HTMLElement) {
          setStatus("Submitting...");
          submitBtn.scrollIntoView({ behavior: "smooth", block: "center" });
          await new Promise((r) => setTimeout(r, 500));
          submitBtn.click();
        }

        // Allow interval to catch `#applied_ok` naturally
        await new Promise((r) => setTimeout(r, 3000));
        isAutomating = false;
      } else {
        setStatus("Searching for Apply button...");
      }
    };

    const intervalId = setInterval(checkState, 1500);
    checkState();

    return () => clearInterval(intervalId);
  }, [isRunning, queue, salary, isLoaded]);

  // Don't render until state loads to prevent UI flicker
  if (!isLoaded) return null;

  return (
    <Draggable
      nodeRef={nodeRef}
      position={position}
      onStop={(_, data) => setPosition({ x: data.x, y: data.y })}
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
            value={salary}
            onChange={(e) => setSalary(parseInt(e.target.value) || 0)}
          />
        </div>

        <div className="mb-4 h-48 overflow-y-auto border rounded bg-gray-50 p-2">
          <h4 className="text-xs font-bold uppercase text-gray-500 mb-2">
            Queue ({queue.length})
          </h4>
          {queue.length === 0 && (
            <p className="text-[10px] text-gray-400">
              Select jobs on the list...
            </p>
          )}
          {queue.map((item, idx) => (
            <div
              key={item.id}
              className={`flex items-center gap-2 mb-2 p-1 rounded border ${idx === 0 ? "bg-blue-100 border-blue-300" : "bg-white"}`}
            >
              <input
                type="checkbox"
                checked={item.active}
                onChange={() =>
                  setQueue((q) =>
                    q.map((i) =>
                      i.id === item.id ? { ...i, active: !i.active } : i,
                    ),
                  )
                }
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
                  setQueue((q) => q.filter((i) => i.id !== item.id))
                }
                className="text-red-500 p-1 hover:bg-red-50 rounded"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          {!isRunning ? (
            <button
              onClick={() => setIsRunning(true)}
              disabled={queue.length === 0}
              className="flex-1 bg-green-600 text-white py-2 rounded flex items-center justify-center gap-2 hover:bg-green-700 font-bold disabled:opacity-50 transition-colors"
            >
              <Play size={16} /> RUN
            </button>
          ) : (
            <button
              onClick={() => setIsRunning(false)}
              className="flex-1 bg-yellow-500 text-white py-2 rounded flex items-center justify-center gap-2 hover:bg-yellow-600 font-bold transition-colors"
            >
              <Pause size={16} /> PAUSE
            </button>
          )}
          <button
            onClick={() => {
              setIsRunning(false);
              setQueue([]);
            }}
            className="bg-gray-200 p-2 rounded hover:bg-gray-300 transition-colors"
            title="Clear Queue"
          >
            <Square size={16} />
          </button>
        </div>
        <div className="mt-2 text-[10px] text-center text-gray-500 font-medium">
          Status: <span className="text-blue-600">{status}</span>
        </div>
      </div>
    </Draggable>
  );
};

export default App;
