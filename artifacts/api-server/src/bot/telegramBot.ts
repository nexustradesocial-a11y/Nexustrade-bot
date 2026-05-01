import TelegramBot from "node-telegram-bot-api";
import OpenAI from "openai";
import cron from "node-cron";
import { logger } from "../lib/logger";
import { NEXUS_TRADE_SYSTEM_PROMPT, DAILY_MESSAGES } from "./knowledge";

const token = process.env.TELEGRAM_BOT_TOKEN;
const openaiBaseUrl = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
const openaiApiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;

if (!token) {
  throw new Error("TELEGRAM_BOT_TOKEN is required");
}

const bot = new TelegramBot(token, { polling: true });

const openai = new OpenAI({
  baseURL: openaiBaseUrl,
  apiKey: openaiApiKey,
});

// In-memory store for conversation history per chat
const conversationHistory = new Map<
  number,
  { role: "user" | "assistant"; content: string }[]
>();

// Target groups to send daily broadcasts to (can be chat IDs or @usernames)
const broadcastTargets: (string | number)[] = [
  // Add your target group IDs or @usernames here
  // Example: -1001234567890 or "@mygroup"
  // These will be populated by the /addgroup command
];

// Persistent broadcast targets loaded from env
if (process.env.BROADCAST_TARGETS) {
  try {
    const targets = JSON.parse(process.env.BROADCAST_TARGETS);
    broadcastTargets.push(...targets);
  } catch {
    logger.warn("Failed to parse BROADCAST_TARGETS env var");
  }
}

function getConversationHistory(chatId: number) {
  if (!conversationHistory.has(chatId)) {
    conversationHistory.set(chatId, []);
  }
  return conversationHistory.get(chatId)!;
}

async function getAIResponse(chatId: number, userMessage: string): Promise<string> {
  const history = getConversationHistory(chatId);

  history.push({ role: "user", content: userMessage });

  // Keep history to last 20 messages to avoid token overflow
  if (history.length > 20) {
    history.splice(0, history.length - 20);
  }

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-5-mini",
      max_completion_tokens: 1024,
      messages: [
        { role: "system", content: NEXUS_TRADE_SYSTEM_PROMPT },
        ...history,
      ],
    });

    const reply = response.choices[0]?.message?.content ?? "Sorry, I couldn't generate a response. Please try again.";
    history.push({ role: "assistant", content: reply });
    return reply;
  } catch (err) {
    logger.error({ err }, "OpenAI request failed");
    return "⚡ I'm having a moment — please try again shortly! For urgent queries, visit https://t.me/nexustrade100x";
  }
}

// Send a text message to a chat
async function sendToChat(chatId: string | number, text: string) {
  try {
    await bot.sendMessage(chatId, text, { parse_mode: "Markdown" });
    logger.info({ chatId }, "Broadcast message sent");
  } catch (err) {
    logger.error({ err, chatId }, "Failed to send broadcast message");
  }
}

// Send a photo with optional caption
async function sendPhotoToChat(
  chatId: string | number,
  photoUrl: string,
  caption?: string
) {
  try {
    await bot.sendPhoto(chatId, photoUrl, {
      caption,
      parse_mode: "Markdown",
    });
    logger.info({ chatId }, "Broadcast photo sent");
  } catch (err) {
    logger.error({ err, chatId }, "Failed to send broadcast photo");
  }
}

// Send a video with optional caption
async function sendVideoToChat(
  chatId: string | number,
  videoUrl: string,
  caption?: string
) {
  try {
    await bot.sendVideo(chatId, videoUrl, {
      caption,
      parse_mode: "Markdown",
    });
    logger.info({ chatId }, "Broadcast video sent");
  } catch (err) {
    logger.error({ err, chatId }, "Failed to send broadcast video");
  }
}

// Broadcast to all target groups
async function broadcastToAllGroups(
  text: string,
  mediaUrl?: string,
  mediaType?: "photo" | "video"
) {
  if (broadcastTargets.length === 0) {
    logger.info("No broadcast targets configured");
    return;
  }

  for (const target of broadcastTargets) {
    if (mediaUrl && mediaType === "photo") {
      await sendPhotoToChat(target, mediaUrl, text);
    } else if (mediaUrl && mediaType === "video") {
      await sendVideoToChat(target, mediaUrl, text);
    } else {
      await sendToChat(target, text);
    }
  }
}

