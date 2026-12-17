import { z } from "zod";

export const stepStatusSchema = z.enum([
  "pending",
  "in_progress",
  "done",
  "skipped",
  "failed",
]);

export type StepStatus = z.infer<typeof stepStatusSchema>;

export const stepSchema = z.object({
  title: z.string(),
  status: stepStatusSchema,
});

export type Step = z.infer<typeof stepSchema>;

export const stepsPayloadSchema = z.object({
  steps: z.array(stepSchema),
  phase: z.enum(["streaming", "complete"]).optional(),
  callStatus: z.string().optional(),
});

export type StepsPayload = z.infer<typeof stepsPayloadSchema>;

export function isUpdateStepsToolCall(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  return (
    normalized === "update_steps" ||
    normalized.endsWith(":update_steps") ||
    normalized.endsWith("/update_steps") ||
    normalized.endsWith(".update_steps")
  );
}

function normalizeStatus(value: unknown): StepStatus {
  if (typeof value !== "string") return "pending";
  const normalized = value.trim().toLowerCase();
  if (normalized === "done" || normalized === "completed" || normalized === "complete") {
    return "done";
  }
  if (normalized === "in_progress" || normalized === "running" || normalized === "active") {
    return "in_progress";
  }
  if (normalized === "failed" || normalized === "error") {
    return "failed";
  }
  if (normalized === "skipped" || normalized === "canceled" || normalized === "cancelled") {
    return "skipped";
  }
  return "pending";
}

function parseStepsFromValue(value: unknown): Step[] | null {
  if (!value) return null;

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return null;
    try {
      return parseStepsFromValue(JSON.parse(trimmed));
    } catch {
      return null;
    }
  }

  if (Array.isArray(value)) {
    const parsed: Step[] = [];
    for (const entry of value) {
      if (!entry || typeof entry !== "object") continue;
      const record = entry as Record<string, unknown>;
      const title =
        typeof record.title === "string"
          ? record.title.trim()
          : typeof record.label === "string"
            ? record.label.trim()
            : typeof record.content === "string"
              ? record.content.trim()
              : "";
      if (!title) continue;
      parsed.push({
        title,
        status: normalizeStatus(record.status),
      });
    }
    return parsed.length > 0 ? parsed : null;
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if ("steps" in record) {
      const fromSteps = parseStepsFromValue(record.steps);
      if (fromSteps) return fromSteps;
    }
    if ("args" in record) {
      const fromArgs = parseStepsFromValue(record.args);
      if (fromArgs) return fromArgs;
    }
    if ("input" in record) {
      const fromInput = parseStepsFromValue(record.input);
      if (fromInput) return fromInput;
    }
  }

  return null;
}

export function extractStepsFromToolCall(item: {
  name: string;
  detail?: unknown;
  metadata?: Readonly<Record<string, unknown>>;
}): Step[] | null {
  if (!isUpdateStepsToolCall(item.name)) return null;

  const detail = item.detail as Record<string, unknown> | undefined;
  if (detail && typeof detail === "object") {
    if (detail.type === "unknown") {
      const fromInput = parseStepsFromValue(detail.input);
      if (fromInput) return fromInput;
      const fromOutput = parseStepsFromValue(detail.output);
      if (fromOutput) return fromOutput;
    } else if (detail.type === "plain_text") {
      const fromText = parseStepsFromValue(detail.text);
      if (fromText) return fromText;
    } else {
      const fromDetail = parseStepsFromValue(detail);
      if (fromDetail) return fromDetail;
    }
  }

  if (item.metadata) {
    const fromMeta = parseStepsFromValue(item.metadata);
    if (fromMeta) return fromMeta;
  }

  return null;
}
