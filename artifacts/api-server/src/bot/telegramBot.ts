import TelegramBot from "node-telegram-bot-api";
import OpenAI from "openai";
import cron from "node-cron";
import { logger } from "../lib/logger";
import { NEXUS_TRADE_SYSTEM_PROMPT, DAILY_MESSAGES } from "./knowledge";
import { postToX, isXEnabled } from "./xPoster";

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

// Target groups to send daily broadcasts to
const broadcastTargets: (string | number)[] = [
  "@solanashill",
  "@solanatokensnew",
  "@TrendingOnSolana",
  "@solanagemdegencall",
  "@SolanaMemeCryptoCoins",
  "@solanarocketschat",
  "@ShillSquadDefi",
  "@solana",
  "@chuckysdiscussion",
  "@orbosFreeShill",
  "@freecryptoshilling",
  "@safeanalyzershill",
  "@DEXTOOLSPUMPS",
  "@icospeaksnews",
  "@cryptoinnercircle",
  "@winslowslounge",
];

if (process.env.BROADCAST_TARGETS) {
  try {
    const targets = JSON.parse(process.env.BROADCAST_TARGETS);
    for (const t of targets) {
      if (!broadcastTargets.includes(t)) {
        broadcastTargets.push(t);
      }
    }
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

  if (history.length > 20) {
    history.splice(0, history.length - 20);
  }

  try {
    const response = await openai.chat.completions.create({
      model: process.env.AI_MODEL || "llama-3.3-70b-versatile",
      max_completion_tokens: 1024,
      messages: [
        { role: "system", content: NEXUS_TRADE_SYSTEM_PROMPT },
        ...history,
      ],
    });

    const reply =
      response.choices[0]?.message?.content ??
      "Sorry, I could not generate a response. Please try again.";
    history.push({ role: "assistant", content: reply });
    return reply;
  } catch (err) {
    logger.error({ err }, "OpenAI request failed");
    return "I am having a moment — please try again shortly! For urgent queries, visit https://t.me/nexustrade100x";
  }
}

interface BroadcastResult {
  target: string | number;
  success: boolean;
  error?: string;
}

async function sendToChat(chatId: string | number, text: string): Promise<BroadcastResult> {
  try {
    await bot.sendMessage(chatId, text, { parse_mode: "Markdown" });
    logger.info({ chatId }, "Broadcast message sent");
    return { target: chatId, success: true };
  } catch (err: any) {
    const error = err?.response?.body?.description ?? err?.message ?? "Unknown error";
    logger.error({ err, chatId }, "Failed to send broadcast message");
    return { target: chatId, success: false, error };
  }
}

async function sendPhotoToChat(
  chatId: string | number,
  photoUrl: string,
  caption?: string
): Promise<BroadcastResult> {
  try {
    await bot.sendPhoto(chatId, photoUrl, { caption, parse_mode: "Markdown" });
    logger.info({ chatId }, "Broadcast photo sent");
    return { target: chatId, success: true };
  } catch (err: any) {
    const error = err?.response?.body?.description ?? err?.message ?? "Unknown error";
    logger.error({ err, chatId }, "Failed to send broadcast photo");
    return { target: chatId, success: false, error };
  }
}

async function sendVideoToChat(
  chatId: string | number,
  videoUrl: string,
  caption?: string
): Promise<BroadcastResult> {
  try {
    await bot.sendVideo(chatId, videoUrl, { caption, parse_mode: "Markdown" });
    logger.info({ chatId }, "Broadcast video sent");
    return { target: chatId, success: true };
  } catch (err: any) {
    const error = err?.response?.body?.description ?? err?.message ?? "Unknown error";
    logger.error({ err, chatId }, "Failed to send broadcast video");
    return { target: chatId, success: false, error };
  }
}

async function broadcastToAllGroups(
  text: string,
  mediaUrl?: string,
  mediaType?: "photo" | "video",
  skipX = false
): Promise<BroadcastResult[]> {
  const results: BroadcastResult[] = [];

  // Post to Telegram groups
  for (const target of broadcastTargets) {
    let result: BroadcastResult;
    if (mediaUrl && mediaType === "photo") {
      result = await sendPhotoToChat(target, mediaUrl, text);
    } else if (mediaUrl && mediaType === "video") {
      result = await sendVideoToChat(target, mediaUrl, text);
    } else {
      result = await sendToChat(target, text);
    }
    results.push(result);
  }

  // Post to X
  if (!skipX && isXEnabled()) {
    const xSuccess = await postToX(text);
    results.push({ target: "X (@NexusTrade100x)", success: xSuccess });
  }

  return results;
}

function formatBroadcastSummary(results: BroadcastResult[]): string {
  const succeeded = results.filter((r) => r.success);
  const failed = results.filter((r) => !r.success);

  let summary = `\u{1F4CA} *Broadcast Summary*\n\n`;
  summary += `\u2705 Delivered: ${succeeded.length}\n`;
  summary += `\u274C Failed: ${failed.length}\n`;
  summary += `\u{1F4E8} Total: ${results.length}\n`;

  if (failed.length > 0) {
    summary += `\n*Failed targets (add the bot to these):*\n`;
    for (const f of failed) {
      summary += `\u2022 \`${f.target}\`\n`;
    }
    summary += `\n_Add the bot as an admin in each failed group and try again._`;
  }

  return summary;
}

let dailyMessageIndex = 0;

// Store admin chat ID for delivery reports (set when admin uses /start or /broadcast)
let adminChatId: number | null = null;

async function runScheduledBroadcast(label: string) {
  const message = DAILY_MESSAGES[dailyMessageIndex % DAILY_MESSAGES.length];
  dailyMessageIndex++;
  logger.info({ title: message.title, label }, "Sending scheduled broadcast");
  const results = await broadcastToAllGroups(message.text);
  const summary = formatBroadcastSummary(results);
  logger.info({ summary }, "Broadcast complete");
  if (adminChatId) {
    await bot.sendMessage(
      adminChatId,
      `\u23F0 *${label} auto-broadcast sent*\n_${message.title}_\n\n${summary}`,
      { parse_mode: "Markdown" }
    );
  }
}

function scheduleDailyBroadcast() {
  cron.schedule("0 10 * * *", () => runScheduledBroadcast("Morning"));
  cron.schedule("0 18 * * *", () => runScheduledBroadcast("Evening"));
  logger.info("Daily broadcast scheduler started (10:00 AM & 6:00 PM UTC)");
}

// ─── USER COMMANDS ────────────────────────────────────────────────────────────

bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;
  const firstName = msg.from?.first_name ?? "there";
  // Track admin for delivery reports
  if (!adminChatId) adminChatId = chatId;
  const text =
    `\u{1F916}\u26A1 *Welcome to Nexus Trade Bot, ${firstName}!*\n\n` +
    `I'm your 24/7 AI community assistant for *Nexus Trade* — the autonomous Solana trading bot powered by the *NEXUS ecosystem token*.\n\n` +
    `Ask me anything about:\n` +
    `\u2022 How the trading bot works\n` +
    `\u2022 The NEXUS token & ecosystem\n` +
    `\u2022 Subscription plans & pricing\n` +
    `\u2022 Deposits, withdrawals & wallets\n` +
    `\u2022 Signal engine & strategy settings\n` +
    `\u2022 Risk management & fees\n` +
    `\u2022 The live dashboard\n\n` +
    `Just type your question and I'll answer instantly! \u{1F4AC}\n\n` +
    `\u{1F4F2} *Official Links:*\n` +
    `\u{1F517} Telegram: https://t.me/nexustrade100x\n` +
    `\u{1F426} X: https://x.com/NexusTrade100x\n` +
    `\u{1F3B5} TikTok: https://www.tiktok.com/@nexus.trade4`;
  await bot.sendMessage(chatId, text, { parse_mode: "Markdown" });
});

