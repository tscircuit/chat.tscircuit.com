import { describe, expect, test } from "bun:test"
import {
  ALLOWED_IMAGE_CONTENT_TYPES,
  IMAGE_FILE_ACCEPT,
  MAX_IMAGE_FILE_SIZE_BYTES,
  validateImageFile,
} from "@/lib/ai/image-attachments"
import { removeTextAttachments } from "@/lib/ai/remove-text-attachments"
import { type Message, convertToCoreMessages, streamText } from "ai"
import { MockLanguageModelV1 } from "ai/test"

// 1x1 transparent PNG as an offline data URI (never use live https:// URLs in tests)
const PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="

describe("image attachments in chat prompt", () => {
  test("removeTextAttachments preserves image attachments while stripping text/plain attachments", () => {
    const messages: Message[] = [
      {
        id: "msg-1",
        role: "user",
        content: "create a pcb of this schematic",
        experimental_attachments: [
          {
            name: "sch.png",
            contentType: "image/png",
            url: PNG_DATA_URL,
          },
          {
            name: "seveibar/usb-c-flashlight",
            contentType: "text/plain",
            url: "data:text/plain,export%20const%20Board%20%3D%20()%20%3D%3E%20null",
          },
        ],
      },
    ]

    const sanitized = removeTextAttachments(messages)
    expect(sanitized[0]?.experimental_attachments).toEqual([
      {
        name: "sch.png",
        contentType: "image/png",
        url: PNG_DATA_URL,
      },
    ])
  })

  test("removeTextAttachments returns undefined experimental_attachments when only text/plain attachments exist", () => {
    const messages: Message[] = [
      {
        id: "msg-2",
        role: "user",
        content: "use @seveibar/usb-c-flashlight",
        experimental_attachments: [
          {
            name: "seveibar/usb-c-flashlight",
            contentType: "text/plain",
            url: "data:text/plain,export%20const%20Board%20%3D%20()%20%3D%3E%20null",
          },
        ],
      },
    ]

    const sanitized = removeTextAttachments(messages)
    expect(sanitized[0]?.experimental_attachments).toBeUndefined()
  })

  test("validateImageFile accepts supported image MIME types up to 5MB and rejects invalid files", () => {
    expect(IMAGE_FILE_ACCEPT).toBe(ALLOWED_IMAGE_CONTENT_TYPES.join(","))

    for (const mime of ALLOWED_IMAGE_CONTENT_TYPES) {
      const validBlob = new Blob([new Uint8Array([1, 2, 3])], { type: mime })
      expect(validateImageFile(validBlob)).toEqual({ ok: true })
    }

    const unsupportedBlob = new Blob(["hello"], { type: "application/pdf" })
    expect(validateImageFile(unsupportedBlob)).toEqual({
      ok: false,
      error: "File type should be JPEG, PNG, WEBP, or GIF",
    })

    const oversizedBlob = new Blob(
      [new Uint8Array(MAX_IMAGE_FILE_SIZE_BYTES + 1)],
      { type: "image/png" },
    )
    expect(validateImageFile(oversizedBlob)).toEqual({
      ok: false,
      error: "File size should be less than 5MB",
    })
  })

  test("convertToCoreMessages and streamText receive image part from offline data URI", async () => {
    const messages: Message[] = [
      {
        id: "msg-3",
        role: "user",
        content: "create a pcb of this schematic",
        experimental_attachments: [
          {
            name: "sch.png",
            contentType: "image/png",
            url: PNG_DATA_URL,
          },
        ],
      },
    ]

    const sanitized = removeTextAttachments(messages)
    const coreMessages = convertToCoreMessages(sanitized)
    const userCore = coreMessages.find((m) => m.role === "user")
    expect(userCore).toBeDefined()
    expect(Array.isArray(userCore?.content)).toBe(true)
    const coreImagePart = (userCore?.content as any[]).find(
      (part) => part.type === "image",
    )
    expect(coreImagePart).toBeDefined()

    let capturedPrompt: any[] = []
    const mockModel = new MockLanguageModelV1({
      doStream: async ({ prompt }) => {
        capturedPrompt = prompt as any[]
        return {
          stream: new ReadableStream({
            start(controller) {
              controller.enqueue({
                type: "text-delta",
                textDelta: "I see the schematic.",
              })
              controller.enqueue({
                type: "finish",
                finishReason: "stop",
                usage: { promptTokens: 10, completionTokens: 5 },
              })
              controller.close()
            },
          }),
          rawCall: { rawPrompt: null, rawSettings: {} },
        }
      },
    })

    const result = streamText({
      model: mockModel,
      messages: sanitized,
    })

    const chunks: string[] = []
    for await (const delta of result.textStream) {
      chunks.push(delta)
    }
    expect(chunks.join("")).toBe("I see the schematic.")

    const userPromptMessage = capturedPrompt.find((m) => m.role === "user")
    expect(userPromptMessage).toBeDefined()
    const promptImagePart = userPromptMessage.content.find(
      (part: any) => part.type === "image",
    )
    expect(promptImagePart).toBeDefined()
    expect(promptImagePart.mimeType).toBe("image/png")
  })
})
