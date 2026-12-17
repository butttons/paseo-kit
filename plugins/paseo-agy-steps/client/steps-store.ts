import { useSyncExternalStore } from "react";
import type { Step } from "./steps-parser";

interface AgentStepsEntry {
  steps: Step[];
  timestamp: number;
}

const store = new Map<string, AgentStepsEntry>();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

function stepsEqual(a: Step[], b: Step[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i]?.title !== b[i]?.title || a[i]?.status !== b[i]?.status) {
      return false;
    }
  }
  return true;
}

export function recordAgentSteps(agentId: string, steps: Step[], timestamp: number): void {
  const existing = store.get(agentId);
  if (existing) {
    if (timestamp < existing.timestamp) return;
    if (timestamp === existing.timestamp && stepsEqual(existing.steps, steps)) return;
  }
  store.set(agentId, { steps, timestamp });
  notify();
}

export function clearStepsStore(): void {
  store.clear();
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAgentSteps(agentId: string | undefined): Step[] | null {
  return useSyncExternalStore(
    subscribe,
    () => (agentId ? (store.get(agentId)?.steps ?? null) : null),
    () => null,
  );
}
