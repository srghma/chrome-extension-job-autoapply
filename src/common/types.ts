import * as v from 'valibot';
import { NonEmptyStringTrimmedSchema } from '@gemini-ocr-automate-images-upload-chrome-extension/utils/non-empty-string-trimmed-valibot';
import { ValidNonNegativeIntSchema } from '@gemini-ocr-automate-images-upload-chrome-extension/utils/toNumber/validNonNegativeInt-valibot.ts';
import { Array_toNonEmptyArray_orThrow, type NonEmptyArray } from '@gemini-ocr-automate-images-upload-chrome-extension/utils/non-empty-array';
import { nonEmptyString_afterTrim, String_toNonEmptyStringTrimmed_unsafe, type NonEmptyStringTrimmed } from '@gemini-ocr-automate-images-upload-chrome-extension/utils/non-empty-string-trimmed';
import { identityFn } from '@gemini-ocr-automate-images-upload-chrome-extension/utils/types';

/**
 * Valibot Schema for Form Answers
 */
export const FormAnswersRawSchema = v.record(NonEmptyStringTrimmedSchema, NonEmptyStringTrimmedSchema);
export type FormAnswersRaw = Record<NonEmptyStringTrimmed, NonEmptyStringTrimmed>; // v.InferOutput<typeof FormAnswersRawSchema>; // bc will infer like Partial Record

export type FormAnswersKey = NonEmptyStringTrimmed & { __brandFormAnswersKey: 'FormAnswersKey' };

export type FormAnswers = Record<FormAnswersKey, NonEmptyStringTrimmed>;
export const NonEmptyStringTrimmed_toFormAnswersKey_unsafe = identityFn as (str: NonEmptyStringTrimmed) => FormAnswersKey

export function normalizeFormAnswersRaw_key(label: NonEmptyStringTrimmed): NonEmptyArray<FormAnswersKey> {
  return Array_toNonEmptyArray_orThrow(label.split('|').map(nonEmptyString_afterTrim).map(NonEmptyStringTrimmed_toFormAnswersKey_unsafe));
}

// { "Question": "Answer" | "Question2|Question3": "Answer23" } => { "Question": "Answer", "Question2": "Answer2", "Question3": "Answer3" }
export function normalizeFormAnswersRaw(raw: FormAnswersRaw): FormAnswers {
  const buffer: FormAnswers = {};
  for (const [key, value] of Object.entries(raw)) {
    for (const k of normalizeFormAnswersRaw_key(String_toNonEmptyStringTrimmed_unsafe(key))) {
      if (buffer[k] !== undefined) throw new Error(`Duplicate key: ${k}`);
      buffer[k] = value;
    }
  }
  return buffer;
}

/**
 * Interface for the Djinni State
 */

export const DjinniStateQueueItemSchema = v.strictObject({
  id: NonEmptyStringTrimmedSchema,
  url: NonEmptyStringTrimmedSchema,
  title: NonEmptyStringTrimmedSchema,
  active: v.boolean()
})

export type DjinniStateQueueItem = v.InferOutput<typeof DjinniStateQueueItemSchema>;

export const DjinniStateSchema = v.object({
  queue: v.array(DjinniStateQueueItemSchema),
  salary: ValidNonNegativeIntSchema,
  isRunning: v.boolean(),
  status: NonEmptyStringTrimmedSchema
});

export type DjinniState = v.InferOutput<typeof DjinniStateSchema>;
