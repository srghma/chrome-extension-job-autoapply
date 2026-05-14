import * as v from 'valibot';
import { type Option, Option_none, Option_some, Option_isNone } from '@gemini-ocr-automate-images-upload-chrome-extension/utils/types';

export type StorageGetSafeParseResult<T> =
  | { t: 'empty' }
  | { t: 'parse_error', issues: [v.BaseIssue<unknown>, ...v.BaseIssue<unknown>[]] }
  | { t: 'success', v: T };

export async function storageGet(key: string): Promise<Option<unknown>> {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    const data = await chrome.storage.local.get(key);
    return data[key] !== undefined ? Option_some(data[key]) : Option_none;
  }
  const local = localStorage.getItem(key);
  return local ? Option_some(JSON.parse(local)) : Option_none;
}

export async function storageGetParse<T>(key: string, schema: v.BaseSchema<unknown, T, v.BaseIssue<unknown>>): Promise<T> {
  const opt = await storageGet(key);
  if (Option_isNone(opt)) {
    throw new TypeError(`Storage key "${key}" is empty`);
  }
  return v.parse(schema, opt.v) as T;
}

export async function storageGetSafeParse<T>(key: string, schema: v.BaseSchema<unknown, T, v.BaseIssue<unknown>>): Promise<StorageGetSafeParseResult<T>> {
  const opt = await storageGet(key);
  if (Option_isNone(opt)) {
    return { t: 'empty' };
  }
  const result = v.safeParse(schema, opt.v);
  if (result.success) {
    return { t: 'success', v: result.output };
  }
  return { t: 'parse_error', issues: result.issues };
}

export async function storageSet(key: string, value: unknown): Promise<void> {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    await chrome.storage.local.set({ [key]: value });
  } else {
    localStorage.setItem(key, JSON.stringify(value));
  }
}
