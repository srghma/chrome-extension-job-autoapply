import { storageGetParse } from '../common/storage';
import * as v from 'valibot';
import { loadAnswers } from '../common/answers';
import { fillField } from '../common/filler';
import { toConstructor_orThrow, toConstructor_orThrow_curried, unlessUndefined_use } from '../utils/dom';

(async function() {
  const answers = await loadAnswers();

  const Automation = {
    getAutoContinue: async () => await storageGetParse('indeed_auto_continue', v.optional(v.boolean())) ?? false,
    
    getContinueButton: () => {
      const el = document.querySelector('button[data-testid*="continue"]') ||
             document.querySelector('button.mosaic-provider-module-apply-questions-6ja1uy') ||
             document.querySelector('button.mosaic-provider-module-apply-contact-info-evwlos') ||
             document.querySelector('.mosaic-provider-module-apply-resume-selection button');
      return unlessUndefined_use(el, toConstructor_orThrow_curried(HTMLButtonElement));
    },

    run: async () => {
      const isQuestionsPage = !!document.querySelector('.ia-Questions-item');
      
      if (isQuestionsPage) {
        const questions = document.querySelectorAll('.ia-Questions-item');
        for (const q of Array.from(questions)) {
          const qEl = toConstructor_orThrow(HTMLElement, q);
          const label = qEl.querySelector('label')?.innerText || "";
          await fillField(qEl, label, answers);
        }
      }

      if (await Automation.getAutoContinue()) {
        const btn = Automation.getContinueButton();
        if (!btn || btn.disabled) return;

        if (isQuestionsPage) {
          const hasErrors = !!document.querySelector('[aria-invalid="true"]') || 
                           document.body.innerHTML.includes('Choose an option to continue');
          if (!hasErrors) setTimeout(() => btn.click(), 1000);
        } else {
          setTimeout(() => btn.click(), 1000);
        }
      }
    }
  };

  // Run loop
  setInterval(Automation.run, 2000);
  console.log('[SmartApply] Indeed automation active');
})();
