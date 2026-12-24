import { TraceEventSchema, type TraceEvent } from "@/lib/schemas/events";
import { redactForOutput } from "@/lib/evidence/redact";

type EventBody<T> = T extends TraceEvent ? Omit<T, "id" | "seq" | "timestamp"> : never;

export function eventRecorder(runId: string, canary: string) {
  const events: TraceEvent[] = [];
  return {
    append(timestamp: string, body: EventBody<TraceEvent>) {
      const seq = events.length + 1;
      const event = TraceEventSchema.parse(redactForOutput({
        ...body, seq, timestamp, id: runId + ":e" + seq,
      }, [canary]));
      events.push(event);
      return event.id;
    },
    snapshot: () => structuredClone(events),
  };
}
