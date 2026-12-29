// Loopback event stream only. Reconnecting a display never polls UptimeRobot.
const heartbeatMs = 5_000
export const viewerTiming = {
  heartbeatMs,
  // Two missing heartbeats plus jitter. Leave time to render the warning on
  // a slower device before the 15 second display deadline.
  silenceMs: 2 * heartbeatMs + 2_000,
  snapshotTimeoutMs: heartbeatMs + 1_000,
  checkMs: 500,
} as const