// Daily message rotation index
let dailyMessageIndex = 0;

function scheduleDailyBroadcast() {
  // Send a daily message every day at 10:00 AM UTC
  cron.schedule("0 10 * * *", async () => {
    const message = DAILY_MESSAGES[dailyMessageIndex % DAILY_MESSAGES.length];
    dailyMessageIndex++;
    logger.info({ title: message.title }, "Sending scheduled daily broadcast");
    await broadcastToAllGroups(message.text);
  });

  // Also send a second daily message at 6:00 PM UTC
  cron.schedule("0 18 * * *", async () => {
    const message = DAILY_MESSAGES[dailyMessageIndex % DAILY_MESSAGES.length];
    dailyMessageIndex++;
    logger.info({ title: message.title }, "Sending scheduled evening broadcast");
    await broadcastToAllGroups(message.text);
  });

  logger.info("Daily broadcast scheduler started (10:00 AM & 6:00 PM UTC)");
}

// /start command
bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;
  const firstName = msg.from?.first_name ?? "there";
  await bot.sendMessage(
    chatId,
    `🤖⚡ *Welcome to Nexus Trade Bot, ${firstName}!*\n\nI'm your 24/7 autonomous trading assistant. Ask me anything about:\n\n• How Nexus Trade works\n• Subscription plans\n• Deposits & withdrawals\n• Signal engine & strategies\n• Risk management\n\nJust send me your question and I'll answer instantly!\n\n📲 Official Links:\n🔗 Telegram: https://t.me/nexustrade100x\n🐦 X: https://x.com/NexusTrade100x\n🎵 TikTok: https://www.tiktok.com/@nexus.trade4`,
    { parse_mode: "Markdown" }
  );
});

// /help command
bot.onText(/\/help/, async (msg) => {
  const chatId = msg.chat.id;
  await bot.sendMessage(
    chatId,
    `📋 *Nexus Trade Bot — Commands*\n\n/start — Welcome message\n/help — Show this menu\n/plans — View subscription plans\n/links — Official Nexus Trade links\n/about — About Nexus Trade\n\n💬 Or just ask me any question in plain text!`,
    { parse_mode: "Markdown" }
  );
});

// /plans command
bot.onText(/\/plans/, async (msg) => {
  const chatId = msg.chat.id;
  await bot.sendMessage(
    chatId,
    `📊 *NEXUS TRADE — SUBSCRIPTION PLANS*\n\n⚡ *Starter* — 0.05 SOL/month\n🔥 *Pro* — 0.20 SOL/month\n👑 *Elite* — 0.50 SOL/month\n\nUpgrade anytime. No lock-in. Just results.\n\nLock your tier before launch 🚀\n🔗 https://t.me/nexustrade100x`,
    { parse_mode: "Markdown" }
  );
});

// /links command
bot.onText(/\/links/, async (msg) => {
  const chatId = msg.chat.id;
  await bot.sendMessage(
    chatId,
    `🌐 *Official Nexus Trade Links*\n\n📲 Telegram: https://t.me/nexustrade100x\n🐦 X (Twitter): https://x.com/NexusTrade100x\n🎵 TikTok: https://www.tiktok.com/@nexus.trade4\n\nFollow us everywhere to stay ahead! 🚀`,
    { parse_mode: "Markdown" }
  );
});

// /about command
bot.onText(/\/about/, async (msg) => {
  const chatId = msg.chat.id;
  await bot.sendMessage(
    chatId,
    `🤖 *About Nexus Trade*\n\nNexus Trade is a 24/7 autonomous Solana trading bot. Set it, fund it, and let it trade while you sleep.\n\n✅ Runs on Solana mainnet\n✅ EMA, RSI & volume signal engine\n✅ Dedicated wallet per user\n✅ 0.25% fee on profitable trades only\n✅ Customizable stop loss & take profit\n✅ Launch coming very soon!\n\n🚀 Be early. Be first.`,
    { parse_mode: "Markdown" }
  );
});

