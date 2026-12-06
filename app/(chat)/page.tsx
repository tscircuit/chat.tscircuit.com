import { cookies } from "next/headers"

import { Chat } from "@/components/chat"
import { DataStreamHandler } from "@/components/data-stream-handler"
import { DEFAULT_CHAT_MODEL } from "@/lib/ai/models"
import { extractInitialChatMessage } from "@/lib/auth-redirect"
import { generateUUID } from "@/lib/utils"

export default async function Page(props: {
  searchParams?: Promise<{ chat_msg?: string | string[] }>
}) {
  const id = generateUUID()
  const resolvedSearchParams = await props.searchParams
  const initialChatMessage = extractInitialChatMessage(
    resolvedSearchParams?.chat_msg,
  )

  const cookieStore = await cookies()
  const modelIdFromCookie = cookieStore.get("chat-model")

  if (!modelIdFromCookie) {
    return (
      <>
        <Chat
          key={id}
          id={id}
          initialMessages={[]}
          initialChatMessage={initialChatMessage}
          selectedChatModel={DEFAULT_CHAT_MODEL}
          selectedVisibilityType="private"
          isReadonly={false}
        />
        <DataStreamHandler id={id} />
      </>
    )
  }

  return (
    <>
      <Chat
        key={id}
        id={id}
        initialMessages={[]}
        initialChatMessage={initialChatMessage}
        selectedChatModel={modelIdFromCookie.value}
        selectedVisibilityType="private"
        isReadonly={false}
      />
      <DataStreamHandler id={id} />
    </>
  )
}
