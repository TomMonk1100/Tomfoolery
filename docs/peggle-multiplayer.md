# Jungle Bounce multiplayer relay setup

Online rooms in Jungle Bounce connect over a standard WebSocket at
`wss://tommuncie.com/api/peggle`. It uses zero third-party packages: only Node 22
built-ins.

The single file to copy to your server is `server/peggle-relay.mjs`.

## Option A: Run standalone next to `/opt/livesync/api/` (easiest)

1. Copy `server/peggle-relay.mjs` to `/opt/livesync/peggle-relay.mjs`.
2. Start it under Node 22 (with systemd, pm2, or Docker):

   ```bash
   PEGGLE_PORT=8787 PEGGLE_HOST=127.0.0.1 node /opt/livesync/peggle-relay.mjs
   ```

   Quick systemd unit (`/etc/systemd/system/peggle-relay.service`):

   ```ini
   [Unit]
   Description=Jungle Bounce WebSocket relay
   After=network.target

   [Service]
   ExecStart=/usr/bin/node /opt/livesync/peggle-relay.mjs
   Environment=PEGGLE_PORT=8787
   Environment=PEGGLE_HOST=127.0.0.1
   Restart=always

   [Install]
   WantedBy=multi-user.target
   ```

   Then enable it:

   ```bash
   sudo systemctl daemon-reload && sudo systemctl enable --now peggle-relay
   ```

3. Add this block to your Caddyfile inside the `tommuncie.com` site block **before**
   the static file handler:

   ```caddyfile
   handle /api/peggle* {
     reverse_proxy 127.0.0.1:8787
   }
   ```

   Caddy upgrades WebSockets automatically. Reload Caddy:

   ```bash
   sudo systemctl reload caddy
   ```

## Option B: Mount inside your existing `/opt/livesync/api/` Node server

If you prefer not to run a second process, copy `server/peggle-relay.mjs` into
`/opt/livesync/api/` and add two lines around your existing `http.createServer`:

```js
import { attachPeggleRelay } from './peggle-relay.mjs';

const peggleRelay = attachPeggleRelay(server);
// At the top of your request handler:
if (peggleRelay.handleHttp(req, res)) return;
```

## Verify it works

```bash
curl https://tommuncie.com/api/peggle/health
```

You should get back:

```json
{"ok":true,"rooms":0,"clients":0,"uptimeSec":12}
```

Once that returns `{"ok":true,...}`, players in New York, Dallas, and on mobile
data can create 4-letter rooms, share the link, and fire simultaneously with zero
code boxes or firewall errors.