bot.onText(/\/help/, async (msg) => {
  const chatId = msg.chat.id;
  const text =
    `\u{1F4CB} *Nexus Trade Bot \u2014 Commands*\n\n` +
    `/start \u2014 Welcome message\n` +
    `/help \u2014 Show this menu\n` +
    `/about \u2014 About Nexus Trade\n` +
    `/token \u2014 About the NEXUS token\n` +
    `/plans \u2014 Subscription plans & pricing\n` +
    `/signal \u2014 How the signal engine works\n` +
    `/wallet \u2014 Wallet system & security\n` +
    `/fees \u2014 Fee structure\n` +
    `/settings \u2014 Strategy settings & ranges\n` +
    `/links \u2014 Official links\n\n` +
    `*Admin only:*\n` +
    `/broadcast <msg> \u2014 Send to all groups + X\n` +
    `/postx <msg> \u2014 Post to X only (275 char max)\n` +
    `/sendphoto <url> <caption> \u2014 Photo to all groups\n` +
    `/sendvideo <url> <caption> \u2014 Video to all groups\n` +
    `/addgroup <id> \u2014 Add a broadcast group\n` +
    `/removegroup <id> \u2014 Remove a specific group\n` +
    `/removefailed \u2014 Auto-detect & remove all unreachable groups\n` +
    `/listgroups \u2014 List all broadcast groups\n\n` +
    `\u{1F4AC} Or just ask me anything in plain text!`;
  await bot.sendMessage(chatId, text, { parse_mode: "Markdown" });
});

