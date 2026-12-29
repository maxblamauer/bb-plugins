import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { rpcContract, type StickyNote, type TurnTimes } from "./lib/contract";
import { NOTE_CHANNEL, THREAD_DONE_CHANNEL, TURN_CHANNEL } from "./lib/channels";

/** Realtime payload the frontend plays a chime for. */
export interface ThreadDoneSignal {
  threadId: string;
  title: string | null;
  outcome: "completed" | "failed";
  /** True for sub-agent threads spawned by another thread. */
  isChild: boolean;
}

export { THREAD_DONE_CHANNEL };

// Appearance settings live in the frontend. The backend relays thread
// completion to every open window (chime, desk pet) and remembers when each
// thread's latest turn started and ended (thread timer).
export default async function plugin(bb: BbPluginApi) {
  const key = (threadId: string) => `turn:${threadId}`;
  // Sticky notes are the user's own; nothing here passes them to an agent.
  const noteKey = (threadId: string) => `note:${threadId}`;

  const saveTurn = async (threadId: string, turn: TurnTimes) => {
    await bb.storage.kv.set(key(threadId), turn);
    bb.realtime.publish(TURN_CHANNEL, { threadId, ...turn });
  };

  const relay = (
    thread: { id: string; title: string | null; titleFallback?: string | null; parentThreadId: string | null },
    outcome: ThreadDoneSignal["outcome"],
  ) => {
    const signal: ThreadDoneSignal = {
      threadId: thread.id,
      title: thread.title ?? thread.titleFallback ?? null,
      outcome,
      isChild: thread.parentThreadId !== null,
    };
    bb.realtime.publish(THREAD_DONE_CHANNEL, signal);
  };

  const finish = async (threadId: string, outcome: "completed" | "failed") => {
    const prev = await bb.storage.kv.get<TurnTimes>(key(threadId));
    if (!prev || prev.outcome !== "running") return;
    await saveTurn(threadId, { startedAt: prev.startedAt, endedAt: Date.now(), outcome });
  };

  bb.events.on("thread.active", ({ thread }) => {
    void saveTurn(thread.id, { startedAt: Date.now(), endedAt: null, outcome: "running" });
  });
  bb.events.on("thread.idle", ({ thread }) => {
    relay(thread, "completed");
    void finish(thread.id, "completed");
  });
  bb.events.on("thread.failed", ({ thread }) => {
    relay(thread, "failed");
    void finish(thread.id, "failed");
  });

  bb.rpc.register(rpcContract, {
    getTurn: async ({ threadId }) => (await bb.storage.kv.get<TurnTimes>(key(threadId))) ?? null,
    getTurns: async ({ threadIds }) => {
      const out: Record<string, TurnTimes> = {};
      await Promise.all(
        threadIds.map(async (id) => {
          const turn = await bb.storage.kv.get<TurnTimes>(key(id));
          if (turn) out[id] = turn;
        }),
      );
      return out;
    },
    getNote: async ({ threadId }) => (await bb.storage.kv.get<StickyNote>(noteKey(threadId))) ?? null,
    setNote: async ({ threadId, text, color }) => {
      if (!text.trim()) {
        await bb.storage.kv.delete(noteKey(threadId));
        bb.realtime.publish(NOTE_CHANNEL, { threadId, note: null });
        return null;
      }
      const note: StickyNote = { text, color, updatedAt: Date.now() };
      await bb.storage.kv.set(noteKey(threadId), note);
      bb.realtime.publish(NOTE_CHANNEL, { threadId, note });
      return note;
    },
    listNotes: async () => {
      const keys = await bb.storage.kv.list("note:");
      return keys.map((k) => k.slice("note:".length));
    },
  });
}
