import { storageGetParse } from '@/common/storage';
import * as v from 'valibot';
import { loadAnswers } from '@/common/answers';
import { fillField } from '@/common/filler';
import { toConstructor_orThrow_curried, unlessUndefined_use, querySelectorAllOrThrow } from '@gemini-ocr-automate-images-upload-chrome-extension/utils/dom';
import type { FormAnswers } from '@/common/types';
import { delay } from '@gemini-ocr-automate-images-upload-chrome-extension/utils/delay';

async function Automation_getAutoContinue() { return storageGetParse('indeed_auto_continue', v.optional(v.boolean())) ?? false }

async function Automation_getContinueButton() {
  const el = document.querySelector('button[data-testid*="continue"]') ??
    document.querySelector('button.mosaic-provider-module-apply-questions-6ja1uy') ??
    document.querySelector('button.mosaic-provider-module-apply-contact-info-evwlos') ??
    document.querySelector('.mosaic-provider-module-apply-resume-selection button');
  return unlessUndefined_use(el, toConstructor_orThrow_curried(HTMLButtonElement));
}

async function Automation_run(answers: FormAnswers) {
  const isQuestionsPage = !!document.querySelector('.ia-Questions-item');

  if (isQuestionsPage) {
    const questions = querySelectorAllOrThrow('.ia-Questions-item', HTMLElement);
    for (const q of questions) {
      const label = q.querySelector('label')?.innerText ?? "";
      await fillField(q, label, answers);
    }
  }

  if (await Automation_getAutoContinue()) {
    const btn = await Automation_getContinueButton();
    if (!btn || btn.disabled) return;

    if (isQuestionsPage) {
      const hasErrors = !!document.querySelector('[aria-invalid="true"]') || document.body.innerHTML.includes('Choose an option to continue');
      if (!hasErrors) {
        await delay(1000);
        btn.click()

      }
    } else {
      await delay(1000);
      btn.click()
    }
  }
}

const answers = await loadAnswers();

// Run loop
(async function () {
  while (true) {
    await Automation_run(answers);
    await delay(2000)
  }
})();

console.log('[SmartApply] Indeed automation active');