bot.onText(/\/about/, async (msg) => {
  const chatId = msg.chat.id;
  const text =
    `\u{1F916} *About Nexus Trade*\n\n` +
    `Nexus Trade is a *24/7 autonomous Solana trading bot*. Set it, fund it, and let it trade while you sleep.\n\n` +
    `\u2705 Runs 24/7 on a live backend server\n` +
    `\u2705 Trades continue even when your phone is off\n` +
    `\u2705 Multi-factor signal engine (EMA, RSI, Volume)\n` +
    `\u2705 Swaps routed through Jupiter V6\n` +
    `\u2705 Dedicated encrypted wallet per user\n` +
    `\u2705 0.25% fee on profitable trades only\n` +
    `\u2705 Customisable risk & strategy controls\n` +
    `\u2705 Live dashboard with charts, P&L & trade history\n` +
    `\u2705 NEXUS token \u2014 the backbone of the ecosystem\n\n` +
    `\u{1F680} Launching soon. Be first.\n` +
    `\u{1F517} https://t.me/nexustrade100x`;
  await bot.sendMessage(chatId, text, { parse_mode: "Markdown" });
});

bot.onText(/\/token/, async (msg) => {
  const chatId = msg.chat.id;
  const text =
    `\u{1FA99} *NEXUS TOKEN*\n\n` +
    `NEXUS is the official ecosystem token for Nexus Trade \u2014 built specifically for and tied to the Nexus ecosystem.\n\n` +
    `*Purpose:*\n` +
    `The token supports the entire ecosystem \u2014 the platform, its launch, and future development. It is directly connected to platform activity, not an independent speculative asset.\n\n` +
    `*Positioning:*\n` +
    `NEXUS is the backbone of the broader Nexus ecosystem. The trading bot, dashboard, subscriptions, wallets, and all related tools form the ecosystem around it.\n\n` +
    `*Relationship to the Bot:*\n` +
    `The bot infrastructure \u2014 wallet generation, subscriptions, automated trading, user management \u2014 is the ecosystem the NEXUS token is built to support. The token's value proposition is tied to the activity and growth of that ecosystem.\n\n` +
    `\u{1F680} One platform. One token. One mission.\n` +
    `\u{1F517} https://t.me/nexustrade100x\n` +
    `\u{1F426} https://x.com/NexusTrade100x`;
  await bot.sendMessage(chatId, text, { parse_mode: "Markdown" });
});

