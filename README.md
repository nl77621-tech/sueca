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
- `relay/`: voice and video relay (coturn), a second Railway service reached over a TCP proxy

Voice and video go straight between phones when they can, and through the relay when they can't. The game needs `TURN_URL` (such as `turn:host:port?transport=tcp`) and the same `TURN_SECRET` as the relay. Open `/check` on any phone to test both routes.
