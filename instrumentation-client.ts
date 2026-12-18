import * as Sentry from "@sentry/browser";

// GlitchTip speaks the Sentry protocol. No DSN (e.g. in tests) means reporting is off.
if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    release: process.env.NEXT_PUBLIC_RELEASE,
  });
}