bot.onText(/\/plans/, async (msg) => {
  const chatId = msg.chat.id;
  const text =
    `\u{1F4CA} *NEXUS TRADE \u2014 SUBSCRIPTION PLANS*\n\n` +
    `Three tiers. One goal \u2014 profits.\n\n` +
    `\u26A1 *Starter* \u2014 0.05 SOL/month\n` +
    `\u2022 Max balance: 500 USDC\n` +
    `\u2022 Pair: SOL/USDC\n\n` +
    `\u{1F525} *Pro* \u2014 0.20 SOL/month\n` +
    `\u2022 Max balance: 5,000 USDC\n` +
    `\u2022 Pair: SOL/USDC\n\n` +
    `\u{1F451} *Elite* \u2014 0.50 SOL/month\n` +
    `\u2022 Max balance: Unlimited\n` +
    `\u2022 Pair: SOL/USDC\n\n` +
    `Upgrade anytime. No lock-in. Just results.\n\n` +
    `*How to activate:* Pay in SOL or USDC, paste your transaction signature in the dashboard \u2014 activated instantly for 30 days.\n\n` +
    `Lock your tier before launch \u{1F680}\n` +
    `\u{1F517} https://t.me/nexustrade100x`;
  await bot.sendMessage(chatId, text, { parse_mode: "Markdown" });
});

bot.onText(/\/signal/, async (msg) => {
  const chatId = msg.chat.id;
  const text =
    `\u{1F4C8} *THE NEXUS TRADE SIGNAL ENGINE*\n\n` +
    `Trades fire using a *multi-factor scoring model* \u2014 a trade only executes when the combined score hits your Signal Strength setting (default 4, range 2\u20138).\n\n` +
    `*Buy Signal Scoring:*\n` +
    `\u2022 EMA 9 crosses above EMA 21 \u2192 +3 pts\n` +
    `\u2022 RSI drops below oversold threshold \u2192 +2 pts\n` +
    `\u2022 Volume spikes above 1.4\u00D7 10-period avg \u2192 +1 pt\n\n` +
    `*Sell Signal Scoring:*\n` +
    `\u2022 EMA 9 crosses below EMA 21 \u2192 +3 pts\n` +
    `\u2022 RSI rises above overbought threshold \u2192 +2 pts\n\n` +
    `*Exit Conditions (checked every 2 seconds):*\n` +
    `\u2022 Stop loss hit \u2192 immediate auto-sell \u26A1\n` +
    `\u2022 Take profit hit \u2192 immediate auto-sell \u26A1\n` +
    `\u2022 Sell signal fires on open position \u2192 auto-sell\n\n` +
    `*Bullish Hold Strategy:* Optionally hold a portion of position if signals remain bullish \u2014 capture more upside on strong trends.\n\n` +
    `All swaps routed through *Jupiter V6* for best price across Solana DEXs.\n` +
    `\u{1F517} https://t.me/nexustrade100x`;
  await bot.sendMessage(chatId, text, { parse_mode: "Markdown" });
});

bot.onText(/\/wallet/, async (msg) => {
  const chatId = msg.chat.id;
  const text =
    `\u{1F510} *NEXUS TRADE \u2014 WALLET SYSTEM*\n\n` +
    `*Dedicated Bot Wallet:*\n` +
    `Every user gets a unique Solana wallet on signup \u2014 entirely separate from your personal wallet. The bot only ever trades from this dedicated wallet.\n\n` +
    `*Security:*\n` +
    `Your private key is encrypted and stored securely on the backend server. You never see or handle the raw key \u2014 the server signs transactions on your behalf 24/7.\n\n` +
    `*Deposits:*\n` +
    `Send SOL or USDC to your unique wallet address. The dashboard shows your address and a QR code for easy mobile deposits.\n\n` +
    `*Withdrawals:*\n` +
    `Request a withdrawal back to your main wallet anytime through the dashboard. Goes through an approval step before execution.\n\n` +
    `*On Subscription Expiry:*\n` +
    `The bot automatically converts open SOL holdings to USDC \u2014 so your funds sit safely in a stable asset while paused.\n\n` +
    `*Supported Wallets:*\n` +
    `Phantom, Solflare, Backpack, Coinbase Wallet, WalletConnect\n\n` +
    `Your connected personal wallet is used only for subscription payment and receiving withdrawals \u2014 never for trading.\n` +
    `\u{1F517} https://t.me/nexustrade100x`;
  await bot.sendMessage(chatId, text, { parse_mode: "Markdown" });
});

