import * as v from 'valibot';

/**
 * Branded Types for better type safety
 */
export type RawLabel = string & { readonly __brand: 'RawLabel' };
export type NormalizedLabel = string & { readonly __brand: 'NormalizedLabel' };
export type AnswerValue = string & { readonly __brand: 'AnswerValue' };

/**
 * Valibot Schema for Form Answers
 */
export const FormAnswersSchema = v.record(v.string(), v.string());
export type FormAnswers = v.InferOutput<typeof FormAnswersSchema>;

/**
 * Interface for the Djinni State
 */
export const DjinniStateSchema = v.object({
  queue: v.array(v.object({
    id: v.string(),
    url: v.string(),
    title: v.string(),
    active: v.optional(v.boolean())
  })),
  salary: v.number(),
  isRunning: v.boolean(),
  status: v.string()
});

export type DjinniState = v.InferOutput<typeof DjinniStateSchema>;
