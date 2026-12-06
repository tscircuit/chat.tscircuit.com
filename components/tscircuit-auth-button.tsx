"use client"

import { Button } from "@/components/ui/button"
import { useTscircuitRegistryUrl } from "@/hooks/use-tscircuit-registry-url"
import {
  buildPostLoginRedirectCookieString,
  sanitizeNextPath,
} from "@/lib/auth-redirect"
import Image from "next/image"
import { useState } from "react"

const getNextUrl = () => {
  if (typeof window === "undefined") return ""
  return `${window.location.origin}/api/auth/callback`
}

export function TscircuitAuthButton() {
  const [isLoading, setIsLoading] = useState(false)
  const apiUrl = useTscircuitRegistryUrl()

  const handleLogin = () => {
    setIsLoading(true)

    try {
      const params = new URLSearchParams(window.location.search)
      const nextParam = sanitizeNextPath(params.get("next"))
      if (nextParam !== "/") {
        document.cookie = buildPostLoginRedirectCookieString(nextParam)
      }

      const callbackUrl = getNextUrl()
      const authUrl = `${apiUrl}/internal/oauth/github/authorize?next=${encodeURIComponent(callbackUrl)}`
      window.location.href = authUrl
    } catch (error) {
      console.error("GitHub login error:", error)
      setIsLoading(false)
    }
  }

  return (
    <Button
      variant="outline"
      className="w-full flex gap-2 items-center justify-center"
      onClick={handleLogin}
      disabled={isLoading}
    >
      {isLoading ? "Redirecting..." : "Sign in with tscircuit"}
      <Image src="/assets/ts.svg" alt="tscircuit logo" width={20} height={20} />
    </Button>
  )
}