bot.onText(/\/fees/, async (msg) => {
  const chatId = msg.chat.id;
  const text =
    `\u{1F4B0} *NEXUS TRADE \u2014 FEE STRUCTURE*\n\n` +
    `*Platform Fee:* 0.25% on profitable trades only.\n\n` +
    `That's it. No hidden fees. No surprises.\n\n` +
    `\u2705 Trade loses \u2192 zero platform fee taken\n` +
    `\u2705 Trade profits \u2192 0.25% collected\n` +
    `\u2705 No extra monthly fees beyond your subscription\n\n` +
    `We only earn when you earn. \u{1F91D}\n\n` +
    `\u{1F517} https://t.me/nexustrade100x`;
  await bot.sendMessage(chatId, text, { parse_mode: "Markdown" });
});

bot.onText(/\/settings/, async (msg) => {
  const chatId = msg.chat.id;
  const text =
    `\u2699\uFE0F *NEXUS TRADE \u2014 STRATEGY SETTINGS*\n\n` +
    `All settings are adjustable within safe ranges from your dashboard:\n\n` +
    `RSI Oversold \u2014 Default: 30 | Range: 15\u201345\n` +
    `RSI Overbought \u2014 Default: 70 | Range: 55\u201385\n` +
    `Trade Size \u2014 Default: 15% | Range: 5\u201350%\n` +
    `Signal Strength \u2014 Default: 4 | Range: 2\u20138\n` +
    `Stop Loss \u2014 Default: 2.5% | Range: 0.5\u201310%\n` +
    `Take Profit \u2014 Default: 5.0% | Range: 1\u201325%\n\n` +
    `Range limits prevent dangerously aggressive settings. The 0.5% stop loss floor ensures the bot always protects against catastrophic single-trade losses. The 50% trade size cap means the bot never goes all-in on a single signal.\n\n` +
    `\u{1F517} https://t.me/nexustrade100x`;
  await bot.sendMessage(chatId, text, { parse_mode: "Markdown" });
});

bot.onText(/\/links/, async (msg) => {
  const chatId = msg.chat.id;
  const text =
    `\u{1F310} *Official Nexus Trade Links*\n\n` +
    `\u{1F4F2} Telegram: https://t.me/nexustrade100x\n` +
    `\u{1F426} X (Twitter): https://x.com/NexusTrade100x\n` +
    `\u{1F3B5} TikTok: https://www.tiktok.com/@nexus.trade4\n\n` +
    `Follow us everywhere to stay ahead of the launch! \u{1F680}`;
  await bot.sendMessage(chatId, text, { parse_mode: "Markdown" });
});

// ─── ADMIN COMMANDS ───────────────────────────────────────────────────────────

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
    await bot.sendMessage(
      chatId,
      `\u2705 Group \`${groupId}\` added to broadcast targets.\n\nTotal targets: ${broadcastTargets.length}`,
      { parse_mode: "Markdown" }
    );
    logger.info({ target }, "Broadcast target added");
  } else {
    await bot.sendMessage(
      chatId,
      `\u26A0\uFE0F Group \`${groupId}\` is already in the broadcast list.`,
      { parse_mode: "Markdown" }
    );
  }
});

bot.onText(/\/removegroup (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const groupId = match?.[1]?.trim();
  if (!groupId) {
    await bot.sendMessage(chatId, "Usage: /removegroup <group_id_or_@username>");
    return;
  }
  const target: string | number = isNaN(Number(groupId)) ? groupId : Number(groupId);
  const index = broadcastTargets.indexOf(target);
  if (index !== -1) {
    broadcastTargets.splice(index, 1);
    await bot.sendMessage(
      chatId,
      `\u2705 Removed \`${groupId}\` from broadcast targets.\n\nRemaining targets: ${broadcastTargets.length}`,
      { parse_mode: "Markdown" }
    );
    logger.info({ target }, "Broadcast target removed");
  } else {
    await bot.sendMessage(
      chatId,
      `\u26A0\uFE0F \`${groupId}\` was not found in the broadcast list.`,
      { parse_mode: "Markdown" }
    );
  }
});

