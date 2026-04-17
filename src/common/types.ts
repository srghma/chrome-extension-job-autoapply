import * as v from 'valibot';
import { NonEmptyStringTrimmedSchema } from '../utils/non-empty-string-trimmed-valibot';

/**
 * Branded Types for better type safety
 */
export type RawLabel = string & { readonly __brand: 'RawLabel' };
export type NormalizedLabel = string & { readonly __brand: 'NormalizedLabel' };
export type AnswerValue = string & { readonly __brand: 'AnswerValue' };

/**
 * Valibot Schema for Form Answers
 */
export const FormAnswersSchema = v.record(NonEmptyStringTrimmedSchema, NonEmptyStringTrimmedSchema);
export type FormAnswers = v.InferOutput<typeof FormAnswersSchema>;

/**
 * Interface for the Djinni State
 */
export const DjinniStateSchema = v.object({
  queue: v.array(v.object({
    id: NonEmptyStringTrimmedSchema,
    url: NonEmptyStringTrimmedSchema,
    title: NonEmptyStringTrimmedSchema,
    active: v.optional(v.boolean())
  })),
  salary: v.number(),
  isRunning: v.boolean(),
  status: NonEmptyStringTrimmedSchema
});

export type DjinniState = v.InferOutput<typeof DjinniStateSchema>;
