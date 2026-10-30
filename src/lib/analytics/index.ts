// S5. Product analytics. A no-op unless NEXT_PUBLIC_POSTHOG_KEY is set. Never pass answer text or facts.
'use client';
import type { PostHog } from 'posthog-js';

export type AnalyticsEvent =
  | 'room_created' | 'player_joined' | 'game_started' | 'round_completed' | 'game_completed'
  | 'share_clicked' | 'rematch_clicked' | 'pack_generated';

type Props = Record<string, string | number | boolean | null | undefined>;

let client: Promise<PostHog | null> | null = null;

function load(): Promise<PostHog | null> {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key || typeof window === 'undefined') return Promise.resolve(null);
  client ??= import('posthog-js')
    .then(({ default: posthog }) => {
      posthog.init(key, {
        api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com',
        autocapture: false,
        capture_pageview: true,
        persistence: 'localStorage',
      });
      return posthog;
    })
    .catch(() => null);
  return client;
}

export function track(event: AnalyticsEvent, props?: Props): void {
  void load().then((ph) => ph?.capture(event, props));
}

/** Where a join came from: ?ref= / utm_source, else "direct". */
export function joinRef(search: URLSearchParams): string {
  return search.get('ref') ?? search.get('utm_source') ?? 'direct';
}