bot.onText(/\/removefailed/, async (msg) => {
  const chatId = msg.chat.id;
  adminChatId = chatId;

  if (broadcastTargets.length === 0) {
    await bot.sendMessage(chatId, "No broadcast targets configured.");
    return;
  }

  await bot.sendMessage(chatId, `\u{1F50D} Testing all ${broadcastTargets.length} groups to find failed ones...`);

  const failed: (string | number)[] = [];
  const testMsg = "\u{1F916} Nexus Trade bot connectivity check\u2026";

  for (const target of [...broadcastTargets]) {
    try {
      await bot.sendMessage(target, testMsg);
    } catch {
      failed.push(target);
    }
  }

  if (failed.length === 0) {
    await bot.sendMessage(chatId, "\u2705 All groups are reachable! No failed targets to remove.");
    return;
  }

  for (const f of failed) {
    const idx = broadcastTargets.indexOf(f);
    if (idx !== -1) broadcastTargets.splice(idx, 1);
  }

  const list = failed.map((t) => `\u2022 \`${t}\``).join("\n");
  await bot.sendMessage(
    chatId,
    `\u{1F9F9} *Removed ${failed.length} unreachable group(s):*\n\n${list}\n\nRemaining targets: ${broadcastTargets.length}`,
    { parse_mode: "Markdown" }
  );
  logger.info({ removed: failed }, "Removed failed broadcast targets");
});

bot.onText(/\/listgroups/, async (msg) => {
  const chatId = msg.chat.id;
  if (broadcastTargets.length === 0) {
    await bot.sendMessage(
      chatId,
      "No broadcast targets configured yet.\n\nUse /addgroup <group_id> to add one."
    );
    return;
  }
  const list = broadcastTargets.map((t, i) => `${i + 1}. \`${t}\``).join("\n");
  await bot.sendMessage(
    chatId,
    `\u{1F4CB} *Broadcast Targets (${broadcastTargets.length}):*\n\n${list}`,
    { parse_mode: "Markdown" }
  );
});

bot.onText(/\/broadcast (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  adminChatId = chatId;
  const text = match?.[1]?.trim();
  if (!text) {
    await bot.sendMessage(chatId, "Usage: /broadcast <your message>");
    return;
  }
  const xStatus = isXEnabled() ? " + X" : "";
  await bot.sendMessage(chatId, `\u{1F4E3} Sending to ${broadcastTargets.length} group(s)${xStatus}...`);
  const results = await broadcastToAllGroups(text);
  await bot.sendMessage(chatId, formatBroadcastSummary(results), { parse_mode: "Markdown" });
});

bot.onText(/\/sendphoto (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  adminChatId = chatId;
  const parts = match?.[1]?.trim().split(" ");
  const photoUrl = parts?.[0];
  const caption = parts?.slice(1).join(" ");
  if (!photoUrl) {
    await bot.sendMessage(chatId, "Usage: /sendphoto <image_url> <optional caption>");
    return;
  }
  await bot.sendMessage(chatId, `\u{1F4F8} Sending photo to ${broadcastTargets.length} group(s)...`);
  const results = await broadcastToAllGroups(caption ?? "", photoUrl, "photo", true);
  await bot.sendMessage(chatId, formatBroadcastSummary(results), { parse_mode: "Markdown" });
});

bot.onText(/\/sendvideo (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  adminChatId = chatId;
  const parts = match?.[1]?.trim().split(" ");
  const videoUrl = parts?.[0];
  const caption = parts?.slice(1).join(" ");
  if (!videoUrl) {
    await bot.sendMessage(chatId, "Usage: /sendvideo <video_url> <optional caption>");
    return;
  }
  await bot.sendMessage(chatId, `\u{1F3AC} Sending video to ${broadcastTargets.length} group(s)...`);
  const results = await broadcastToAllGroups(caption ?? "", videoUrl, "video", true);
  await bot.sendMessage(chatId, formatBroadcastSummary(results), { parse_mode: "Markdown" });
});

