"use client"

import type { Attachment, Message } from "ai"
import { useChat } from "ai/react"
import { useEffect, useState } from "react"
import useSWR, { useSWRConfig } from "swr"

import { ChatHeader } from "@/components/chat-header"
import type { Vote } from "@/lib/db/schema"
import { fetcher, generateUUID } from "@/lib/utils"

import { useBlockSelector } from "@/hooks/use-block"
import { toast } from "sonner"
import { Block } from "./block"
import { Messages } from "./messages"
import { MultimodalInput } from "./multimodal-input"
import type { VisibilityType } from "./visibility-selector"

const dispatchedInitialChatIds = new Set<string>()

export function Chat({
  id,
  initialMessages,
  initialChatMessage,
  selectedChatModel,
  selectedVisibilityType,
  isReadonly,
}: {
  id: string
  initialMessages: Array<Message>
  initialChatMessage?: string
  selectedChatModel: string
  selectedVisibilityType: VisibilityType
  isReadonly: boolean
}) {
  const { mutate } = useSWRConfig()

  const [modelId, setModelId] = useState(selectedChatModel)

  const {
    messages,
    setMessages,
    handleSubmit,
    input,
    setInput,
    append,
    isLoading,
    stop,
    reload,
  } = useChat({
    id,
    body: { id, selectedChatModel: modelId },
    initialMessages,
    experimental_throttle: 100,
    sendExtraMessageFields: true,
    generateId: generateUUID,
    onFinish: () => {
      mutate("/api/history")
    },
    onError: (error) => {
      toast.error("An error occured, please try again!")
    },
  })

  // Only fetch votes for authenticated users (readonly users can't vote anyway)
  const { data: votes } = useSWR<Array<Vote>>(
    !isReadonly ? `/api/vote?chatId=${id}` : null,
    fetcher,
  )

  const [attachments, setAttachments] = useState<Array<Attachment>>([])
  const isBlockVisible = useBlockSelector((state) => state.isVisible)

  useEffect(() => {
    if (
      !initialChatMessage ||
      isReadonly ||
      initialMessages.length > 0 ||
      dispatchedInitialChatIds.has(id)
    ) {
      return
    }

    dispatchedInitialChatIds.add(id)
    window.history.replaceState({}, "", `/chat/${id}`)
    append({
      role: "user",
      content: initialChatMessage,
    })
  }, [append, id, initialChatMessage, initialMessages.length, isReadonly])

  return (
    <>
      <div className="flex flex-col w-full max-w-[100vw] h-dvh bg-background">
        <ChatHeader
          chatId={id}
          selectedModelId={modelId}
          selectedVisibilityType={selectedVisibilityType}
          isReadonly={isReadonly}
          onModelSelect={setModelId}
        />

        <Messages
          chatId={id}
          isLoading={isLoading}
          votes={votes}
          messages={messages}
          setMessages={setMessages}
          reload={reload}
          isReadonly={isReadonly}
          isBlockVisible={isBlockVisible}
        />

        <form className="flex mx-auto px-4 bg-background pb-4 md:pb-6 gap-2 w-full md:max-w-3xl">
          {!isReadonly && (
            <MultimodalInput
              chatId={id}
              input={input}
              setInput={setInput}
              handleSubmit={handleSubmit}
              isLoading={isLoading}
              stop={stop}
              attachments={attachments}
              setAttachments={setAttachments}
              messages={messages}
              setMessages={setMessages}
              append={append}
            />
          )}
        </form>
      </div>

      <Block
        chatId={id}
        input={input}
        setInput={setInput}
        handleSubmit={handleSubmit}
        isLoading={isLoading}
        stop={stop}
        attachments={attachments}
        setAttachments={setAttachments}
        append={append}
        messages={messages}
        setMessages={setMessages}
        reload={reload}
        votes={votes}
        isReadonly={isReadonly}
      />
    </>
  )
}
