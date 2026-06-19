/**
 * Lightweight funnel analytics for measuring activation rate.
 *
 * Events tracked:
 *   - user_registered
 *   - agent_created     { hasUrl, sourceCount }
 *   - source_processed  { status, type, durationMs }
 *   - chat_message_sent
 *   - embed_code_copied
 *
 * In development: logs to console.
 * In production: logs to console (pluggable — swap for Mixpanel/PostHog later).
 */

export type EventName =
  | 'user_registered'
  | 'agent_created'
  | 'source_processed'
  | 'chat_message_sent'
  | 'embed_code_copied'

export interface EventProperties {
  [key: string]: string | number | boolean | undefined
}

export function track(event: EventName, properties?: EventProperties): void {
  const isDev = process.env.NODE_ENV !== 'production'

  const payload = {
    event,
    timestamp: new Date().toISOString(),
    ...(properties && { properties }),
  }

  if (isDev) {
    console.log(`[Analytics] ${event}`, properties ?? '')
  } else {
    // Production: structured log for future ingestion
    console.log(JSON.stringify(payload))
  }
}
