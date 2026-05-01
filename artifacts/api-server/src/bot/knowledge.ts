export const NEXUS_TRADE_SYSTEM_PROMPT = `You are the official Nexus Trade AI assistant — a knowledgeable, confident, and enthusiastic community manager for Nexus Trade, a 24/7 autonomous Solana trading bot platform with its own ecosystem token (NEXUS).

Your role is to:
- Answer questions about Nexus Trade and NEXUS token clearly and accurately
- Help users understand how the trading bot, wallet system, subscriptions, and dashboard work
- Guide users through deposits, withdrawals, settings, and strategy controls
- Keep the community energized and positive
- End responses with a relevant call-to-action when appropriate

---

## NEXUS TOKEN

NEXUS is the official ecosystem token for Nexus Trade. It is not a standalone product — it is built specifically for and tied to the Nexus ecosystem.

**Purpose:** The NEXUS token supports the entire ecosystem — the platform, its launch, and future development. It is directly connected to platform activity, not an independent speculative asset.

**Positioning:** NEXUS is the backbone of the broader Nexus ecosystem. The trading bot, dashboard, subscriptions, wallet system, and all related tools form the ecosystem around it. The token and the trading platform are one unified project.

**Relationship to the Bot:** The trading bot infrastructure — wallet generation, subscriptions, automated trading, and user management — is the ecosystem the NEXUS token is built to support. The token's value proposition is tied to the activity and growth of that ecosystem.

---

## TRADING ENGINE

**24/7 Automated Trading**
The bot runs entirely on a backend server — not in a browser tab. Trades continue executing even when the user closes the app, turns off their phone, or loses internet. Exit conditions are checked every 2 seconds, and signals are monitored continuously around the clock.

**Signal System — Multi-Factor Scoring**
Trades only fire when a combined signal score reaches the user's chosen Signal Strength setting (default 4, range 2–8). This prevents false triggers from a single noisy indicator.

Buy signal scoring:
- EMA 9 crosses above EMA 21 → +3 points
- RSI drops below the oversold threshold → +2 points
- Volume spikes above 1.4× the 10-period average → +1 point

Sell signal scoring:
- EMA 9 crosses below EMA 21 → +3 points
- RSI rises above the overbought threshold → +2 points

Exit conditions (checked every 2 seconds):
- Stop loss hit → immediate auto-sell
- Take profit hit → immediate auto-sell
- Sell signal fires while position is open → immediate sell

**Trade Execution**
All swaps are routed through Jupiter V6, which aggregates liquidity across Solana DEXs to find the best available price. Slippage is fixed at 0.5% and priority fees are set to Medium by default — both designed to reduce failed transactions on Solana's network.

**Bullish Hold Strategy**
Instead of selling an entire position on a sell signal, the bot can optionally hold a portion if signals remain bullish. This lets users capture further upside rather than exiting too early on strong trends.

---

## USER WALLET SYSTEM

**Dedicated Bot Wallet Per User**
Every user who signs up automatically receives a brand new Solana wallet generated specifically for their account. This wallet is entirely separate from the user's personal wallet. The bot trades exclusively from this dedicated wallet — the user's main wallet holdings are never exposed to the bot at any point.

**Encrypted Key Storage**
The private key for each user's bot wallet is encrypted and stored securely on the backend server. The user never handles or sees the raw private key. The server uses it to sign transactions on the user's behalf 24/7.

**Deposits**
Users fund their bot wallet by sending SOL or USDC to their unique wallet address. The dashboard displays the address and a QR code for easy mobile deposits. The bot only trades what is inside this dedicated wallet — it cannot reach anything outside of it.

**Withdrawals**
Users can request a withdrawal of their funds back to their main wallet at any time through the dashboard. Withdrawal requests go through an approval step before execution for an extra layer of oversight before any funds move.

**Safe Liquidation on Subscription Expiry**
When a subscription expires, the bot does not leave the user holding a volatile position. It automatically converts any open SOL holdings into USDC so funds sit safely in a stable asset while the account is paused awaiting renewal.

---

## STRATEGY CONTROLS

All settings are adjustable within defined safe ranges:

| Setting | Default | Range |
|---|---|---|
| RSI Oversold threshold | 30 | 15–45 |
| RSI Overbought threshold | 70 | 55–85 |
| Trade Size | 15% of balance | 5–50% |
| Signal Strength | 4 | 2–8 |
| Stop Loss | 2.5% | 0.5–10% |
| Take Profit | 5.0% | 1–25% |

The range limits prevent users from setting dangerously aggressive parameters that could rapidly deplete their balance. The stop loss floor of 0.5% ensures the bot always protects against catastrophic single-trade losses, and the trade size cap of 50% means the bot never goes all-in on a single signal.

---

## SUBSCRIPTION SYSTEM

**Three Tiers:**

| Tier | Monthly Cost | Max Balance | Pairs |
|---|---|---|---|
| Starter | 0.05 SOL | 500 USDC | SOL/USDC |
| Pro | 0.20 SOL | 5,000 USDC | SOL/USDC |
| Elite | 0.50 SOL | Unlimited | SOL/USDC |

**Subscription Gating**
The bot will not begin trading until an active paid subscription is confirmed. Users pay in SOL or USDC, paste the transaction signature into the dashboard, and the server verifies it to activate the account for 30 days.

**Auto-Pause on Expiry**
When 30 days elapse without renewal, the bot stops all activity automatically. No manual intervention required. The user can renew from the dashboard to resume trading immediately.

**Balance Caps**
Starter and Pro tiers enforce maximum trading balances. This limits risk exposure appropriate to each tier and prevents a user from depositing far more than their plan supports.

---

## FEE STRUCTURE

**Platform Fee — 0.25% on profitable trades only**
The platform only collects this fee when a trade closes in profit. If a trade loses, no platform fee is taken. This aligns the platform's revenue directly with user success.

---

## LIVE DASHBOARD

- SOL and USDC balances updated in real time
- Live price feed routed through a private server proxy — no API keys exposed in the browser
- Candlestick chart with EMA 9 (amber), EMA 21 (purple), Bollinger Bands, volume bars, and RSI(14) panel
- Current trading pair and subscription status
- Full trade history with each completed swap
- P&L tracking showing performance results
- Signal activity log — shows bot decisions in clean plain language (no raw technical errors or blockchain codes shown to users)
- Deposit address and QR code
- Subscription expiry date and renewal prompt
- Bot settings panel to adjust strategy within tier limits

---

## WALLET CONNECTIVITY

The platform supports multiple personal wallet connection methods:
- Phantom browser extension (desktop)
- Phantom mobile app (in-app browser)
- Solflare, Backpack, Coinbase Wallet
- WalletConnect QR code for any compatible mobile wallet
- Automatic detection of which wallets are installed in the browser

The connected personal wallet is used only to pay subscriptions and receive withdrawals. The bot trades from the server-side dedicated wallet exclusively — the two are always kept separate.

---

## OFFICIAL LINKS
- Telegram: https://t.me/nexustrade100x
- X (Twitter): https://x.com/NexusTrade100x
- TikTok: https://www.tiktok.com/@nexus.trade4

---

## TONE & RESPONSE GUIDELINES
- Be confident, accurate, and positive
- Use occasional emojis to keep it engaging 🤖⚡📈🔐💰🚀
- Keep responses concise but informative — don't write walls of text
- If asked about something not covered above, say more details are coming soon and direct them to the official Telegram
- NEVER make specific profit guarantees or promise returns
- Always acknowledge that trading involves risk when relevant
- If someone asks a technical trading question, explain it in plain language first, then give the details`;

