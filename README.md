# Sueca

The Portuguese card game, played live between phones in the browser. One Node process, no database, no build step.

```bash
npm install
npm start        # http://localhost:3000
npm test
```

- `shared/engine.js`: cards, rules, bots
- `shared/room.js`: one table (seats, turns, timers, scoring, renúncia). Runs on the server online and inside the phone for solo games
- `server.js`: pages, invite QR codes, WebSocket play, saves open tables to `DATA_DIR`
- `public/`: the game. Card art is drawn in `cards.js`, the score sheet in `tally.js`
- `tools/icons.mjs`: redraws the app icons and link picture

- `public/night.css`: the dark 3D look. `app.css` alone is the Portuguese tile look
- `public/signals.js`: the traditional hand signals, drawn and animated. The table option is off, partner only, or everyone
- `push.js`: turn pings (web push), with no extra packages. Players switch them on in Settings; they are off by default. The keys are made on first start and kept in `DATA_DIR` (`vapid.json`), or set `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`. On iPhone they work once the game is added to the Home Screen (iOS 16.4 or later)
- Beginner mode: `advise()` in `shared/engine.js` picks a card and the reason, from what that player can know. The sentences are the `w_` lines in `public/i18n.js`
- Pause lives in `shared/room.js` (`pause` / `resume`): the one table timer stops, and each clock is moved on by the length of the pause
- Tournaments: `shared/tourney.js` runs sign-up, the draw, brackets and standings; `server.js` seats each round at a real table (`Room.match`) and moves the winners on; `public/tour.js` draws it
- Crew and calls: `crew.js` remembers who has played a hand together (by a public id, never the player's token) and who was called to which table; `server.js` sends the notifications; `public/crew.js` draws the screens. On iPhone the Home Screen app starts with empty storage, so the page leaves a one-use key in the app's start address and the app trades it for the same player (`leaveKey` / `takeKey`)
- When a table starts (or wakes after 45 quiet minutes) the players' crew hears about it once, at most every 20 minutes and never between 23:00 and 8:00 their time (`playing` in `server.js`). Anyone with the code can look on (`{t:'watch'}`), sees no hands, and can take a bot's seat from there. The table option `watch` turns that off
- 3D table: `public/scene.js` is a three.js scene of the table, seen from your chair; it is loaded only when the player picks the 3D view (Settings, or `/?view=3d`). Your own hand stays flat HTML in `app.js`. All 40 cards exist all the time and only move; `sync` follows the game, `check` counts them and puts things right if they ever disagree. Frames are drawn only while something moves. `pace` lowers the resolution on slow phones, then returns to the flat table. The room behind is rendered and blurred once. The flat table is always underneath as the fallback
- `public/vendor/three.js`: three.js r188 cut down to what `scene.js` imports. To rebuild: an `entry.js` re-exporting those names from `three`, then `esbuild entry.js --bundle --minify --format=esm`
- The game as it was before 3D is commit `ac5ff71`
- Graphics: `public/bake.js` paints each card once at screen resolution; `public/table3d.js` draws the lit table once per screen size in WebGL and keeps the picture. Nothing is redrawn while cards move. Don't use `backface-visibility` or a 3D tilt on cards: Safari and Chrome disagree about the first, and Chrome paints the second at low resolution
- `relay/`: voice and video relay (coturn), a second Railway service reached over a TCP proxy

Voice and video go straight between phones when they can, and through the relay when they can't. The game needs `TURN_URL` (such as `turn:host:port?transport=tcp`) and the same `TURN_SECRET` as the relay. Open `/check` on any phone to test both routes.
