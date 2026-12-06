import { Button } from "@/components/ui/button"
import { reduceRunFrameErrorState } from "@/lib/runframe-error-events"
// https://docs.tscircuit.com/guides/running-tscircuit-inside-an-iframe
import { AlertCircle, WandSparkles } from "lucide-react"
import { useEffect, useRef, useState } from "react"

export interface TscircuitIframeProps {
  fsMap: Record<string, string>
  entrypoint: string
  onFixWithAi?: (errorMessage: string) => void
  isFixingWithAi?: boolean
  initialErrorMessage?: string | null
}

export const TscircuitIframe = ({
  fsMap,
  entrypoint,
  onFixWithAi,
  isFixingWithAi = false,
  initialErrorMessage = null,
}: TscircuitIframeProps) => {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const latestRunFramePropsRef = useRef({ fsMap, entrypoint })
  latestRunFramePropsRef.current = { fsMap, entrypoint }
  const fsMapSignature = JSON.stringify(fsMap)

  const [isReady, setIsReady] = useState(false)
  const [iframeHeight, setIframeHeight] = useState(600) // Default height for SSR
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialErrorMessage,
  )

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (
        iframeRef.current?.contentWindow &&
        event.source &&
        event.source !== iframeRef.current.contentWindow
      ) {
        return
      }

      if (event.data?.runframe_type === "runframe_ready_to_receive") {
        setIsReady(true)
        iframeRef.current?.contentWindow?.postMessage(
          {
            runframe_type: "runframe_props_changed",
            runframe_props: latestRunFramePropsRef.current,
          },
          "*",
        )
        return
      }

      setErrorMessage((previous) =>
        reduceRunFrameErrorState(previous, event.data),
      )
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [])

  useEffect(() => {
    setErrorMessage(initialErrorMessage)
  }, [fsMapSignature, entrypoint, initialErrorMessage])

  useEffect(() => {
    if (!iframeRef.current) return
    if (!isReady) return
    if (iframeRef.current.contentWindow) {
      iframeRef.current.contentWindow.postMessage(
        {
          runframe_type: "runframe_props_changed",
          runframe_props: latestRunFramePropsRef.current,
        },
        "*",
      )
    }
  }, [fsMapSignature, entrypoint, isReady])

  // Set iframe height after component mounts to avoid SSR issues
  useEffect(() => {
    if (typeof window !== "undefined") {
      setIframeHeight(Math.min(600, window.innerHeight - 50))
    }
  }, [])

  return (
    <div>
      {errorMessage && onFixWithAi && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 border-b border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="size-4 shrink-0 text-red-600 dark:text-red-400" />
            <span className="truncate font-mono" title={errorMessage}>
              {errorMessage.split("\n")[0]}
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isFixingWithAi}
            onClick={() => onFixWithAi(errorMessage)}
            className="h-7 shrink-0 gap-1.5 border-red-300 bg-white px-2.5 text-xs font-medium text-red-900 hover:bg-red-100 dark:border-red-800 dark:bg-zinc-900 dark:text-red-100 dark:hover:bg-red-950"
          >
            <WandSparkles className="size-3.5" />
            {isFixingWithAi ? "Fixing..." : "Fix with AI"}
          </Button>
        </div>
      )}
      <iframe
        ref={iframeRef}
        src="https://runframe.tscircuit.com/iframe.html"
        title="tscircuit code runner and preview"
        frameBorder="0"
        scrolling="no"
        style={{
          overflow: "hidden",
          width: "100%",
          height: iframeHeight,
          border: "none",
          padding: 0,
          margin: 0,
          boxSizing: "border-box",
        }}
      />
    </div>
  )
}
