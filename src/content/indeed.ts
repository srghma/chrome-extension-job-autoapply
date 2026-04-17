import { storageGet } from '../common/storage';
import { loadAnswers } from '../common/answers';
import { fillField } from '../common/filler';

(async function() {
  const answers = await loadAnswers();

  const Automation = {
    getAutoContinue: async () => await storageGet('indeed_auto_continue', false),
    
    getContinueButton: () => {
      return document.querySelector('button[data-testid*="continue"]') ||
             document.querySelector('button.mosaic-provider-module-apply-questions-6ja1uy') ||
             document.querySelector('button.mosaic-provider-module-apply-contact-info-evwlos') ||
             document.querySelector('.mosaic-provider-module-apply-resume-selection button') as HTMLButtonElement;
    },

    run: async () => {
      const isQuestionsPage = !!document.querySelector('.ia-Questions-item');
      
      if (isQuestionsPage) {
        const questions = document.querySelectorAll('.ia-Questions-item');
        for (const q of Array.from(questions)) {
          const label = q.querySelector('label')?.innerText || "";
          await fillField(q as HTMLElement, label, answers);
        }
      }

      if (await Automation.getAutoContinue()) {
        const btn = Automation.getContinueButton() as HTMLButtonElement;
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
