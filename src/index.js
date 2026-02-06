/**
 * HA Power Monitor Telegram Bot (Cloudflare Access + CHAT_ID)
 * Works with .env:
 * BOT_TOKEN, CHAT_ID, HA_BASE_URL, HA_TOKEN, CF_ACCESS_CLIENT_ID, CF_ACCESS_CLIENT_SECRET, ENTITY_ID, CHECK_INTERVAL
 */

require("dotenv").config();
const TelegramBot = require("node-telegram-bot-api");
const axios = require("axios");

const {
  BOT_TOKEN,
  CHAT_ID,
  HA_BASE_URL,
  HA_TOKEN,
  CF_ACCESS_CLIENT_ID,
  CF_ACCESS_CLIENT_SECRET,
  ENTITY_ID,
  CHECK_INTERVAL = "15",
} = process.env;

function must(name, v) {
  if (!v) {
    console.error(`❌ Missing env var: ${name}`);
    process.exit(1);
  }
}

must("BOT_TOKEN", BOT_TOKEN);
must("CHAT_ID", CHAT_ID);
must("HA_BASE_URL", HA_BASE_URL);
must("HA_TOKEN", HA_TOKEN);
must("ENTITY_ID", ENTITY_ID);

const CHECK_SECONDS = Math.max(5, parseInt(CHECK_INTERVAL, 10) || 15);

const bot = new TelegramBot(BOT_TOKEN, { polling: true });

console.log("🤖 Bot started.");
console.log("CHAT_ID:", CHAT_ID);
console.log("ENTITY_ID:", ENTITY_ID);
console.log("HA_BASE_URL:", HA_BASE_URL);
console.log("CHECK_INTERVAL:", CHECK_SECONDS, "sec");
console.log(
  "Cloudflare Access headers:",
  CF_ACCESS_CLIENT_ID && CF_ACCESS_CLIENT_SECRET ? "ON" : "OFF"
);

// ---- state memory
let lastStateKey = null;
let lastOk = null;
let lastError = null;

async function send(text) {
  // No parse_mode => no markdown errors ever
  return bot.sendMessage(CHAT_ID, text, {
    disable_web_page_preview: true,
  });
}

function normalizeState(entity) {
  const st = entity?.state;

  // IMPORTANT LOGIC:
  // - on/off are just relay state
  // - "unavailable" is the key signal of power loss / device offline
  if (st === "unavailable")
    return { key: "unavailable", label: "❌ unavailable (нет питания / offline)" };
  if (st === "on") return { key: "on", label: "✅ ON (реле включено)" };
  if (st === "off") return { key: "off", label: "⛔ OFF (реле выключено)" };
  if (st === "unknown") return { key: "unknown", label: "❓ unknown" };

  return { key: String(st ?? "missing_state"), label: `❓ ${String(st ?? "missing_state")}` };
}

function haHeaders() {
  const headers = {
    Authorization: `Bearer ${HA_TOKEN}`,
    Accept: "application/json",
    "Content-Type": "application/json",
  };

  // Cloudflare Access service token (ONLY if present)
  if (CF_ACCESS_CLIENT_ID && CF_ACCESS_CLIENT_SECRET) {
    headers["CF-Access-Client-Id"] = CF_ACCESS_CLIENT_ID;
    headers["CF-Access-Client-Secret"] = CF_ACCESS_CLIENT_SECRET;
  }

  return headers;
}

async function fetchEntityState() {
  const url = `${HA_BASE_URL.replace(/\/$/, "")}/api/states/${encodeURIComponent(
    ENTITY_ID
  )}`;

  const res = await axios.get(url, {
    headers: haHeaders(),
    timeout: 10000,
    maxRedirects: 0, // don't follow login redirects
    validateStatus: (s) => s >= 200 && s < 400,
  });

  const ct = (res.headers?.["content-type"] || "").toLowerCase();
  const data = res.data;

  // If Cloudflare blocks and returns HTML => data is string
  if (typeof data === "string") {
    const head = data.slice(0, 220).replace(/\s+/g, " ").trim();
    throw new Error(`HA returned HTML/NOT JSON. HTTP=${res.status}, CT=${ct || "?"}, Preview="${head}"`);
  }

  if (!data || typeof data !== "object" || !("state" in data)) {
    throw new Error(`HA returned unexpected JSON (no state). HTTP=${res.status}, CT=${ct || "?"}`);
  }

  return data;
}

async function checkState() {
  try {
    const entity = await fetchEntityState();

    const nowIso = new Date().toISOString();
    lastOk = nowIso;
    lastError = null;

    const { key, label } = normalizeState(entity);

    if (key !== lastStateKey) {
      lastStateKey = key;

      await send(
        `🔔 Смена состояния\n` +
          `Entity: ${ENTITY_ID}\n` +
          `State: ${label}\n` +
          `HA last_updated: ${entity.last_updated || "—"}\n` +
          `Time: ${nowIso}`
      );
    }
  } catch (err) {
    const msg = err?.message ? String(err.message) : String(err);
    lastError = msg;

    await send(
      `⚠️ Ошибка при проверке HA\n` +
        `Entity: ${ENTITY_ID}\n` +
        `Ошибка: ${msg}\n` +
        `Последний OK: ${lastOk || "—"}`
    );
  }
}

// Commands
bot.onText(/\/status/, async () => {
  try {
    const entity = await fetchEntityState();
    const st = normalizeState(entity).label;

    await send(
      `📌 Статус мониторинга\n` +
        `Entity: ${ENTITY_ID}\n` +
        `Последний OK: ${lastOk || "—"}\n` +
        `Последняя ошибка: ${lastError || "нет"}\n` +
        `Текущее состояние: ${st}\n` +
        `HA last_updated: ${entity.last_updated || "—"}`
    );
  } catch (e) {
    await send(
      `📌 Статус мониторинга\n` +
        `Entity: ${ENTITY_ID}\n` +
        `Последний OK: ${lastOk || "—"}\n` +
        `Последняя ошибка: ${lastError || "нет"}\n` +
        `Текущее состояние: ⚠️ не удалось получить`
    );
  }
});

bot.onText(/\/ping/, async () => {
  await send("pong");
});

// Startup
(async () => {
  try {
    await send(
      `✅ Мониторинг запущен\n` +
        `Entity: ${ENTITY_ID}\n` +
        `Interval: ${CHECK_SECONDS}s\n` +
        `Cloudflare Access: ${
          CF_ACCESS_CLIENT_ID && CF_ACCESS_CLIENT_SECRET ? "ON" : "OFF"
        }`
    );
  } catch (e) {
    console.error("❌ Cannot send start message:", e?.message || e);
    console.error("👉 Проверь: CHAT_ID верный и бот добавлен в группу/имеет право писать.");
  }

  await checkState();
  setInterval(checkState, CHECK_SECONDS * 1000);
})();
