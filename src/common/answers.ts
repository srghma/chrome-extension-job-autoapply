import * as v from 'valibot';
import { FormAnswersRawSchema, normalizeFormAnswersRaw, type FormAnswers, type FormAnswersRaw } from './types';
import { storageGetSafeParse, storageSet } from './storage';
import { assertNever } from '@gemini-ocr-automate-images-upload-chrome-extension/utils/asserts';

const GIST_URL = 'https://gist.githubusercontent.com/srghma/04345efb83ef6a0a5c37cb956d3640b9/raw/interview-answers.json';
const CACHE_KEY = 'smart_answers';

async function loadAnswers_fromCache(): Promise<FormAnswers | undefined> {
  const result = await storageGetSafeParse(CACHE_KEY, FormAnswersRawSchema);
  switch (result.t) {
    case 'success':
      return result.v;
    case 'empty':
      console.log('[SmartApply] No answers found in storage');
      return undefined;
    case 'parse_error':
      console.warn('[SmartApply] Failed to parse answers from storage', v.summarize(result.issues));
      return undefined;
    default:
      assertNever(result);
  }
}

async function loadAnswers_fromGist(): Promise<FormAnswersRaw | undefined> {
  let response: Response | undefined;
  try {
    // Fetch fresh from gist
    response = await fetch(GIST_URL);
  } catch (error) {
    console.error('[SmartApply] Failed to load answers:', error);
    return undefined;
  }

  if (!response.ok) {
    console.warn('[SmartApply] Failed to load answers from gist');
    return undefined;
  }

  let raw: unknown;
  try {
    raw = await response.json();
  } catch (error) {
    console.error('[SmartApply] Failed to parse answers:', error);
    return undefined;
  }

  const parseResult = v.safeParse(FormAnswersRawSchema, raw);
  if (!parseResult.success) {
    console.warn('[SmartApply] Gist data validation failed:', v.summarize(parseResult.issues));
    return undefined;
  }

  await storageSet(CACHE_KEY, parseResult.output);
  console.log('[SmartApply] Fresh answers loaded and validated');
  return parseResult.output;
}

export async function loadAnswersRaw(): Promise<FormAnswersRaw> {
  return await loadAnswers_fromCache() ?? await loadAnswers_fromGist() ?? {};
}

export async function loadAnswers(): Promise<FormAnswers> {
  return normalizeFormAnswersRaw(await loadAnswersRaw());
}
