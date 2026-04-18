import * as v from 'valibot';
import { NonEmptyStringTrimmedSchema } from '../utils/non-empty-string-trimmed-valibot';
import type { NonEmptyStringTrimmed } from '@/utils/non-empty-string-trimmed';

/**
 * Branded Types for better type safety
 */
export type FormAnswers_RawLabelWithSeparors = NonEmptyStringTrimmed & { readonly __brand: 'FormAnswers_RawLabel' }; // e.g. 'City|State'
export type FormAnswers_Label = NonEmptyStringTrimmed & { readonly __brand: 'NormalizedLabel' }; // e.g. 'City' or 'State'
export type FormAnswers_AnswerValue = NonEmptyStringTrimmed & { readonly __brand: 'AnswerValue' };

/**
 * Valibot Schema for Form Answers
 */
export const FormAnswersSchema = v.record(NonEmptyStringTrimmedSchema, NonEmptyStringTrimmedSchema);
export type FormAnswers = v.InferOutput<typeof FormAnswersSchema>;

/**
 * Interface for the Djinni State
 */
export const DjinniStateSchema = v.object({
  queue: v.array(v.strictObject({
    id: NonEmptyStringTrimmedSchema,
    url: NonEmptyStringTrimmedSchema,
    title: NonEmptyStringTrimmedSchema,
    active: v.boolean()
  })),
  salary: v.pipe(
    v.number(),
    v.safeInteger('The number must be an integer.'),
    v.minValue(0, 'The number must be positive.')
  ),
  isRunning: v.boolean(),
  status: NonEmptyStringTrimmedSchema
});

export type DjinniState = v.InferOutput<typeof DjinniStateSchema>;
