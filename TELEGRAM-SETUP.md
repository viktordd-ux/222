# Автоотправка анкеты (без ручной почты)

Нужен **один** из вариантов — что настроите первым.

## Вариант A — письмо на почту (Formspree, проще всего)

1. Зайдите на [formspree.io](https://formspree.io), зарегистрируйтесь.
2. **New Form** → укажите почту (например `dikikh01@gmail.com`), где хотите получать анкеты.
3. Скопируйте URL формы вида `https://formspree.io/f/xxxxxxxx`.
4. В **`index.html`** в теге формы вставьте:
   ```html
   data-formspree-endpoint="https://formspree.io/f/xxxxxxxx"
   ```
5. Залейте сайт на GitHub Pages. Гость нажимает «Отправить» — письмо уходит **само**.

`data-telegram-proxy-url` оставьте пустым, если используете только Formspree.

## Вариант B — сообщения в Telegram (Cloudflare Worker)

Токен бота **не** хранится в HTML, только в секретах Worker.

1. `npx wrangler login`
2. `npx wrangler secret put TELEGRAM_BOT_TOKEN`
3. `npx wrangler secret put TELEGRAM_CHAT_ID`
4. `npx wrangler deploy`
5. В форме: `data-telegram-proxy-url="https://…workers.dev"`

Если заданы **и** Formspree, **и** Telegram — сначала уходит в Telegram, при ошибке сети возможен повтор (см. код).

## Папка `workers/`

Файл прокси: `workers/telegram-rsvp.js` + `wrangler.toml`.