// Admin: /addgroup — add a group to broadcast targets
bot.onText(/\/addgroup (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const groupId = match?.[1]?.trim();
  if (!groupId) {
    await bot.sendMessage(chatId, "Usage: /addgroup <group_id_or_@username>");
    return;
  }
  const target = isNaN(Number(groupId)) ? groupId : Number(groupId);
  if (!broadcastTargets.includes(target)) {
    broadcastTargets.push(target);
    await bot.sendMessage(chatId, `✅ Group \`${groupId}\` added to broadcast targets.\n\nTotal targets: ${broadcastTargets.length}`, { parse_mode: "Markdown" });
    logger.info({ target }, "Broadcast target added");
  } else {
    await bot.sendMessage(chatId, `⚠️ Group \`${groupId}\` is already in the broadcast list.`, { parse_mode: "Markdown" });
  }
});

// Admin: /listgroups — list all broadcast targets
bot.onText(/\/listgroups/, async (msg) => {
  const chatId = msg.chat.id;
  if (broadcastTargets.length === 0) {
    await bot.sendMessage(chatId, "No broadcast targets configured yet.\n\nUse /addgroup <group_id> to add one.");
    return;
  }
  const list = broadcastTargets.map((t, i) => `${i + 1}. \`${t}\``).join("\n");
  await bot.sendMessage(chatId, `📋 *Broadcast Targets (${broadcastTargets.length}):*\n\n${list}`, { parse_mode: "Markdown" });
});

// Admin: /broadcast — manually trigger a broadcast
bot.onText(/\/broadcast (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const text = match?.[1]?.trim();
  if (!text) {
    await bot.sendMessage(chatId, "Usage: /broadcast <your message>");
    return;
  }
  if (broadcastTargets.length === 0) {
    await bot.sendMessage(chatId, "⚠️ No broadcast targets set. Use /addgroup first.");
    return;
  }
  await bot.sendMessage(chatId, `📣 Sending broadcast to ${broadcastTargets.length} group(s)...`);
  await broadcastToAllGroups(text);
  await bot.sendMessage(chatId, "✅ Broadcast sent!");
});

// Admin: /sendphoto — broadcast a photo with caption
bot.onText(/\/sendphoto (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const parts = match?.[1]?.trim().split(" ");
  const photoUrl = parts?.[0];
  const caption = parts?.slice(1).join(" ");

  if (!photoUrl) {
    await bot.sendMessage(chatId, "Usage: /sendphoto <image_url> <optional caption>");
    return;
  }
  if (broadcastTargets.length === 0) {
    await bot.sendMessage(chatId, "⚠️ No broadcast targets set. Use /addgroup first.");
    return;
  }
  await bot.sendMessage(chatId, `📸 Sending photo to ${broadcastTargets.length} group(s)...`);
  await broadcastToAllGroups(caption ?? "", photoUrl, "photo");
  await bot.sendMessage(chatId, "✅ Photo broadcast sent!");
});

// Admin: /sendvideo — broadcast a video with caption
bot.onText(/\/sendvideo (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const parts = match?.[1]?.trim().split(" ");
  const videoUrl = parts?.[0];
  const caption = parts?.slice(1).join(" ");

  if (!videoUrl) {
    await bot.sendMessage(chatId, "Usage: /sendvideo <video_url> <optional caption>");
    return;
  }
  if (broadcastTargets.length === 0) {
    await bot.sendMessage(chatId, "⚠️ No broadcast targets set. Use /addgroup first.");
    return;
  }
  await bot.sendMessage(chatId, `🎬 Sending video to ${broadcastTargets.length} group(s)...`);
  await broadcastToAllGroups(caption ?? "", videoUrl, "video");
  await bot.sendMessage(chatId, "✅ Video broadcast sent!");
});

// Handle all other text messages with AI
bot.on("message", async (msg) => {
  if (!msg.text) return;
  if (msg.text.startsWith("/")) return;

  const chatId = msg.chat.id;

  // Show typing indicator
  await bot.sendChatAction(chatId, "typing");

  const response = await getAIResponse(chatId, msg.text);

  await bot.sendMessage(chatId, response, {
    parse_mode: "Markdown",
    reply_to_message_id: msg.message_id,
  });
});

bot.on("polling_error", (err) => {
  logger.error({ err }, "Telegram polling error");
});

export function startBot() {
  scheduleDailyBroadcast();
  logger.info("Nexus Trade Telegram bot started");
}

export { bot, broadcastToAllGroups, sendPhotoToChat, sendVideoToChat };
