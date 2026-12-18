import * as Sentry from "@sentry/browser";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

// GlitchTip speaks the Sentry protocol. No DSN (e.g. in tests) means reporting is off.
if (dsn) {
  const { origin, username: key, pathname: projectId } = new URL(dsn);
  Sentry.init({
    dsn,
    release: process.env.NEXT_PUBLIC_RELEASE,
    // Ad blockers drop the default ".../envelope/?sentry_key=" URL; GlitchTip also accepts glitchtip_key.
    tunnel: `${origin}/api${projectId}/envelope/?glitchtip_key=${key}`,
  });
}
