"use client";

import { cn } from "./ui/utils";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { signIn } from "next-auth/react";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { Button } from "./ui/button";
import { FloatingInput } from "./ui/floating-input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { Field, FieldGroup } from "./ui/field";
import { SITE_URLS } from "./sites";
import type { PublicUser } from "./types";
import { themeCookie } from "./prefs";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";

const WRONG_LOGIN =
  "The email address or password you entered is incorrect. Please check your credentials and try again.";

export function LoginForm({
  className,
  followLandingApp = false,
  ...props
}: React.ComponentProps<"div"> & {
  /** Send the user to the site they chose in settings ("After sign-in, go to"). */
  followLandingApp?: boolean;
}) {
  const router = useRouter();
  const { setTheme } = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileInstance>(null);

  const emailError =
    email.length > 0 && !email.includes("@")
      ? "Enter a valid email address."
      : undefined;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!captchaToken) {
      setError("Please complete the verification challenge.");
      return;
    }

    setLoading(true);

    try {
      const result = await signIn("credentials", {
        email,
        password,
        captchaToken,
        redirect: false,
      });

      if (result?.error) {
        setError(
          result.code === "rate_limited"
            ? "Too many login attempts. Please wait 15 minutes and try again."
            : result.code === "captcha_failed"
              ? "The \"are you human\" check didn't go through. Wait for it to finish again, then retry."
              : WRONG_LOGIN,
        );
        turnstileRef.current?.reset();
        setCaptchaToken(null);
        return;
      }

      // Also carries the saved theme to this site (ThemeSync reads the cookie).
      const me = (await fetch("/api/auth/me")
        .then((r) => r.json())
        .catch(() => null)) as { user: PublicUser | null } | null;
      if (me?.user?.theme) {
        document.cookie = themeCookie(me.user.theme, location.hostname);
        setTheme(me.user.theme);
      }
      // Shown in place of a page that needs a sign-in (unauthorized.tsx): load that page now.
      if (location.pathname !== "/login") {
        location.reload();
        return;
      }
      if (followLandingApp) {
        const app = me?.user?.landingApp;
        if (app && app !== "home") {
          window.location.href = SITE_URLS[app];
          return;
        }
      }

      router.push("/");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card className="border border-border/60 py-8 shadow-none ring-0">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold tracking-tight">Welcome back</CardTitle>
          <CardDescription>
            Login to your account to continue using Redllamaaa.uk
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit}>
            <FieldGroup>
              <Field>
                <FloatingInput
                  id="email"
                  label="Email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  required
                  className={cn(
                    emailError && "border-red-500 focus:border-red-500",
                  )}
                />
              </Field>
              <Field>
                <div className="flex items-center"></div>
                <div className="relative">
                  <FloatingInput
                    id="password"
                    label="Password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    required
                    className={cn("pr-16", error === WRONG_LOGIN && "border-red-500 focus:border-red-500")}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 rounded-lg px-4 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
                <a
                  href="https://redllamaaa.uk/forgot-password"
                  className="ml-auto text-sm underline-offset-4 hover:underline"
                >
                  Forgot your password?
                </a>
              </Field>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}

              <Field>
                <div className="flex justify-center">
                  <Turnstile
                    ref={turnstileRef}
                    siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY!}
                    onSuccess={(t) => setCaptchaToken(t)}
                    onExpire={() => setCaptchaToken(null)}
                    onError={() => setCaptchaToken(null)}
                  />
                </div>
              </Field>

              <Field>
                <Button
                  type="submit"
                  disabled={loading || !captchaToken}
                  className="h-10 rounded-lg text-sm font-semibold"
                >
                  {loading ? "Logging in..." : "Login"}
                </Button>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
