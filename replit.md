# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

## Nexus Trade Telegram Bot

A 24/7 autonomous Telegram AI bot for the Nexus Trade community.

### Features
- AI-powered Q&A about Nexus Trade using OpenAI (gpt-5-mini)
- Per-chat conversation history (last 20 messages)
- Scheduled daily broadcasts at 10:00 AM & 6:00 PM UTC
- Support for photo and video broadcasts with captions
- Admin commands for managing broadcast targets

### Bot Files
- `artifacts/api-server/src/bot/telegramBot.ts` — main bot logic
- `artifacts/api-server/src/bot/knowledge.ts` — system prompt & daily messages

### Bot Commands
- `/start` — welcome message
- `/help` — command list
- `/plans` — subscription plan details
- `/links` — official social links
- `/about` — about Nexus Trade
- `/addgroup <id>` — add a group to broadcast targets (admin)
- `/listgroups` — list all broadcast targets (admin)
- `/broadcast <text>` — manually broadcast a text message (admin)
- `/sendphoto <url> <caption>` — broadcast a photo to all groups (admin)
- `/sendvideo <url> <caption>` — broadcast a video to all groups (admin)

### Secrets Required
- `TELEGRAM_BOT_TOKEN` — from BotFather
- `AI_INTEGRATIONS_OPENAI_BASE_URL` — auto-set by Replit AI integrations
- `AI_INTEGRATIONS_OPENAI_API_KEY` — auto-set by Replit AI integrations
