import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";

/** When a thread's latest turn started and (once it stops) ended. Epoch ms. */
export const turnSchema = z.object({
  startedAt: z.number(),
  endedAt: z.number().nullable(),
  outcome: z.enum(["running", "completed", "failed"]),
});
export type TurnTimes = z.infer<typeof turnSchema>;

/** A private sticky note on a thread. Never sent to the agent. */
export const noteSchema = z.object({
  text: z.string(),
  color: z.enum(["yellow", "pink", "blue", "green"]),
  updatedAt: z.number(),
});
export type StickyNote = z.infer<typeof noteSchema>;

export const rpcContract = defineRpcContract({
  getTurn: {
    input: z.object({ threadId: z.string() }),
    output: turnSchema.nullable(),
  },
  /** Latest turn for many threads at once (sidebar rows). */
  getTurns: {
    input: z.object({ threadIds: z.array(z.string()).max(500) }),
    output: z.record(z.string(), turnSchema),
  },
  getNote: {
    input: z.object({ threadId: z.string() }),
    output: noteSchema.nullable(),
  },
  /** Empty text deletes the note. */
  setNote: {
    input: z.object({ threadId: z.string(), text: z.string().max(20000), color: noteSchema.shape.color }),
    output: noteSchema.nullable(),
  },
  /** Which threads have a note (for the row badge). */
  listNotes: {
    input: z.object({}),
    output: z.array(z.string()),
  },
});
