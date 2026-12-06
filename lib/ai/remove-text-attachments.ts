import { Message } from "ai"

export const removeTextAttachments = (messages: Message[]) => {
  return messages.map((message) => {
    const remainingAttachments = message.experimental_attachments?.filter(
      (attachment) => attachment.contentType !== "text/plain",
    )

    return {
      ...message,
      experimental_attachments:
        remainingAttachments && remainingAttachments.length > 0
          ? remainingAttachments
          : undefined,
    }
  })
}
