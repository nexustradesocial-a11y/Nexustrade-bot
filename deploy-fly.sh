#!/bin/sh
# Nexus Trade Bot — Fly.io Deployment Script
# Run this once from your terminal after installing flyctl

set -e

echo "=== Nexus Trade Bot — Fly.io Deploy ==="

# 1. Create the app (only needed first time)
fly launch --no-deploy --copy-config --name nexus-trade-bot 2>/dev/null || true

# 2. Set all required secrets
echo "Setting secrets..."
fly secrets set \
  TELEGRAM_BOT_TOKEN="$TELEGRAM_BOT_TOKEN" \
  AI_INTEGRATIONS_OPENAI_BASE_URL="$AI_INTEGRATIONS_OPENAI_BASE_URL" \
  AI_INTEGRATIONS_OPENAI_API_KEY="$AI_INTEGRATIONS_OPENAI_API_KEY" \
  X_API_KEY="$X_API_KEY" \
  X_API_SECRET="$X_API_SECRET" \
  X_ACCESS_TOKEN="$X_ACCESS_TOKEN" \
  X_ACCESS_TOKEN_SECRET="$X_ACCESS_TOKEN_SECRET"

# 3. Deploy
echo "Deploying..."
fly deploy

echo ""
echo "=== Deploy complete! ==="
echo "Your bot is now running 24/7 on Fly.io."
echo "Check status: fly status"
echo "View logs:    fly logs"
