/**
 * Cloudflare Worker: браузер POST JSON → Telegram sendMessage (токен только в секретах Worker).
 *
 * Секреты: wrangler secret put TELEGRAM_BOT_TOKEN
 *           wrangler secret put TELEGRAM_CHAT_ID   (например -1001234567890)
 * Опционально (тема в группе): wrangler secret put TELEGRAM_MESSAGE_THREAD_ID
 *
 * Деплой из корня проекта: npx wrangler deploy
 * Затем в форме: data-telegram-proxy-url="https://<имя>.<поддомен>.workers.dev"
 */

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
  };
}

export default {
  /**
   * @param {Request} request
   * @param {{ TELEGRAM_BOT_TOKEN?: string; TELEGRAM_CHAT_ID?: string; TELEGRAM_MESSAGE_THREAD_ID?: string }} env
   */
  async fetch(request, env) {
    const headers = corsHeaders();

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    if (request.method !== "POST") {
      return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
        status: 405,
        headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
      });
    }

    const token = env.TELEGRAM_BOT_TOKEN;
    const chatId = env.TELEGRAM_CHAT_ID;
    if (!token || !chatId) {
      return new Response(JSON.stringify({ ok: false, description: "Worker not configured" }), {
        status: 500,
        headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
      });
    }

    let json;
    try {
      json = await request.json();
    } catch (e) {
      return new Response(JSON.stringify({ ok: false, description: "Invalid JSON" }), {
        status: 400,
        headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
      });
    }

    const text = typeof json.text === "string" ? json.text.trim() : "";
    if (text.length < 1 || text.length > 4096) {
      return new Response(JSON.stringify({ ok: false, description: "Invalid text length" }), {
        status: 400,
        headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
      });
    }

    const tgBody = {
      chat_id: chatId,
      text: text,
    };

    const mtid = json.message_thread_id;
    if (mtid != null && mtid !== "") {
      const n = Number(mtid);
      if (!Number.isNaN(n)) {
        tgBody.message_thread_id = n;
      }
    } else if (env.TELEGRAM_MESSAGE_THREAD_ID != null && String(env.TELEGRAM_MESSAGE_THREAD_ID).trim() !== "") {
      const n = Number(env.TELEGRAM_MESSAGE_THREAD_ID);
      if (!Number.isNaN(n)) {
        tgBody.message_thread_id = n;
      }
    }

    const tgUrl = "https://api.telegram.org/bot" + token + "/sendMessage";
    const tgRes = await fetch(tgUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(tgBody),
    });

    const tgText = await tgRes.text();
    let tgData;
    try {
      tgData = tgText ? JSON.parse(tgText) : { ok: false };
    } catch (e) {
      return new Response(JSON.stringify({ ok: false, description: "Telegram response not JSON" }), {
        status: 502,
        headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
      });
    }

    const status = tgRes.ok && tgData.ok ? 200 : 502;
    return new Response(JSON.stringify(tgData), {
      status,
      headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
    });
  },
};
