import type { PluginClientContext } from "@getpaseo/plugin/client";
import { extractStepsFromToolCall, stepsPayloadSchema } from "./client/steps-parser";
import { clearStepsStore } from "./client/steps-store";
import { StepsComposerPill, StepsTimelineCard } from "./client/steps-ui";

const TIMELINE_KIND = "agy-steps";

export default function contribute(client: PluginClientContext) {
  const stopTransformer = client.addTimelineTransformer({
    id: "agy-update-steps",
    query: { itemType: "tool_call" },
    transform({ item, phase }) {
      const steps = extractStepsFromToolCall(item);
      if (!steps) return undefined;
      return {
        items: [
          {
            type: "plugin",
            kind: TIMELINE_KIND,
            version: 1,
            data: {
              steps,
              phase,
              callStatus: item.status,
            },
          },
        ],
      };
    },
  });

  const stopRenderer = client.addTimelineRenderer({
    kind: TIMELINE_KIND,
    version: 1,
    schema: stepsPayloadSchema,
    Component: StepsTimelineCard,
  });

  const stopPill = client.addComposerPillItem({
    id: "agy-steps",
    title: "Steps",
    Component: StepsComposerPill,
  });

  return () => {
    stopPill();
    stopRenderer();
    stopTransformer();
    clearStepsStore();
  };
}
