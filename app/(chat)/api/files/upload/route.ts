import { put } from "@vercel/blob"
import { NextResponse } from "next/server"

import { getSession } from "@/app/(auth)/server-auth"
import { validateImageFile } from "@/lib/ai/image-attachments"

export async function POST(request: Request) {
  const session = await getSession()

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  if (request.body === null) {
    return new Response("Request body is empty", { status: 400 })
  }

  try {
    const formData = await request.formData()
    const file = formData.get("file")

    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 })
    }

    const validation = validateImageFile(file)

    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 })
    }

    const extension = file.type.split("/")[1] || "png"
    const filename =
      ("name" in file && typeof file.name === "string" && file.name.trim()) ||
      `image.${extension}`
    const fileBuffer = await file.arrayBuffer()

    try {
      const data = await put(`${filename}`, fileBuffer, {
        access: "public",
        contentType: file.type,
      })

      return NextResponse.json({
        ...data,
        contentType: data.contentType || file.type,
      })
    } catch (error) {
      return NextResponse.json({ error: "Upload failed" }, { status: 500 })
    }
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to process request" },
      { status: 500 },
    )
  }
}