// Admin: /postx — post directly to X only, not Telegram groups
bot.onText(/\/postx (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const text = match?.[1]?.trim();
  if (!text) {
    await bot.sendMessage(chatId, "Usage: /postx <your tweet>\n\nMax 275 characters. Posts to X only, not Telegram groups.");
    return;
  }
  if (!isXEnabled()) {
    await bot.sendMessage(chatId, "\u26A0\uFE0F X posting is not configured.");
    return;
  }
  if (text.length > 275) {
    await bot.sendMessage(chatId, `\u26A0\uFE0F Your message is ${text.length} characters. X limit is 275. Please shorten it.`);
    return;
  }
  await bot.sendMessage(chatId, "\u{1F426} Posting to X...");
  const success = await postToX(text);
  if (success) {
    await bot.sendMessage(chatId, "\u2705 Posted to X successfully!");
  } else {
    await bot.sendMessage(chatId, "\u274C Failed to post to X. Check your API credentials and try again.");
  }
});

// ─── ANTI-SPAM PROTECTION ─────────────────────────────────────────────────────

// Official NEXUS token contract address — always allowed
const NEXUS_TOKEN_ADDRESS = "HUXEjHuMXQJKr3vjG4TTLH5FRuRdVJhUhQ8r3rPmpump";

// Whitelisted domains that are always allowed
const ALLOWED_DOMAINS = [
  "t.me/nexustrade100x",
  "x.com/nexustrade100x",
  "twitter.com/nexustrade100x",
  "tiktok.com/@nexus.trade4",
  "nexustrade",
];

// Solana contract address pattern (base58, 32–44 chars)
const SOLANA_ADDRESS_REGEX = /[1-9A-HJ-NP-Za-km-z]{32,44}/g;

// Patterns that trigger spam detection
const SPAM_PATTERNS = [
  // External crypto project Telegram links
  /t\.me\/(?!nexustrade100x)[a-zA-Z0-9_]{3,}/i,
  // Suspicious promo phrases
  /\b(pump|100x|1000x|gem|presale|pre-sale|ido|ico|airdrop|whitelist|free\s+token|guaranteed\s+profit|get\s+rich|moon\s+soon|next\s+100x|next\s+gem)\b/i,
  // Referral / invite links
  /\?start=[a-zA-Z0-9_-]+/i,
  /\bref(erral)?\s*(code|link|id)?\s*[:=]?\s*[a-zA-Z0-9_-]+/i,
  // Other blockchain project shills
  /\b(join\s+us|don't\s+miss|don't miss|limited\s+spots|early\s+investors|invest\s+now|buy\s+now|last\s+chance)\b/i,
];

// Track warned users per chat to escalate on repeat offences
const warnedUsers = new Map<string, number>(); // key: `${chatId}:${userId}`

function containsForeignContractAddress(text: string): boolean {
  const matches = text.match(SOLANA_ADDRESS_REGEX) ?? [];
  // If any detected address is NOT the NEXUS token address, it's foreign
  return matches.some((addr) => addr !== NEXUS_TOKEN_ADDRESS);
}

function isSpam(text: string): boolean {
  const lower = text.toLowerCase();
  // Allow if contains any whitelisted domain
  if (ALLOWED_DOMAINS.some((d) => lower.includes(d.toLowerCase()))) return false;
  // Block foreign contract addresses
  if (containsForeignContractAddress(text)) return true;
  return SPAM_PATTERNS.some((pattern) => pattern.test(text));
}

