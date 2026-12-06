import { TscircuitIframe } from "@/components/TscircuitIframe"
import { BottomContentDrawer } from "@/components/bottom-content-drawer"
import { CodeEditor } from "@/components/code-editor"
import { Block } from "@/components/create-block"
import {
  CopyIcon,
  LogsIcon,
  MessageIcon,
  PlayIcon,
  RedoIcon,
  UndoIcon,
} from "@/components/icons"
import { buildFixWithAiPrompt } from "@/lib/runframe-error-events"
import { toast } from "sonner"
// import { RunFrame } from '@tscircuit/runframe/runner';

interface Metadata {
  // Instead of a list of console outputs, we now store the circuit code
  // to be rendered in the preview.
  circuitPreview?: string
  timesRunWasPressed?: number
}

export const codeBlock = new Block<"code", Metadata>({
  kind: "code",
  description:
    "Useful for code generation; Code execution is now replaced with a tscircuit runner that converts React code into circuits.",
  initialize: async ({ setMetadata }) => {
    setMetadata({
      circuitPreview: "",
    })
  },
  onStreamPart: ({ streamPart, setBlock }) => {
    if (streamPart.type === "code-delta") {
      setBlock((draftBlock) => ({
        ...draftBlock,
        content: streamPart.content as string,
        isVisible:
          draftBlock.status === "streaming" &&
          draftBlock.content.length > 300 &&
          draftBlock.content.length < 310
            ? true
            : draftBlock.isVisible,
        status: "streaming",
      }))
    }
  },
  content: ({
    metadata,
    setMetadata,
    appendMessage,
    isChatLoading,
    isReadonly,
    ...props
  }) => {
    return (
      <div className="relative">
        <div className="px-1">
          <CodeEditor {...props} />
        </div>
        {/* Render the tscircuit runner preview if circuit code exists */}
        {metadata?.circuitPreview && (
          <BottomContentDrawer
            timesRunWasPressed={metadata.timesRunWasPressed ?? 0}
            openByDefault
          >
            <TscircuitIframe
              fsMap={{
                "board.tsx": metadata.circuitPreview,
                "entrypoint.tsx": `import Board from "./board.tsx"\ncircuit.add(<Board />)`,
              }}
              entrypoint="entrypoint.tsx"
              isFixingWithAi={Boolean(isChatLoading)}
              onFixWithAi={
                !isReadonly && appendMessage
                  ? (errorMessage) => {
                      appendMessage({
                        role: "user",
                        content: buildFixWithAiPrompt(errorMessage),
                      })
                    }
                  : undefined
              }
            />
          </BottomContentDrawer>
        )}
      </div>
    )
  },
  actions: [
    {
      icon: <PlayIcon size={18} />,
      label: "Run",
      description: "Execute circuit code using tscircuit runner",
      onClick: async ({ content, setMetadata }) => {
        setMetadata((metadata) => ({
          ...metadata,
          circuitPreview: content,
          timesRunWasPressed: (metadata.timesRunWasPressed ?? 0) + 1,
        }))
      },
    },
    {
      icon: <UndoIcon size={18} />,
      description: "View Previous version",
      onClick: ({ handleVersionChange }) => {
        handleVersionChange("prev")
      },
      isDisabled: ({ currentVersionIndex }) => currentVersionIndex === 0,
    },
    {
      icon: <RedoIcon size={18} />,
      description: "View Next version",
      onClick: ({ handleVersionChange }) => {
        handleVersionChange("next")
      },
      isDisabled: ({ isCurrentVersion }) => isCurrentVersion,
    },
    {
      icon: <CopyIcon size={18} />,
      description: "Copy code to clipboard",
      onClick: ({ content }) => {
        navigator.clipboard.writeText(content)
        toast.success("Copied to clipboard!")
      },
    },
  ],
  toolbar: [
    {
      icon: <MessageIcon />,
      description: "Add comments",
      onClick: ({ appendMessage }) => {
        appendMessage({
          role: "user",
          content: "Add comments to the code snippet for understanding",
        })
      },
    },
    {
      icon: <LogsIcon />,
      description: "Add logs",
      onClick: ({ appendMessage }) => {
        appendMessage({
          role: "user",
          content: "Add logs to the code snippet for debugging",
        })
      },
    },
  ],
})
