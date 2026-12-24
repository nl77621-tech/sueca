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

Optional variables for voice and video on strict mobile networks: `TURN_URL`, `TURN_USER`, `TURN_PASS`.