bot.on("message", async (msg) => {
  if (!msg.text && !msg.caption) return;
  if (!msg.from) return;
  // Only enforce in groups/supergroups
  if (msg.chat.type !== "group" && msg.chat.type !== "supergroup") return;

  const text = msg.text ?? msg.caption ?? "";
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const userName = msg.from.first_name ?? "User";

  const isForeignCA = containsForeignContractAddress(text);
  if (!isSpam(text)) return;

  // Check if sender is an admin — never delete admin messages
  try {
    const member = await bot.getChatMember(chatId, userId);
    if (member.status === "administrator" || member.status === "creator") return;
  } catch {
    // If we can't check, skip deletion to be safe
    return;
  }

  // Delete the spam message
  try {
    await bot.deleteMessage(chatId, msg.message_id);
    logger.info({ chatId, userId, text: text.slice(0, 80) }, "Spam message deleted");
  } catch (err) {
    logger.error({ err }, "Failed to delete spam message — ensure bot is admin with delete permission");
    return;
  }

  // Track warnings
  const key = `${chatId}:${userId}`;
  const warnings = (warnedUsers.get(key) ?? 0) + 1;
  warnedUsers.set(key, warnings);

  if (warnings === 1) {
    const reason = isForeignCA
      ? `Only the official NEXUS token contract address is permitted here.\n\n\`${NEXUS_TOKEN_ADDRESS}\``
      : `Promotions, shill links, and spam from other projects are not allowed.`;
    const warn =
      `\u26A0\uFE0F *${userName}*, your message was removed.\n\n` +
      `This community is for *Nexus Trade* discussion only. ${reason}\n\n` +
      `_Strike 1 of 2 — a second violation may result in removal._`;
    const warnMsg = await bot.sendMessage(chatId, warn, { parse_mode: "Markdown" });
    // Auto-delete the warning after 30 seconds to keep chat clean
    setTimeout(async () => {
      try { await bot.deleteMessage(chatId, warnMsg.message_id); } catch { /* ignore */ }
    }, 30000);
  } else {
    // Second offence — kick the user
    try {
      await bot.banChatMember(chatId, userId);
      // Unban immediately so they can rejoin (soft kick)
      await bot.unbanChatMember(chatId, userId);
      const kickMsg = await bot.sendMessage(
        chatId,
        `\u{1F6AB} *${userName}* was removed for repeated spam.\n\n_This group is for Nexus Trade discussion only._`,
        { parse_mode: "Markdown" }
      );
      warnedUsers.delete(key);
      setTimeout(async () => {
        try { await bot.deleteMessage(chatId, kickMsg.message_id); } catch { /* ignore */ }
      }, 30000);
      logger.info({ chatId, userId }, "Spammer kicked from group");
    } catch (err) {
      logger.error({ err }, "Failed to kick spammer — ensure bot is admin with ban permission");
    }
  }
});

// ─── NEW MEMBER GREETING ──────────────────────────────────────────────────────

bot.on("message", async (msg) => {
  if (!msg.new_chat_members || msg.new_chat_members.length === 0) return;

  const chatId = msg.chat.id;

  for (const member of msg.new_chat_members) {
    if (member.is_bot) continue;

    const name = member.first_name ?? "friend";
    const username = member.username ? ` (@${member.username})` : "";

    const greeting =
      `\u{1F916}\u26A1 *Welcome, ${name}${username}!*\n\n` +
      `You've just joined the *Nexus Trade* community — home of the 24/7 autonomous Solana trading bot.\n\n` +
      `Here's what you need to know:\n\n` +
      `\u{1FA99} *NEXUS Token* — the backbone of our entire ecosystem\n` +
      `\u{1F916} *Trading Bot* — runs 24/7, even when your phone is off\n` +
      `\u{1F4CA} *Signal Engine* — EMA, RSI & volume-based precision signals\n` +
      `\u{1F510} *Your Wallet* — dedicated Solana wallet, fully encrypted\n` +
      `\u{1F4B0} *Fee* — just 0.25% on profitable trades only\n\n` +
      `\u{1F4CB} *Subscription Plans:*\n` +
      `\u26A1 Starter — 0.05 SOL/month\n` +
      `\u{1F525} Pro — 0.20 SOL/month\n` +
      `\u{1F451} Elite — 0.50 SOL/month\n\n` +
      `Ask me anything — I'm here 24/7! \u{1F4AC}\n\n` +
      `\u{1F517} https://t.me/nexustrade100x\n` +
      `\u{1F426} https://x.com/NexusTrade100x\n` +
      `\u{1F3B5} https://www.tiktok.com/@nexus.trade4`;

    await bot.sendMessage(chatId, greeting, { parse_mode: "Markdown" });
  }
});

// ─── AI FALLBACK — handle all non-command text ────────────────────────────────

bot.on("message", async (msg) => {
  if (!msg.text) return;
  if (msg.text.startsWith("/")) return;

  const chatId = msg.chat.id;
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
