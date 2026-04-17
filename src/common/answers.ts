import * as v from 'valibot';
import { FormAnswersSchema, type FormAnswers } from './types';
import { storageGetSafeParse, storageSet } from './storage';
import { assertNever } from '../utils/asserts';

const GIST_URL = 'https://gist.githubusercontent.com/srghma/04345efb83ef6a0a5c37cb956d3640b9/raw/interview-answers.json';
const CACHE_KEY = 'smart_answers';

export async function loadAnswers(): Promise<FormAnswers> {
  let answers: FormAnswers = {};

  try {
    // Try to get from storage first
    const result = await storageGetSafeParse(CACHE_KEY, FormAnswersSchema);
    switch (result.t) {
      case 'success':
        answers = result.v;
        break;
      case 'empty':
      case 'parse_error':
        // Fallback to fetch
        break;
      default:
        assertNever(result);
    }

    // Fetch fresh from gist
    const response = await fetch(GIST_URL);
    if (response.ok) {
      const raw = await response.json();
      const parseResult = v.safeParse(FormAnswersSchema, raw);
      if (parseResult.success) {
        answers = parseResult.output;
        await storageSet(CACHE_KEY, answers);
        console.log('[SmartApply] Fresh answers loaded and validated');
      } else {
        console.warn('[SmartApply] Gist data validation failed:', parseResult.issues);
      }
    }
  } catch (error) {
    console.error('[SmartApply] Failed to load answers:', error);
  }

  return answers;
}
