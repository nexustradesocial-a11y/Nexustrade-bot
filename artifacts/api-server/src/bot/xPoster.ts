import { TwitterApi } from "twitter-api-v2";
import { logger } from "../lib/logger";

const apiKey = process.env.X_API_KEY;
const apiSecret = process.env.X_API_SECRET;
const accessToken = process.env.X_ACCESS_TOKEN;
const accessTokenSecret = process.env.X_ACCESS_TOKEN_SECRET;

let client: TwitterApi | null = null;

if (apiKey && apiSecret && accessToken && accessTokenSecret) {
  client = new TwitterApi({
    appKey: apiKey,
    appSecret: apiSecret,
    accessToken,
    accessSecret: accessTokenSecret,
  });
  logger.info("X (Twitter) client initialised");
} else {
  logger.warn("X API credentials missing — X posting disabled");
}

// Strip Markdown formatting for X (no bold, no asterisks)
function stripMarkdown(text: string): string {
  return text
    .replace(/\*([^*]+)\*/g, "$1")   // remove bold *text*
    .replace(/_([^_]+)_/g, "$1")     // remove italic _text_
    .replace(/`([^`]+)`/g, "$1")     // remove code `text`
    .trim();
}

// X posts have a 280 character limit — truncate if needed
function truncateForX(text: string, maxLength = 275): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - 3) + "...";
}

export async function postToX(text: string): Promise<boolean> {
  if (!client) {
    logger.warn("X client not available — skipping X post");
    return false;
  }

  const cleanText = truncateForX(stripMarkdown(text));

  try {
    const rwClient = client.readWrite;
    const tweet = await rwClient.v2.tweet(cleanText);
    logger.info({ tweetId: tweet.data.id }, "Posted to X successfully");
    return true;
  } catch (err) {
    logger.error({ err }, "Failed to post to X");
    return false;
  }
}

export function isXEnabled(): boolean {
  return client !== null;
}
