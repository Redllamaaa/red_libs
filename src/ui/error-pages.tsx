"use client";

import Link from "next/link";

import { Button } from "./button";

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main id="main" className="flex min-h-svh items-center justify-center p-6 sm:p-10">
      <div className="w-full max-w-md border-l-4 border-primary pl-6 sm:pl-8">
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {children}
      </div>
    </main>
  );
}

const HOME = <Button variant="outline" size="lg" nativeButton={false} render={<Link href="/" />}>Go to home</Button>;

/** Body for app/error.tsx: `<ErrorPage error={error} retry={retry} />`. */
export function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <Shell title="Something went wrong">
      <p className="mt-3 text-sm/relaxed text-muted-foreground">
        This page failed to load. Try again. If it keeps happening, include the reference below when you report it.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button size="lg" onClick={() => retry()}>Try again</Button>
        {HOME}
      </div>
      {error.digest && (
        <p className="mt-8 border-t pt-3 text-xs text-muted-foreground">
          Reference <code className="font-mono text-foreground select-all">{error.digest}</code>
        </p>
      )}
    </Shell>
  );
}

/** Body for app/not-found.tsx. */
export function NotFoundPage() {
  return (
    <Shell title="This page doesn't exist">
      <p className="mt-3 text-sm/relaxed text-muted-foreground">
        The link may be old or mistyped. Check the address, or head back to the start.
      </p>
      <div className="mt-6">{HOME}</div>
    </Shell>
  );
}

/** Body for app/forbidden.tsx: signed in, but without access to this page. */
export function ForbiddenPage() {
  return (
    <Shell title="You don't have access">
      <p className="mt-3 text-sm/relaxed text-muted-foreground">
        Your account can&apos;t open this page. If you think it should, ask Redllamaaa for access.
      </p>
      <div className="mt-6">{HOME}</div>
    </Shell>
  );
}
