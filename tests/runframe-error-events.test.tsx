import assert from "node:assert/strict"
import test from "node:test"
import { TscircuitIframe } from "@/components/TscircuitIframe"
import {
  RUNFRAME_GENERIC_ERROR_MESSAGE,
  buildFixWithAiPrompt,
  isRunFrameEventMessage,
  reduceRunFrameErrorState,
} from "@/lib/runframe-error-events"
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"

test("isRunFrameEventMessage recognizes modern and legacy runframe_event envelopes", () => {
  assert.equal(
    isRunFrameEventMessage({
      runframe_type: "runframe_event",
      type: "runframe_event",
      runframe_event: {
        type: "error",
        error_message: 'Invalid footprint function, got "smd"',
      },
    }),
    true,
  )
  assert.equal(
    isRunFrameEventMessage({
      type: "runframe_event",
      runframe_event: { type: "render_started" },
    }),
    true,
  )
  assert.equal(
    isRunFrameEventMessage({ runframe_type: "runframe_ready_to_receive" }),
    false,
  )
  assert.equal(isRunFrameEventMessage(null), false)
})

test("reduceRunFrameErrorState captures, deduplicates, and clears circuit errors across run lifecycle", () => {
  let state: string | null = null

  state = reduceRunFrameErrorState(state, {
    runframe_type: "runframe_event",
    runframe_event: {
      type: "error",
      error_message:
        'Invalid footprint function, got "smd", from string "smd-diode"',
    },
  })
  assert.equal(
    state,
    'Invalid footprint function, got "smd", from string "smd-diode"',
  )

  // Duplicate error in same run does not repeat
  state = reduceRunFrameErrorState(state, {
    runframe_type: "runframe_event",
    runframe_event: {
      type: "error",
      error_message:
        'Invalid footprint function, got "smd", from string "smd-diode"',
    },
  })
  assert.equal(
    state,
    'Invalid footprint function, got "smd", from string "smd-diode"',
  )

  // Distinct second error appends cleanly
  state = reduceRunFrameErrorState(state, {
    runframe_type: "runframe_event",
    runframe_event: {
      type: "error",
      error_message: "Trace .R1 > .pin1 to .C1 > .pin1 could not be routed",
    },
  })
  assert.equal(
    state,
    'Invalid footprint function, got "smd", from string "smd-diode"\nTrace .R1 > .pin1 to .C1 > .pin1 could not be routed',
  )

  // Starting a fresh render clears previous error
  state = reduceRunFrameErrorState(state, {
    runframe_type: "runframe_event",
    runframe_event: { type: "render_started" },
  })
  assert.equal(state, null)

  // DRC / non-throwing error reported only via run_completed count uses fallback message
  state = reduceRunFrameErrorState(state, {
    runframe_type: "runframe_event",
    runframe_event: {
      type: "run_completed",
      has_execution_error: false,
      error_count: 2,
    },
  })
  assert.equal(state, RUNFRAME_GENERIC_ERROR_MESSAGE)

  // Clean run_completed clears error
  state = reduceRunFrameErrorState(state, {
    runframe_type: "runframe_event",
    runframe_event: {
      type: "run_completed",
      has_execution_error: false,
      error_count: 0,
    },
  })
  assert.equal(state, null)
})

test("buildFixWithAiPrompt formats a fenced prompt containing the error", () => {
  const prompt = buildFixWithAiPrompt(
    '  Invalid footprint function, got "smd", from string "smd-diode"  ',
  )
  assert.equal(
    prompt,
    'Please fix the following circuit error:\n\n```\nInvalid footprint function, got "smd", from string "smd-diode"\n```',
  )
})

test("TscircuitIframe renders Fix with AI banner only when an error and handler are present", () => {
  const withoutErrorHtml = renderToStaticMarkup(
    <TscircuitIframe
      fsMap={{ "board.tsx": "export default () => <board />" }}
      entrypoint="board.tsx"
      onFixWithAi={() => {}}
    />,
  )
  assert.equal(withoutErrorHtml.includes("Fix with AI"), false)

  const readonlyErrorHtml = renderToStaticMarkup(
    <TscircuitIframe
      fsMap={{ "board.tsx": "export default () => <board />" }}
      entrypoint="board.tsx"
      initialErrorMessage='Invalid footprint function, got "smd"'
    />,
  )
  assert.equal(readonlyErrorHtml.includes("Fix with AI"), false)

  const actionableErrorHtml = renderToStaticMarkup(
    <TscircuitIframe
      fsMap={{ "board.tsx": "export default () => <board />" }}
      entrypoint="board.tsx"
      initialErrorMessage='Invalid footprint function, got "smd", from string "smd-diode"'
      onFixWithAi={() => {}}
    />,
  )
  assert.equal(actionableErrorHtml.includes("Fix with AI"), true)
  assert.equal(actionableErrorHtml.includes("smd-diode"), true)

  const loadingErrorHtml = renderToStaticMarkup(
    <TscircuitIframe
      fsMap={{ "board.tsx": "export default () => <board />" }}
      entrypoint="board.tsx"
      initialErrorMessage='Invalid footprint function, got "smd"'
      onFixWithAi={() => {}}
      isFixingWithAi={true}
    />,
  )
  assert.equal(loadingErrorHtml.includes("Fixing..."), true)
  assert.equal(loadingErrorHtml.includes("disabled"), true)
})
