# Hosting Handshake on the group VM

The CS department gave Group 22 a VM: **grp22.cs.uwindsor.ca** (VPN or campus network only).
Hayden has `sudo`; everyone in the group can SSH in with their UWindsor username and password.

```
Visitors ──https──► Nginx :443 (school certificate in /etc/ssl/certs/grp22/)
                      │   WebSockets (/socket.io) passed through
                      ▼
              Node app on 127.0.0.1:3001   systemd service "handshake" (always on)
                      │
              SQLite: /var/lib/handshake/app.db  (kept across updates)
```

Every 5 minutes the VM checks GitHub `main`. New commits are pulled, built and the app
restarts. If a build fails, it goes back to the previous version and keeps running.

## One-time setup (Hayden, needs sudo)

With the VPN on, copy the script to the VM and log in (PowerShell, project folder). Replace
YOUR-USERNAME with your account on the VM. The repo is private, so the VM can't download it
from GitHub yet:

```powershell
scp deploy/setup.sh YOUR-USERNAME@grp22.cs.uwindsor.ca:~/setup.sh
ssh YOUR-USERNAME@grp22.cs.uwindsor.ca
```

On the VM:

```bash
sudo bash setup.sh
```

`setup.sh` installs Nginx, git and Node 24, creates the `handshake` user, prints a **deploy
key** to add on GitHub (repo Settings → Deploy keys → Add deploy key, write access **off**),
clones `main`, builds, and starts everything. It's safe to run again.

If it can't tell which files in `/etc/ssl/certs/grp22/` are the certificate and the key, it
lists them and stops. Run it again naming them:

```bash
sudo CERT=/etc/ssl/certs/grp22/<certificate file> KEY=/etc/ssl/certs/grp22/<key file> bash setup.sh
```

## Everyday commands (on the VM)

| What                          | Command                                             |
| ----------------------------- | --------------------------------------------------- |
| Is it running?                | `sudo systemctl status handshake`                   |
| Live logs                     | `sudo journalctl -u handshake -f`                   |
| Update now (don't wait 5 min) | `sudo systemctl start handshake-update`             |
| Update log                    | `sudo journalctl -u handshake-update -n 30`         |
| Restart                       | `sudo systemctl restart handshake`                  |
| Nginx config check / reload   | `sudo nginx -t && sudo systemctl reload nginx`      |
| Back up the database          | `sudo cp /var/lib/handshake/app.db ~/app-backup.db` |

## Settings

`/etc/handshake.env` (read by the service):

| Variable      | Value on the VM             | Why                                                                     |
| ------------- | --------------------------- | ----------------------------------------------------------------------- |
| `NODE_ENV`    | `production`                | Serve the built site from the Node server                               |
| `SERVER_PORT` | `3001`                      | Nginx forwards to this port                                             |
| `HOST`        | `127.0.0.1`                 | Only Nginx (same machine) can reach the app                             |
| `TRUST_PROXY` | `1`                         | Believe Nginx's `X-Forwarded-Proto`, so HTTPS logins get Secure cookies |
| `DB_PATH`     | `/var/lib/handshake/app.db` | Database outside the code folder                                        |

After editing it: `sudo systemctl restart handshake`.

## Files here

- `setup.sh`: the one-time installer above.
- `update.sh`: pull, build and restart (run by the timer).
- `handshake.service`: the app as a locked-down systemd service.
- `handshake-update.service`, `handshake-update.timer`: the 5-minute update check.
- `nginx.conf.template`: HTTPS, the HTTP→HTTPS redirect, and WebSocket forwarding.
