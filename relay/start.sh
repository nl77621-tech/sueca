#!/bin/sh
# Voice and video relay for phones that cannot reach each other directly.
# Phones connect over TCP; it will only pass traffic between its own callers, never to other machines.
[ -n "$TURN_SECRET" ] || { echo "TURN_SECRET is missing"; exit 1; }
IP=$(hostname -I | tr ' ' '\n' | grep -E '^[0-9]+\.' | head -1)
EXTRA=""
[ -n "$IP" ] || { IP=127.0.0.1; EXTRA="--allow-loopback-peers"; }
echo "relay address $IP"
exec turnserver -n --log-file=stdout --simple-log --no-cli --no-tls --no-dtls --no-udp \
  --listening-port="${RELAY_PORT:-3478}" --relay-ip="$IP" --min-port=50000 --max-port=60000 \
  --fingerprint --use-auth-secret --static-auth-secret="$TURN_SECRET" --realm=sueca \
  --no-multicast-peers --allowed-peer-ip="$IP" --denied-peer-ip=0.0.0.0-255.255.255.255 --denied-peer-ip=::-ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff \
  --user-quota=16 --total-quota=240 --max-bps=120000 --stale-nonce=600 --pidfile=/tmp/turn.pid $EXTRA
