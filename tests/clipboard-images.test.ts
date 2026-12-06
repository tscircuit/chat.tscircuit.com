import { describe, expect, test } from "bun:test"
import {
  type ClipboardDataLike,
  extractPastedImageFiles,
  handleClipboardImagePaste,
} from "../lib/clipboard-images"

function makeImageFile(name: string, type: string): File {
  return new File([new Uint8Array([1, 2, 3])], name, { type })
}

describe("clipboard image paste helpers (#11)", () => {
  test("extracts image files from clipboardData.items and skips non-images", () => {
    const png = makeImageFile("schematic.png", "image/png")
    const pdf = makeImageFile("datasheet.pdf", "application/pdf")
    const clipboardData: ClipboardDataLike = {
      items: [
        { kind: "string", type: "text/plain", getAsFile: () => null },
        { kind: "file", type: "application/pdf", getAsFile: () => pdf },
        { kind: "file", type: "image/png", getAsFile: () => png },
      ],
    }

    const images = extractPastedImageFiles(clipboardData, () => 1700000000000)
    expect(images).toHaveLength(1)
    expect(images[0].name).toBe("schematic.png")
    expect(images[0].type).toBe("image/png")
  })

  test("assigns a fallback filename with extension for unnamed clipboard images", () => {
    const unnamedPng = makeImageFile("", "image/png")
    const unnamedJpeg = makeImageFile("   ", "image/jpeg")
    const clipboardData: ClipboardDataLike = {
      items: [
        { kind: "file", type: "image/png", getAsFile: () => unnamedPng },
        { kind: "file", type: "image/jpeg", getAsFile: () => unnamedJpeg },
      ],
    }

    const images = extractPastedImageFiles(clipboardData, () => 1700000000000)
    expect(images.map((f) => f.name)).toEqual([
      "pasted-image-1700000000000-1.png",
      "pasted-image-1700000000000-2.jpg",
    ])
    expect(images.map((f) => f.type)).toEqual(["image/png", "image/jpeg"])
  })

  test("falls back to clipboardData.files when items does not yield image files", () => {
    const jpg = makeImageFile("board.jpg", "image/jpeg")
    const txt = makeImageFile("notes.txt", "text/plain")
    const clipboardData: ClipboardDataLike = {
      files: [txt, jpg],
    }

    const images = extractPastedImageFiles(clipboardData, () => 1700000000000)
    expect(images).toHaveLength(1)
    expect(images[0].name).toBe("board.jpg")
  })

  test("prevents default and uploads when pasting an image without plain text", () => {
    const png = makeImageFile("clip.png", "image/png")
    let prevented = false
    const uploaded: File[][] = []

    const handled = handleClipboardImagePaste({
      clipboardData: {
        items: [{ kind: "file", type: "image/png", getAsFile: () => png }],
        getData: () => "",
      },
      preventDefault: () => {
        prevented = true
      },
      isLoading: false,
      onImageFiles: (files) => {
        uploaded.push(files)
      },
    })

    expect(handled).toBe(true)
    expect(prevented).toBe(true)
    expect(uploaded).toHaveLength(1)
    expect(uploaded[0][0].name).toBe("clip.png")
  })

  test("uploads image without blocking default when clipboard also has plain text", () => {
    const png = makeImageFile("clip.png", "image/png")
    let prevented = false
    const uploaded: File[][] = []

    const handled = handleClipboardImagePaste({
      clipboardData: {
        items: [
          { kind: "string", type: "text/plain", getAsFile: () => null },
          { kind: "file", type: "image/png", getAsFile: () => png },
        ],
        getData: (format) => (format === "text/plain" ? "check this PCB" : ""),
      },
      preventDefault: () => {
        prevented = true
      },
      isLoading: false,
      onImageFiles: (files) => {
        uploaded.push(files)
      },
    })

    expect(handled).toBe(true)
    expect(prevented).toBe(false)
    expect(uploaded).toHaveLength(1)
  })

  test("does nothing for text-only paste or while loading", () => {
    let prevented = false
    const uploaded: File[][] = []

    expect(
      handleClipboardImagePaste({
        clipboardData: {
          items: [
            { kind: "string", type: "text/plain", getAsFile: () => null },
          ],
          getData: () => "hello",
        },
        preventDefault: () => {
          prevented = true
        },
        isLoading: false,
        onImageFiles: (files) => uploaded.push(files),
      }),
    ).toBe(false)

    const png = makeImageFile("clip.png", "image/png")
    expect(
      handleClipboardImagePaste({
        clipboardData: {
          items: [{ kind: "file", type: "image/png", getAsFile: () => png }],
          getData: () => "",
        },
        preventDefault: () => {
          prevented = true
        },
        isLoading: true,
        onImageFiles: (files) => uploaded.push(files),
      }),
    ).toBe(false)

    expect(prevented).toBe(false)
    expect(uploaded).toHaveLength(0)
  })
})
