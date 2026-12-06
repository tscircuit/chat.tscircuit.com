export const POST_LOGIN_REDIRECT_COOKIE = "post_login_redirect"
export const POST_LOGIN_REDIRECT_MAX_AGE_SECONDS = 60 * 10

/**
 * Validates a post-login redirect target so only safe, same-origin relative
 * paths (starting with `/` and not `//`, `/\`, or `/login`) are allowed.
 */
export function sanitizeNextPath(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return "/"
  const trimmed = raw.trim()
  if (!trimmed.startsWith("/")) return "/"
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return "/"

  try {
    const parsed = new URL(trimmed, "http://localhost")
    if (parsed.origin !== "http://localhost") return "/"
    if (
      parsed.pathname === "/login" ||
      parsed.pathname.startsWith("/login/") ||
      parsed.pathname.startsWith("/api/auth/")
    ) {
      return "/"
    }
    parsed.searchParams.delete("session_token")
    const search = parsed.searchParams.toString()
    return search ? `${parsed.pathname}?${search}` : parsed.pathname
  } catch {
    return "/"
  }
}

export function getRequestedNextPath(
  url: { toString(): string } | string,
): string | null {
  const clone = new URL(typeof url === "string" ? url : url.toString())
  clone.searchParams.delete("session_token")
  const candidate = `${clone.pathname}${clone.search}`
  const sanitized = sanitizeNextPath(candidate)
  if (sanitized === "/") {
    return null
  }
  return sanitized
}

export function buildLoginRedirectUrl(
  requestUrl: { toString(): string } | string,
): URL {
  const parsed = new URL(
    typeof requestUrl === "string" ? requestUrl : requestUrl.toString(),
  )
  const loginUrl = new URL("/login", parsed.origin)
  const nextPath = getRequestedNextPath(parsed)
  if (nextPath) {
    loginUrl.searchParams.set("next", nextPath)
  }
  return loginUrl
}

export function decodePostLoginRedirectCookie(
  cookieValue: string | null | undefined,
): string | null {
  if (!cookieValue) return null
  try {
    return decodeURIComponent(cookieValue)
  } catch {
    return cookieValue
  }
}

export function resolvePostLoginRedirect({
  nextParam,
  cookieValue,
}: {
  nextParam?: string | null
  cookieValue?: string | null
}): string {
  if (nextParam) {
    const fromParam = sanitizeNextPath(nextParam)
    if (fromParam !== "/") return fromParam
  }
  const decodedCookie = decodePostLoginRedirectCookie(cookieValue)
  if (decodedCookie) {
    return sanitizeNextPath(decodedCookie)
  }
  return "/"
}

export function readCookieFromHeader(
  cookieHeader: string,
  cookieName: string,
): string | null {
  if (!cookieHeader) return null
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim()
    if (trimmed.startsWith(`${cookieName}=`)) {
      return trimmed.slice(cookieName.length + 1)
    }
  }
  return null
}

export function buildPostLoginRedirectCookieString(nextPath: string): string {
  const safe = sanitizeNextPath(nextPath)
  return `${POST_LOGIN_REDIRECT_COOKIE}=${encodeURIComponent(safe)}; path=/; max-age=${POST_LOGIN_REDIRECT_MAX_AGE_SECONDS}; SameSite=Lax`
}

export function clearPostLoginRedirectCookieString(): string {
  return `${POST_LOGIN_REDIRECT_COOKIE}=; path=/; max-age=0; SameSite=Lax`
}

export function stripSearchParamsPreservingRest(
  pathname: string,
  search: string,
  keysToRemove: string[],
): string {
  const params = new URLSearchParams(search)
  for (const key of keysToRemove) {
    params.delete(key)
  }
  const remaining = params.toString()
  return remaining ? `${pathname}?${remaining}` : pathname
}

export function extractInitialChatMessage(
  raw: string | string[] | undefined,
): string | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}