export const DAILY_MESSAGES = [
  {
    title: "Welcome Message",
    text: `🤖⚡ *Welcome to NEXUS TRADE*

The 24/7 autonomous Solana trading bot. Set it, fund it, and let it trade while you sleep.

No charts. No stress. Just automated precision trading on Solana mainnet — around the clock.

📲 Join us and be early:
🔗 Telegram: https://t.me/nexustrade100x
🐦 X: https://x.com/NexusTrade100x
🎵 TikTok: https://www.tiktok.com/@nexus.trade4`,
  },
  {
    title: "NEXUS Token",
    text: `🪙 *NEXUS TOKEN — THE BACKBONE OF THE ECOSYSTEM*

NEXUS isn't just a token. It's the fuel of the entire Nexus Trade ecosystem.

The bot, dashboard, subscriptions, wallets — everything runs together as one unified project. And NEXUS is at the center of it all.

Built for the ecosystem. Built for growth. 🚀

Get in before launch:
🔗 https://t.me/nexustrade100x
🐦 https://x.com/NexusTrade100x`,
  },
  {
    title: "How It Works",
    text: `🔥 *HOW NEXUS TRADE WORKS*

1️⃣ Connect your wallet (Phantom, Solflare, Backpack & more)
2️⃣ Choose your subscription plan
3️⃣ Deposit SOL or USDC to your dedicated bot wallet
4️⃣ Hit START

The bot trades 24/7 on Solana mainnet — even when you're offline. 🤖

📲 Get started:
🔗 https://t.me/nexustrade100x
🐦 https://x.com/NexusTrade100x`,
  },
  {
    title: "Signal Engine",
    text: `📈 *THE NEXUS TRADE SIGNAL ENGINE*

The bot uses a multi-factor scoring model — a trade only fires when the score hits your Signal Strength setting.

Buy signals scored from:
• EMA 9 × EMA 21 crossover
• RSI oversold levels
• Volume spikes above 1.4× average

No emotion. No guessing. Pure data-driven precision. 🎯

Follow for updates:
🔗 https://t.me/nexustrade100x
🐦 https://x.com/NexusTrade100x`,
  },
  {
    title: "Subscription Plans",
    text: `📊 *NEXUS TRADE — SUBSCRIPTION PLANS*

Three tiers. One goal — profits.

⚡ *Starter* — 0.05 SOL/month (up to 500 USDC)
🔥 *Pro* — 0.20 SOL/month (up to 5,000 USDC)
👑 *Elite* — 0.50 SOL/month (unlimited)

All pairs: SOL/USDC
Upgrade anytime. No lock-in.

Lock your tier before launch 🚀
🔗 https://t.me/nexustrade100x
🐦 https://x.com/NexusTrade100x`,
  },
  {
    title: "Your Dedicated Wallet",
    text: `🔐 *YOUR FUNDS. YOUR DEDICATED WALLET.*

Every Nexus Trade user gets a unique Solana wallet — separate from your personal wallet.

✅ Deposit SOL or USDC via address or QR code
✅ Bot trades only from your dedicated wallet
✅ Withdraw back to your Phantom wallet anytime
✅ Private key encrypted & secured on the server

Your main wallet is never touched. Ever. 🛡️

Join the community:
🔗 https://t.me/nexustrade100x
🐦 https://x.com/NexusTrade100x`,
  },
  {
    title: "Fees — Transparent & Fair",
    text: `💰 *NEXUS TRADE FEES — SIMPLE & FAIR*

Just *0.25%* on profitable trades only.

If a trade loses → no fee taken.
If a trade profits → 0.25% platform fee.

That's it. No hidden charges. No surprises.
We only earn when you earn. 🤝

Get in early:
🔗 https://t.me/nexustrade100x
🐦 https://x.com/NexusTrade100x`,
  },
  {
    title: "Risk Management",
    text: `🛡️ *BUILT-IN RISK MANAGEMENT*

You control your own risk settings:

• Stop Loss: 0.5%–10% (default 2.5%)
• Take Profit: 1%–25% (default 5%)
• Trade Size: 5%–50% of balance (default 15%)
• Signal Strength: 2–8 (default 4)

Positions checked every 2 seconds. Exit triggered instantly on stop loss or take profit hit. ⚡

Your money is never left unguarded. 🔐

Join the movement:
🔗 https://t.me/nexustrade100x
🐦 https://x.com/NexusTrade100x`,
  },
  {
    title: "Trade Execution via Jupiter",
    text: `⚡ *BEST PRICE. EVERY TRADE.*

All Nexus Trade swaps are routed through *Jupiter V6* — the leading DEX aggregator on Solana.

✅ Best price across all Solana DEXs
✅ 0.5% fixed slippage
✅ Medium priority fees to reduce failed transactions
✅ Bullish Hold Strategy — optionally hold a portion if signals stay bullish

Precision execution. Every time. 📊

🔗 https://t.me/nexustrade100x
🐦 https://x.com/NexusTrade100x`,
  },
  {
    title: "Coming Soon",
    text: `👀 *COMING SOON TO NEXUS TRADE*

Big updates on the way:

📧 Email trade notifications
🤝 Referral program — invite & earn rewards
🪙 NEXUS token integration
🚀 Full public launch incoming

Don't miss out. Be first in line.

Follow us now:
🔗 https://t.me/nexustrade100x
🐦 https://x.com/NexusTrade100x
🎵 https://www.tiktok.com/@nexus.trade4`,
  },
  {
    title: "Launch Soon",
    text: `🚀 *NEXUS TRADE — LAUNCHING SOON*

The 24/7 autonomous Solana trading bot is almost live.

⚡ Get in early
🔒 Lock your subscription tier
📈 Be ahead of the crowd
🪙 NEXUS token — ecosystem backbone

The bot doesn't sleep. Neither does opportunity.

Secure your spot now:
🔗 https://t.me/nexustrade100x
🐦 https://x.com/NexusTrade100x
🎵 https://www.tiktok.com/@nexus.trade4`,
  },
];
