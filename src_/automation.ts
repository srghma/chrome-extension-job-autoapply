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
