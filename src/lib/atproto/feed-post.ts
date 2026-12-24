import { Agent, AppBskyFeedPost } from '@atproto/api';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import { feedPost } from '../copy';
import { canPostToFeed } from './consent';
import { fitString, graphemeLength, utf8Length } from './lex-string';

/** `app.bsky.feed.post#text`: 300 graphemes, 3000 bytes. */
export const POST_MAX_GRAPHEMES = 300;
export const POST_MAX_BYTES = 3000;

/**
 * A post: `text`, then `url` as a link. The text is cut to fit Bluesky's 300
 * graphemes with the link, never the link itself.
 */
export function feedPostRecord(text: string, url: string, now: Date = new Date()) {
  const body = fitString(
    text,
    POST_MAX_BYTES - utf8Length(url) - 1,
    POST_MAX_GRAPHEMES - graphemeLength(url) - 1
  ).trimEnd();
  const prefix = `${body} `;
  return {
    $type: 'app.bsky.feed.post',
    text: `${prefix}${url}`,
    facets: [
      {
        index: {
          byteStart: utf8Length(prefix),
          byteEnd: utf8Length(prefix + url),
        },
        features: [{ $type: 'app.bsky.richtext.facet#link', uri: url }],
      },
    ],
    createdAt: now.toISOString(),
  };
}

/** Write a post to the member's own feed: every post Cotidal makes goes through here. */
export async function createFeedPost(session: OAuthSession, record: Record<string, unknown>): Promise<{ uri: string; cid: string }> {
  if (!(await canPostToFeed(session, { photo: 'embed' in record }))) throw new Error('Bluesky posting permission was not granted');
  const validation = AppBskyFeedPost.validateRecord(record);
  if (!validation.success) throw validation.error;
  const response = await new Agent(session).com.atproto.repo.createRecord({
    repo: session.did,
    collection: 'app.bsky.feed.post',
    record,
  });
  return { uri: response.data.uri, cid: response.data.cid };
}

/** A post on the member's own feed: words, then a link. */
export const postToFeed = (session: OAuthSession, text: string, url: string) => createFeedPost(session, feedPostRecord(text, url));

/** The palate, shared from the menu: where it lands and the top drink, linking `mapUrl`. */
export async function shareToFeed(
  session: OAuthSession,
  topDrink: string,
  quadrant: string,
  mapUrl: string
): Promise<{ uri: string; cid: string }> {
  return postToFeed(session, feedPost.palate(quadrant, topDrink), mapUrl);
}
