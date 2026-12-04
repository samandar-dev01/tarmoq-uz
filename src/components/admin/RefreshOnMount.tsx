"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Asks the server for the page again once it is on screen. The browser's back button shows the page as it was left, and
 * the chat list would still say a chat just read has new messages.
 */
export function RefreshOnMount() {
  const router = useRouter();
  useEffect(() => router.refresh(), [router]);
  return null;
}
