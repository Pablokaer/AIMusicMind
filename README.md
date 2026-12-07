# Find it in store: 3D shop map + AI shopping assistant

A web app for shop customers: search or browse the catalog, see each instrument on a 3D map of the shop ("Column 2 · Position 19"), and ask an AI assistant by **text or voice** for help choosing.

- **Text:** OpenAI `gpt-6.2-sol` through the Responses API, with function tools.
- **Voice:** OpenAI `gpt-live-1.1` over WebRTC (`/v1/live/sessions`). Product questions are delegated to a backend model with the same tools.
- **Grounding:** the assistant can only see products through its tools, and the tools only return products with stock **INSTORE** (shop floor) or **INSTORAGE** (stockroom). The server also drops any product id that isn't in stock and rejects replies that name a guitar brand the shop doesn't carry.
- **Staff map editor** at `/#staff` (needs the staff code): floor plan, walls, islands, entrance, displays with 3 levels and sections, guitar facing.

## Run it

Requires Node 20 or newer.

```bash
npm install
cp .env.example .env      # then fill in OPENAI_API_KEY and ADMIN_TOKEN
npm start                 # http://localhost:3000
```

Node 20.6+ can load the file directly: `node --env-file=.env server/index.js`. With `npm start`, set the variables in your shell or hosting dashboard instead.

Without `OPENAI_API_KEY` the app runs in **demo mode**: text chat becomes a simple keyword search and voice is off. That's useful for checking the map and stock before going live.

With Docker:

```bash
docker build -t instore-assistant .
docker run -p 3000:3000 --env-file .env -v $(pwd)/data:/app/data instore-assistant
```

Keep `data/` on a persistent volume: it holds `store.db` (stock, maps).

## Stock: INSTORE and INSTORAGE

On first start the database is seeded from `data/catalog.json` (214 instruments from the musicminds.ie catalog, 6 Dec 2026) with **demo stock**: 162 on the floor, the rest in the stockroom. Replace it with your real numbers:

```bash
npm run import-stock -- stock.csv
```

`stock.csv` columns: `id,instore,instorage` (a header row is optional). `id` is the product id from the catalog. Items with 0 in both columns disappear from the app and from the assistant.

Staff can also update stock over the API (send `Authorization: Bearer <ADMIN_TOKEN>`):

- `PUT /api/stock/:id` with body `{"instore":1,"instorage":3}`
- `POST /api/stock/import` with a CSV body
- `GET /api/stock` lists every product with its counts

Products on the floor (`instore > 0`) fill the live map's guitar spots by category. Products only in storage show "In the stockroom, ask staff".

## Staff: map editor

Open `/#staff`, enter the `ADMIN_TOKEN` as the staff code, then edit and **Save**. **Use in store finder** makes a map the one customers see. Customers never see the editor tab.

## Production checklist

- **Key safety:** `OPENAI_API_KEY` stays on the server. The browser only ever receives a WebRTC SDP answer.
- **Rate limits:** set per IP in `.env` (`CHAT_PER_MIN`, `VOICE_SESSIONS_PER_10MIN`). Behind a proxy or load balancer, set `TRUST_PROXY` so limits see real client IPs.
- **Voice cost control:** voice sessions are billed while connected. The page ends a voice chat after 10 minutes, and stops it when the panel closes.
- **Spend limits:** set a monthly budget and usage alerts in the OpenAI dashboard.
- **Abuse tracking:** each request carries a hashed, anonymous per-browser id (`safety_identifier` / `OpenAI-Safety-Identifier`), as OpenAI recommends.
- **Scaling:** SQLite in WAL mode handles many concurrent readers on one server. For several servers, move `server/db.js` to Postgres.
- **Data retention:** chat requests use `store: false`, so OpenAI does not keep them as stored responses.
- **HTTPS:** serve over HTTPS; browsers only allow the microphone on secure pages.

## Things to verify with your key

The voice data-channel event names follow OpenAI's GPT-Live docs as of December 2026. Two parts are less certain:

- **Transcript events:** the page matches any event whose type contains `transcript`.
- **Tool-call events:** the page reads `response.event` → `response.output_item.done` → `function_call`, answers with `response.item.create` + `response.create`, and continues on `response.completed`, with a 1.5 s fallback.

Test one voice conversation end to end after adding the key. If tools don't trigger, check the browser console for the event types you receive.

Models and voice are set in `.env`: `TEXT_MODEL`, `VOICE_MODEL`, `VOICE_BACKEND_MODEL`, `VOICE_NAME`.

## Files

```
server/index.js      routes, rate limits, staff auth, static files
server/ai.js         prompts, text chat tool loop + brand check, voice session
server/catalog.js    stock-aware catalog, map positions, the AI's tools
server/db.js         SQLite schema + first-run seed
server/stock.js      CSV stock import
public/              the app (3D finder, map editor, assistant widget, photos, 3D textures)
public/js/guitar3d.js  3D guitar models built from each photo's outline
public/tex-hd/       HD photos shown when a guitar is selected (built by scripts/build-hd-textures.py)
data/catalog.json    products (seed)
```

## HD guitar photos

When a customer selects a guitar, the map shows its photo in high resolution (`public/tex-hd/`, about 1500 px tall) instead of the 512 px texture. To rebuild them, for example after adding products (needs Python with Pillow and numpy):

```
python -P scripts/build-hd-textures.py            # all items; only missing photos are downloaded
python -P scripts/build-hd-textures.py --only ID,ID
```

It downloads each product's main photo from the shop's CDN into `data/hd-src/` (cache, not deployed), crops it to the same box as the 512 px texture, checks the match, and writes `public/tex-hd/<id>.jpg` and `index.json`. Items whose photo does not match are listed and keep the 512 px texture.

