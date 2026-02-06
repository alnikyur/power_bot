# HA Power Monitor Telegram Bot

Lightweight Telegram bot to monitor a Home Assistant entity (power/relay) and send state change or error notifications to a Telegram chat. Supports Cloudflare Access headers for Home Assistant instances protected by Cloudflare Access.

## Features
- Periodically polls a Home Assistant entity and notifies on state changes
- Detects `unavailable` as a key signal for power loss / device offline
- Optional Cloudflare Access headers (CF-Access-Client-Id / CF-Access-Client-Secret)
- Simple Telegram commands: `/status` and `/ping`

## Repository layout
- src/index.js — main bot implementation
- Dockerfile — (optional) containerize the bot

## Requirements
- Node.js 14+ (or compatible)
- A Telegram bot token (from BotFather)
- A Telegram chat ID (group or user) where the bot can post
- Home Assistant long-lived access token

## Environment variables
Create a `.env` file in the project root (or set environment variables) with the following values:

```
BOT_TOKEN=123456:ABC-DEF...       # Telegram bot token
CHAT_ID=-1001234567890           # Telegram chat id (group or user)
HA_BASE_URL=https://ha.example.com
HA_TOKEN=LONG_LIVED_HA_TOKEN
ENTITY_ID=sensor.my_power_sensor # entity to monitor (e.g. switch.my_relay)
CHECK_INTERVAL=15                # polling interval in seconds (minimum 5)
# Optional (for Home Assistant behind Cloudflare Access):
CF_ACCESS_CLIENT_ID=xxxxxxxxxxxx
CF_ACCESS_CLIENT_SECRET=yyyyyyyyyyyy
```

Notes:
- CHECK_INTERVAL defaults to 15 seconds (min enforced to 5 seconds).
- If CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET are present, the bot will include them as headers when calling HA, which is useful for Cloudflare Access-protected instances.

## Install & run
1. Install dependencies

```
npm install --prefix src
```

2. Start the bot

```
node src/index.js
```

Or from project root (if you prefer):

```
cd src && npm install && node index.js
```

## Docker
A Dockerfile exists in the repository. You can build and run the container and provide environment variables at runtime.

Example:

```
docker build -t power-bot .

docker run -d \
  --name ha-power-bot \
  --restart unless-stopped \
  --env-file .env \
  ha-power-bot

```

## Bot commands
- /status — show last OK time, last error, current entity state
- /ping — respond with `pong`

## Behavior details
- States `on`/`off` are treated as relay states and will notify when they change.
- `unavailable` is interpreted as device offline / power loss — this is treated as the main alert condition.
- The bot sends a startup notification when it starts and will periodically poll the entity.

## Troubleshooting
- If the bot cannot send messages on startup, verify that CHAT_ID is correct and that the bot is allowed to post in the chat/group.
- If Home Assistant returns HTML or login pages instead of JSON, verify HA_BASE_URL and CF Access headers if your instance is protected.

## License
MIT
