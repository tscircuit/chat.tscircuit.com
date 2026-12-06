import { describe, expect, test } from "bun:test"
import { codeBlock } from "@/blocks/code/client"
import type { UIBlock } from "@/components/block"
import {
  buildUpdateDocumentStartDeltas,
  isOwnRunFrameReadyMessage,
  resolveStreamDeltaKinds,
} from "@/lib/ai/block-stream"
import { artifactsPrompt } from "@/lib/ai/prompts/prompts"
import type { Dispatch, SetStateAction } from "react"

describe("single RunFrame updates across chat turns (#8)", () => {
  test("codeBlock.onStreamPart updates an active circuitPreview when new code finishes streaming", () => {
    let blockState: UIBlock = {
      documentId: "doc-1",
      title: "5x4 LED Matrix",
      kind: "code",
      content: "export default () => <board />",
      isVisible: true,
      status: "streaming",
      boundingBox: { top: 0, left: 0, width: 0, height: 0 },
    }
    let metadataState: {
      circuitPreview?: string
      pendingStreamedCode?: string
      timesRunWasPressed?: number
    } = {
      circuitPreview: "export default () => <board />",
      timesRunWasPressed: 1,
    }

    const setBlock: Dispatch<SetStateAction<UIBlock>> = (updater) => {
      blockState = typeof updater === "function" ? updater(blockState) : updater
    }
    const setMetadata: Dispatch<SetStateAction<typeof metadataState>> = (
      updater,
    ) => {
      metadataState =
        typeof updater === "function" ? updater(metadataState) : updater
    }

    const updatedCode =
      'import { grid } from "@tscircuit/math-utils"\nexport default () => <board width="20mm" height="20mm" />'

    codeBlock.onStreamPart?.({
      streamPart: { type: "code-delta", content: updatedCode },
      setBlock,
      setMetadata,
    })
    codeBlock.onStreamPart?.({
      streamPart: { type: "finish", content: "" },
      setBlock,
      setMetadata,
    })

    expect(blockState.content).toBe(updatedCode)
    expect(metadataState.circuitPreview).toBe(updatedCode)
    expect(metadataState.pendingStreamedCode).toBeUndefined()
  })

  test("codeBlock.onStreamPart does not auto-open circuitPreview if the user never ran the preview", () => {
    let blockState: UIBlock = {
      documentId: "doc-2",
      title: "LED Circuit",
      kind: "code",
      content: "",
      isVisible: true,
      status: "streaming",
      boundingBox: { top: 0, left: 0, width: 0, height: 0 },
    }
    let metadataState: {
      circuitPreview?: string
      pendingStreamedCode?: string
      timesRunWasPressed?: number
    } = {
      circuitPreview: "",
    }

    const setBlock: Dispatch<SetStateAction<UIBlock>> = (updater) => {
      blockState = typeof updater === "function" ? updater(blockState) : updater
    }
    const setMetadata: Dispatch<SetStateAction<typeof metadataState>> = (
      updater,
    ) => {
      metadataState =
        typeof updater === "function" ? updater(metadataState) : updater
    }

    codeBlock.onStreamPart?.({
      streamPart: {
        type: "code-delta",
        content: "export default () => <board />",
      },
      setBlock,
      setMetadata,
    })
    codeBlock.onStreamPart?.({
      streamPart: { type: "finish", content: "" },
      setBlock,
      setMetadata,
    })

    expect(metadataState.circuitPreview).toBe("")
  })

  test("buildUpdateDocumentStartDeltas and resolveStreamDeltaKinds route batched updates to code block", () => {
    const startDeltas = buildUpdateDocumentStartDeltas({
      id: "doc-1",
      title: "5x4 LED Matrix",
      kind: "code",
    })
    expect(startDeltas.map((d) => d.type)).toEqual([
      "kind",
      "id",
      "title",
      "clear",
    ])

    const resolved = resolveStreamDeltaKinds("text", [
      ...startDeltas,
      { type: "code-delta", content: "export default () => <board />" },
      { type: "finish", content: "" },
    ])
    expect(resolved.every((entry) => entry.kind === "code")).toBe(true)
  })

  test("isOwnRunFrameReadyMessage ignores ready events from unrelated iframes", () => {
    const ownWindow = {} as MessageEventSource
    const otherWindow = {} as MessageEventSource

    expect(
      isOwnRunFrameReadyMessage(
        {
          data: { runframe_type: "runframe_ready_to_receive" },
          source: ownWindow,
        },
        ownWindow,
      ),
    ).toBe(true)

    expect(
      isOwnRunFrameReadyMessage(
        {
          data: { runframe_type: "runframe_ready_to_receive" },
          source: otherWindow,
        },
        ownWindow,
      ),
    ).toBe(false)

    expect(
      isOwnRunFrameReadyMessage(
        {
          data: { runframe_type: "other_event" },
          source: ownWindow,
        },
        ownWindow,
      ),
    ).toBe(false)
  })

  test("artifactsPrompt instructs updating an existing circuit document instead of creating a duplicate", () => {
    expect(artifactsPrompt).toContain("existing")
    expect(artifactsPrompt).toContain("updateDocument")
    expect(artifactsPrompt.toLowerCase()).toContain(
      "do not call `createdocument`",
    )
  })
})
