import { Session } from "@/app/(auth)/server-auth"
import { buildUpdateDocumentStartDeltas } from "@/lib/ai/block-stream"
import { documentHandlersByBlockKind } from "@/lib/blocks/server"
import { getDocumentById, saveDocument } from "@/lib/db/queries"
import { DataStreamWriter, tool } from "ai"
import { z } from "zod"

interface UpdateDocumentProps {
  session: Session
  dataStream: DataStreamWriter
  selectedModelId?: string
}

export const updateDocument = ({
  session,
  dataStream,
  selectedModelId,
}: UpdateDocumentProps) =>
  tool({
    description: "Update a document with the given description.",
    parameters: z.object({
      id: z.string().describe("The ID of the document to update"),
      description: z
        .string()
        .describe("The description of changes that need to be made"),
    }),
    execute: async ({ id, description }) => {
      const document = await getDocumentById({ id })

      if (!document) {
        return {
          error: "Document not found",
        }
      }

      for (const delta of buildUpdateDocumentStartDeltas({
        id: document.id,
        title: document.title,
        kind: document.kind,
      })) {
        dataStream.writeData(delta)
      }

      const documentHandler = documentHandlersByBlockKind.find(
        (documentHandlerByBlockKind) =>
          documentHandlerByBlockKind.kind === document.kind,
      )

      if (!documentHandler) {
        throw new Error(`No document handler found for kind: ${document.kind}`)
      }

      await documentHandler.onUpdateDocument({
        document,
        description,
        dataStream,
        session,
        selectedModelId,
      })

      dataStream.writeData({ type: "finish", content: "" })

      return {
        id,
        title: document.title,
        kind: document.kind,
        content: "The document has been updated successfully.",
      }
    },
  })
