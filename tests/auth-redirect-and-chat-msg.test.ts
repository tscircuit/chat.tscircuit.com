import assert from "node:assert/strict"
import test from "node:test"
import {
  POST_LOGIN_REDIRECT_COOKIE,
  buildLoginRedirectUrl,
  buildPostLoginRedirectCookieString,
  extractInitialChatMessage,
  readCookieFromHeader,
  resolvePostLoginRedirect,
  sanitizeNextPath,
  stripSearchParamsPreservingRest,
} from "@/lib/auth-redirect"
import { middleware } from "@/middleware"
import * as jose from "jose"
import { NextRequest } from "next/server"

async function createTestJwt(expOffsetSeconds: number): Promise<string> {
  const secret = new TextEncoder().encode("test-secret")
  return await new jose.SignJWT({
    id: "user-1",
    session_id: "sess-1",
    account_id: "acc-1",
    github_username: "octocat",
    email: "octocat@example.com",
    exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
  })
    .setProtectedHeader({ alg: "HS256" })
    .sign(secret)
}

test("sanitizeNextPath allows relative app routes and rejects open-redirect vectors", () => {
  assert.equal(
    sanitizeNextPath("/new?chat_msg=Build+a+555+timer"),
    "/new?chat_msg=Build+a+555+timer",
  )
  assert.equal(sanitizeNextPath("/?chat_msg=hello"), "/?chat_msg=hello")
  assert.equal(
    sanitizeNextPath("/new?chat_msg=hi&session_token=secret"),
    "/new?chat_msg=hi",
  )

  // Reject external origins, protocol-relative URLs, and auth loop routes
  assert.equal(sanitizeNextPath("https://evil.example/phish"), "/")
  assert.equal(sanitizeNextPath("//evil.example/phish"), "/")
  assert.equal(sanitizeNextPath("/\\evil.example/phish"), "/")
  assert.equal(sanitizeNextPath("javascript:alert(1)"), "/")
  assert.equal(sanitizeNextPath("/login?next=/new"), "/")
  assert.equal(sanitizeNextPath("/api/auth/callback"), "/")
  assert.equal(sanitizeNextPath(""), "/")
  assert.equal(sanitizeNextPath(null), "/")
})

test("buildLoginRedirectUrl attaches ?next= only for non-root destinations", () => {
  assert.equal(
    buildLoginRedirectUrl("https://chat.tscircuit.com/").toString(),
    "https://chat.tscircuit.com/login",
  )
  assert.equal(
    buildLoginRedirectUrl(
      "https://chat.tscircuit.com/new?chat_msg=Create%20an%20LDO%20board",
    ).toString(),
    "https://chat.tscircuit.com/login?next=%2Fnew%3Fchat_msg%3DCreate%2Ban%2BLDO%2Bboard",
  )
})

test("resolvePostLoginRedirect prioritizes valid nextParam and falls back to encoded cookie", () => {
  const cookieHeader = buildPostLoginRedirectCookieString(
    "/new?chat_msg=Design+an+LED+matrix",
  )
  const rawCookie = readCookieFromHeader(
    cookieHeader,
    POST_LOGIN_REDIRECT_COOKIE,
  )

  assert.equal(
    resolvePostLoginRedirect({ cookieValue: rawCookie }),
    "/new?chat_msg=Design+an+LED+matrix",
  )
  assert.equal(
    resolvePostLoginRedirect({
      nextParam: "//evil.example",
      cookieValue: rawCookie,
    }),
    "/new?chat_msg=Design+an+LED+matrix",
  )
  assert.equal(
    resolvePostLoginRedirect({
      nextParam: "/?chat_msg=Direct+query",
      cookieValue: rawCookie,
    }),
    "/?chat_msg=Direct+query",
  )
})

test("stripSearchParamsPreservingRest removes only targeted params", () => {
  assert.equal(
    stripSearchParamsPreservingRest(
      "/login",
      "?error=invalid_token&next=%2Fnew%3Fchat_msg%3Dhi",
      ["error"],
    ),
    "/login?next=%2Fnew%3Fchat_msg%3Dhi",
  )
  assert.equal(
    stripSearchParamsPreservingRest(
      "/new",
      "?chat_msg=blink+led&session_token=abc",
      ["session_token"],
    ),
    "/new?chat_msg=blink+led",
  )
})

test("extractInitialChatMessage trims non-empty strings and ignores blank values", () => {
  assert.equal(
    extractInitialChatMessage("  Create a 555 timer  "),
    "Create a 555 timer",
  )
  assert.equal(
    extractInitialChatMessage(["First prompt", "Second"]),
    "First prompt",
  )
  assert.equal(extractInitialChatMessage("   "), undefined)
  assert.equal(extractInitialChatMessage(undefined), undefined)
})

test("middleware preserves /new?chat_msg=... across unauthenticated, expired, and token-handoff requests", async () => {
  // 1. Unauthenticated visitor redirected to /login?next=... with post_login_redirect cookie
  const unauthReq = new NextRequest(
    "https://chat.tscircuit.com/new?chat_msg=Design+an+LED+matrix",
  )
  const unauthRes = middleware(unauthReq)
  assert.equal(
    unauthRes.headers.get("location"),
    "https://chat.tscircuit.com/login?next=%2Fnew%3Fchat_msg%3DDesign%2Ban%2BLED%2Bmatrix",
  )
  assert.equal(
    decodeURIComponent(
      unauthRes.cookies.get(POST_LOGIN_REDIRECT_COOKIE)?.value ?? "",
    ),
    "/new?chat_msg=Design+an+LED+matrix",
  )

  // 2. Visitor with expired session_token cookie gets session_token cleared + destination preserved
  const expiredToken = await createTestJwt(-60)
  const expiredReq = new NextRequest(
    "https://chat.tscircuit.com/new?chat_msg=Design+an+LED+matrix",
    {
      headers: { cookie: `session_token=${expiredToken}` },
    },
  )
  const expiredRes = middleware(expiredReq)
  assert.equal(
    expiredRes.headers.get("location"),
    "https://chat.tscircuit.com/login?next=%2Fnew%3Fchat_msg%3DDesign%2Ban%2BLED%2Bmatrix",
  )

  // 3. Direct session_token handoff in URL keeps chat_msg while stripping session_token
  const validToken = await createTestJwt(3600)
  const handoffReq = new NextRequest(
    `https://chat.tscircuit.com/new?chat_msg=Design+an+LED+matrix&session_token=${validToken}`,
  )
  const handoffRes = middleware(handoffReq)
  assert.equal(
    handoffRes.headers.get("location"),
    "https://chat.tscircuit.com/new?chat_msg=Design+an+LED+matrix",
  )
  assert.equal(handoffRes.cookies.get("session_token")?.value, validToken)

  // 4. Authenticated visitor proceeds directly to /new?chat_msg=...
  const authedReq = new NextRequest(
    "https://chat.tscircuit.com/new?chat_msg=Design+an+LED+matrix",
    {
      headers: { cookie: `session_token=${validToken}` },
    },
  )
  const authedRes = middleware(authedReq)
  assert.equal(authedRes.headers.get("x-middleware-next"), "1")
})
