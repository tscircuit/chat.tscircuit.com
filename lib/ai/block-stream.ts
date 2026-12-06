import type { BlockKind } from "@/components/block"
import type { DataStreamDelta } from "@/components/data-stream-handler"

export type UpdateDocumentStartDelta = {
  type: "kind" | "id" | "title" | "clear"
  content: string
}

export function buildUpdateDocumentStartDeltas(document: {
  id: string
  title: string
  kind: BlockKind
}): UpdateDocumentStartDelta[] {
  return [
    { type: "kind", content: document.kind },
    { type: "id", content: document.id },
    { type: "title", content: document.title },
    { type: "clear", content: document.title },
  ]
}

export function resolveStreamDeltaKinds(
  initialKind: BlockKind,
  deltas: DataStreamDelta[],
): Array<{ delta: DataStreamDelta; kind: BlockKind }> {
  let currentKind: BlockKind = initialKind
  return deltas.map((delta) => {
    if (delta.type === "kind") {
      currentKind = delta.content as BlockKind
    }
    return { delta, kind: currentKind }
  })
}

export function isOwnRunFrameReadyMessage(
  event: Pick<MessageEvent, "data" | "source">,
  iframeWindow: MessageEventSource | null | undefined,
): boolean {
  if (event.data?.runframe_type !== "runframe_ready_to_receive") {
    return false
  }
  if (iframeWindow && event.source && event.source !== iframeWindow) {
    return false
  }
  return true
}
