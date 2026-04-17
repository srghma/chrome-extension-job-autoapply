import * as v from 'valibot';
import { FormAnswersSchema, type FormAnswers } from './types';
import { storageGet, storageSet } from './storage';

const GIST_URL = 'https://gist.githubusercontent.com/srghma/04345efb83ef6a0a5c37cb956d3640b9/raw/interview-answers.json';
const CACHE_KEY = 'smart_answers';

export async function loadAnswers(): Promise<FormAnswers> {
  let answers: FormAnswers = {};

  try {
    // Try to get from storage first
    const cached = await storageGet<unknown>(CACHE_KEY, null);
    if (cached) {
      const result = v.safeParse(FormAnswersSchema, cached);
      if (result.success) {
        answers = result.output;
      }
    }

    // Fetch fresh from gist
    const response = await fetch(GIST_URL);
    if (response.ok) {
      const raw = await response.json();
      const result = v.safeParse(FormAnswersSchema, raw);
      if (result.success) {
        answers = result.output;
        await storageSet(CACHE_KEY, answers);
        console.log('[SmartApply] Fresh answers loaded and validated');
      } else {
        console.warn('[SmartApply] Gist data validation failed:', result.issues);
      }
    }
  } catch (error) {
    console.error('[SmartApply] Failed to load answers:', error);
  }

  return answers;
}
