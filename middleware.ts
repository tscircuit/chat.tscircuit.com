import type { SessionData } from "@/app/(auth)/auth-store"
import {
  POST_LOGIN_REDIRECT_COOKIE,
  POST_LOGIN_REDIRECT_MAX_AGE_SECONDS,
  buildLoginRedirectUrl,
  getRequestedNextPath,
} from "@/lib/auth-redirect"
import * as jose from "jose"
import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

function createLoginRedirectResponse(
  request: NextRequest,
  clearSessionCookie = false,
) {
  const response = NextResponse.redirect(buildLoginRedirectUrl(request.nextUrl))
  const nextPath = getRequestedNextPath(request.nextUrl)
  if (nextPath) {
    response.cookies.set({
      name: POST_LOGIN_REDIRECT_COOKIE,
      value: encodeURIComponent(nextPath),
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: POST_LOGIN_REDIRECT_MAX_AGE_SECONDS,
      path: "/",
    })
  }
  if (clearSessionCookie) {
    response.cookies.delete("session_token")
  }
  return response
}

// This middleware runs on every request
export function middleware(request: NextRequest) {
  // Get the pathname from the URL
  const { pathname } = request.nextUrl

  // Allow public routes to bypass authentication checks
  if (pathname.startsWith("/login") || pathname.startsWith("/_next")) {
    return NextResponse.next()
  }

  // Check for session token in cookies
  const sessionToken = request.cookies.get("session_token")?.value

  // Check for session token in URL query parameter (for OAuth redirects)
  const url = request.nextUrl.clone()
  const urlSessionToken = url.searchParams.get("session_token")

  // If token is in URL, verify it and set a cookie
  if (urlSessionToken) {
    try {
      const decoded = jose.decodeJwt<SessionData>(urlSessionToken)

      // Check if token is valid
      if (decoded && decoded.exp * 1000 > Date.now()) {
        // Clean the URL by removing the session_token parameter
        url.searchParams.delete("session_token")

        // Create a new response with the cleaned URL
        const response = NextResponse.redirect(url)

        // Set the token in a cookie
        response.cookies.set({
          name: "session_token",
          value: urlSessionToken,
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          maxAge: 60 * 60 * 24 * 7, // 1 week
          path: "/",
        })

        return response
      }
    } catch (error) {
      // Invalid token in URL
      console.error("Invalid session token in URL:", error)
    }
  }

  if (pathname.startsWith("/api/")) {
    // Allow public read access to documents for shared chats
    if (pathname.startsWith("/api/document") && request.method === "GET") {
      return NextResponse.next()
    }

    if (!sessionToken) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    try {
      const decoded = jose.decodeJwt<SessionData>(sessionToken)

      // Check if token is expired
      if (decoded.exp * 1000 < Date.now()) {
        return NextResponse.json({ error: "Token expired" }, { status: 401 })
      }

      // Valid token for API routes, continue
      return NextResponse.next()
    } catch (error) {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 })
    }
  }

  // For non-API routes, redirect to login if no valid token
  if (!sessionToken) {
    return createLoginRedirectResponse(request)
  }

  try {
    const decoded = jose.decodeJwt<SessionData>(sessionToken)

    // Check if token is expired
    if (decoded.exp * 1000 < Date.now()) {
      // Token expired, redirect to login
      return createLoginRedirectResponse(request, true)
    }

    // Valid token, let the request proceed
    return NextResponse.next()
  } catch (error) {
    // Invalid token, redirect to login
    console.error("Invalid session token:", error)
    return createLoginRedirectResponse(request, true)
  }
}

// Configure which paths the middleware runs on
export const config = {
  matcher: ["/", "/:id", "/api/:path*", "/login"],
}
