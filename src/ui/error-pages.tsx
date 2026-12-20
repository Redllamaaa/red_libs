"use client";

import Link from "next/link";

import { Button } from "./button";

const MAIN = "flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center";

/** Body for app/error.tsx: `<ErrorPage error={error} retry={retry} />`. */
export function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className={MAIN}>
      <h1 className="text-lg font-medium">Something went wrong</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        {error.digest ? `Reference: ${error.digest}` : "An unexpected error occurred."}
      </p>
      <Button onClick={() => retry()}>Try again</Button>
    </main>
  );
}

/** Body for app/not-found.tsx. */
export function NotFoundPage({ homeLabel = "Back home" }: { homeLabel?: string }) {
  return (
    <main className={MAIN}>
      <h1 className="text-lg font-medium">Page not found</h1>
      <Link href="/" className="text-sm underline underline-offset-4">
        {homeLabel}
      </Link>
    </main>
  );
}
