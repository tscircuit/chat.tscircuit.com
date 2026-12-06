export type RunFrameNestedEvent =
  | {
      type: "error"
      error_message?: string
    }
  | {
      type: "render_started"
    }
  | {
      type: "run_completed"
      has_execution_error?: boolean
      error_count?: number
    }
  | {
      type: string
      [key: string]: unknown
    }

export interface RunFrameEventEnvelope {
  runframe_type?: string
  type?: string
  runframe_event: RunFrameNestedEvent
}

export const RUNFRAME_GENERIC_ERROR_MESSAGE =
  "Circuit build completed with errors. Please inspect the circuit code and fix any DRC or execution issues."

export function isRunFrameEventMessage(
  data: unknown,
): data is RunFrameEventEnvelope {
  if (!data || typeof data !== "object") return false
  const record = data as Record<string, unknown>
  if (
    record.runframe_type !== "runframe_event" &&
    record.type !== "runframe_event"
  ) {
    return false
  }
  const nested = record.runframe_event
  if (!nested || typeof nested !== "object") return false
  return typeof (nested as Record<string, unknown>).type === "string"
}

export function reduceRunFrameErrorState(
  previousError: string | null,
  data: unknown,
): string | null {
  if (!isRunFrameEventMessage(data)) {
    return previousError
  }

  const event = data.runframe_event
  if (event.type === "render_started") {
    return null
  }

  if (event.type === "error") {
    const message =
      typeof event.error_message === "string" ? event.error_message.trim() : ""
    if (!message) {
      return previousError ?? RUNFRAME_GENERIC_ERROR_MESSAGE
    }
    if (!previousError || previousError === RUNFRAME_GENERIC_ERROR_MESSAGE) {
      return message
    }
    const existingLines = previousError.split("\n")
    if (existingLines.includes(message)) {
      return previousError
    }
    return `${previousError}\n${message}`
  }

  if (event.type === "run_completed") {
    const hasExecutionError = Boolean(event.has_execution_error)
    const errorCount =
      typeof event.error_count === "number" ? event.error_count : 0
    if (!hasExecutionError && errorCount <= 0) {
      return null
    }
    return previousError ?? RUNFRAME_GENERIC_ERROR_MESSAGE
  }

  return previousError
}

export function buildFixWithAiPrompt(errorMessage: string): string {
  const trimmed = errorMessage.trim() || RUNFRAME_GENERIC_ERROR_MESSAGE
  return `Please fix the following circuit error:\n\n\`\`\`\n${trimmed}\n\`\`\``
}
