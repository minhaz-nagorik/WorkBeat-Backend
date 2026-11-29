# Put the backend on a VPS (step by step)

Copy each command. Run them in order. `<...>` means: put your own value there.

- **Your Mac** = run on your laptop.
- **VPS** = run on the server, after you log in with `ssh`.

What you get at the end: `https://st-developer.tryworkbeat.com` runs the API, with its database on the same
server, scheduled jobs, HTTPS and nightly backups.

**Release rule: whatever is on `main` is live.** A push (or merged pull request) to `main` runs the
tests on GitHub, then deploys to the server by itself (Part 13). Work on `dev-minhaz`; merge to
`main` only what should go to customers.

---

## Part 1. Before you start

1. **Buy a VPS** (Hetzner, DigitalOcean, Vultr, ...): Ubuntu **24.04**, 2 vCPU, 4–8 GB RAM, 100 GB SSD.
   You get an **IP address** and a root login.
2. **DNS** (where `tryworkbeat.com` is managed): add an **A record** `st-developer` → the VPS IP.
   If it is Cloudflare: set it to **DNS only** (grey cloud). An orange cloud breaks the agents' pinning.
3. **Cloudflare R2**: make a new bucket for production screenshots (e.g. `workbeat-prod-screenshots`)
   and an API token for it. Write down the endpoint, access key and secret.
4. **An SSH key on your Mac.** Check:

   ```bash
   ls ~/.ssh/id_ed25519.pub
   ```

   If it says "No such file", make one (press Enter for every question):

   ```bash
   ssh-keygen -t ed25519
   ```

---

## Part 2. First login and make the server safe

**Your Mac** – log in as root (use the password or key the provider gave you):

```bash
ssh root@<VPS IP>
```

**VPS** – make your own user `deploy` and give it your SSH key:

```bash
adduser deploy                      # pick a password, Enter through the rest
usermod -aG sudo deploy
rsync --archive --chown=deploy:deploy ~/.ssh /home/deploy
```

If the provider gave you only a password (no key), do this from **your Mac** instead of the rsync line:

```bash
ssh-copy-id deploy@<VPS IP>
```

**Your Mac** – check you can log in as deploy, in a **new** terminal window:

```bash
ssh deploy@<VPS IP>
```

Works? Now, still on the **VPS** (as deploy), turn off password and root login and turn on the firewall:

```bash
sudo sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/; s/^#\?PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config
sudo systemctl restart ssh
sudo ufw allow OpenSSH
sudo ufw allow 80
sudo ufw allow 443
sudo ufw enable                     # answer y
sudo timedatectl set-timezone UTC
```

Swap space (stops crashes when memory is short):

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

From now on always log in with `ssh deploy@<VPS IP>`.

---

## Part 3. Install the software

**VPS:**

```bash
sudo apt update && sudo apt -y upgrade
sudo apt -y install git curl rsync nginx certbot python3-certbot-nginx rclone fail2ban unattended-upgrades
```

**PostgreSQL 17** (same version as your Mac; Ubuntu's own is 16):

```bash
sudo apt -y install postgresql-common
sudo /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y
sudo apt -y install postgresql-17
```

**Node 24 and pnpm:**

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo bash -
sudo apt -y install nodejs
sudo corepack enable
corepack prepare pnpm@10.0.0 --activate
node -v && pnpm -v                  # should print v24.x and 10.0.0
```

Stop automatic reboots (you choose when the server restarts):

```bash
echo 'Unattended-Upgrade::Automatic-Reboot "false";' | sudo tee /etc/apt/apt.conf.d/99no-reboot
```

---

## Part 4. Get the backend code onto the server

The repository is private, so the server needs its own read-only key for GitHub.

**VPS** – make the key and print it:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/github_backend -N ""
cat ~/.ssh/github_backend.pub
```

**GitHub (browser)**: open the WorkBeat-Backend repository → **Settings** → **Deploy keys** →
**Add deploy key**. Title `vps`, paste the line printed above, leave "Allow write access" **off**, save.

**VPS** – tell git to use that key, then download the code:

```bash
printf 'Host github.com\n  IdentityFile ~/.ssh/github_backend\n' >> ~/.ssh/config
sudo mkdir -p /opt/workbeat && sudo chown deploy /opt/workbeat
git clone git@github.com:minhaz-nagorik/WorkBeat-Backend.git /opt/workbeat/WorkBeat-Backend
                                     # answer "yes" to the github.com fingerprint question
cd /opt/workbeat/WorkBeat-Backend
git checkout main                    # production always runs main
```

**Build it:**

```bash
pnpm install --frozen-lockfile
pnpm -C apps/api build
```

No errors = the code is ready. The built app is in `apps/api/dist/`.

---

## Part 5. Database

**VPS** – make two passwords and **save them** in your password manager:

```bash
openssl rand -hex 24                 # = <OWNER_PW>   (database owner, used for migrations)
openssl rand -hex 24                 # = <API_PW>     (the API's own login)
```

Set the owner password and create the database:

```bash
sudo -u postgres psql -c "ALTER USER postgres PASSWORD '<OWNER_PW>'"
sudo -u postgres createdb workbeat
```

Small tuning for a 4 GB server:

```bash
sudo -u postgres psql -c "ALTER SYSTEM SET shared_buffers='1GB'" -c "ALTER SYSTEM SET effective_cache_size='3GB'" -c "ALTER SYSTEM SET max_connections=50"
sudo systemctl restart postgresql
```

PostgreSQL only listens on the server itself. Leave it like that.

---

## Part 6. Settings file (secrets)

**VPS** – make a system user that runs the app, a folder for files, and the settings file:

```bash
sudo useradd -r -s /usr/sbin/nologin workbeat
sudo mkdir -p /var/lib/workbeat/storage /etc/workbeat
sudo chown workbeat /var/lib/workbeat/storage
openssl rand -base64 32              # = <ENCRYPTION_KEY>  (only if starting fresh, see below)
sudo nano /etc/workbeat/api.env
```

Paste this, fill in the `<...>`, then save (`Ctrl+O`, `Enter`, `Ctrl+X`):

```ini
DATABASE_URL=postgres://wb_api:<API_PW>@localhost:5432/workbeat
ADMIN_DATABASE_URL=postgres://postgres:<OWNER_PW>@localhost:5432/workbeat
SECRETS_ENCRYPTION_KEY=<ENCRYPTION_KEY>
STORAGE_DIR=/var/lib/workbeat/storage
R2_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com
R2_ACCESS_KEY_ID=<R2 key>
R2_SECRET_ACCESS_KEY=<R2 secret>
R2_SCREENSHOTS_BUCKET=<prod bucket name>
PUBLIC_BASE_URL=https://st-developer.tryworkbeat.com
PORT=3000
RESEND_API_KEY=<same key you use now>
EMAIL_FROM="WorkBeat <noreply@tryworkbeat.com>"
PORTAL_URL=https://app.tryworkbeat.com
```

Now add `CRON_SECRET` (the value already chosen for production; this line writes it into the file):

```bash
echo "CRON_SECRET=1a5W/bhnFYgG7XBXhnKpcfltSFJ1EPSK3Opa/RkDbX0=" | sudo tee -a /etc/workbeat/api.env >/dev/null
sudo grep CRON_SECRET /etc/workbeat/api.env      # check: CRON_SECRET= followed by ~44 characters
```

> **CRON_SECRET** is the password the scheduled jobs (Part 10) send to the API; without it every cron
> call gets `401`. Part 10 copies it into `cron.env` automatically. Your local `apps/api/.env` holds
> the same value. To change it: replace the line in `api.env`, redo Part 10's first line, then
> `sudo systemctl restart workbeat-api`.

> **SECRETS_ENCRYPTION_KEY:** if you will copy your local data (Part 7, option B), use the **same**
> value as in your Mac's `apps/api/.env`. A different key makes every stored licence unreadable.

Lock the file so only the app can read it:

```bash
sudo chown workbeat /etc/workbeat/api.env && sudo chmod 600 /etc/workbeat/api.env
```

Every command below that needs the settings uses `node --env-file=/etc/workbeat/api.env`.

---

## Part 7. Fill the database (pick A or B)

### A. Start empty (clean production)

**VPS:**

```bash
cd /opt/workbeat/WorkBeat-Backend/apps/api
sudo -u workbeat node --env-file=/etc/workbeat/api.env dist/scripts/migrate.js
sudo -u postgres psql workbeat -c "CREATE ROLE wb_api LOGIN PASSWORD '<API_PW>' IN ROLE workbeat_api"
sudo -u workbeat node --env-file=/etc/workbeat/api.env dist/scripts/seed.js --staff-email <your email> --admin-name "<your name>"
```

The last line prints your staff login password **once**. Save it.

### B. Copy your local data (keeps the companies you have now)

**Your Mac** (stop your local API first so nothing changes during the copy):

```bash
cd ~/Documents/work/WorkBeat/WorkBeat-Backend
pg_dump -Fc workbeat_dev > ~/wb.dump
scp ~/wb.dump deploy@<VPS IP>:/tmp/
rsync -a apps/api/storage/agents/ deploy@<VPS IP>:/tmp/agents/
```

**VPS:**

```bash
sudo -u postgres psql workbeat -c "CREATE ROLE workbeat_api NOLOGIN"
sudo -u postgres psql workbeat -c "CREATE ROLE wb_api LOGIN PASSWORD '<API_PW>' IN ROLE workbeat_api"
sudo -u postgres pg_restore --no-owner -d workbeat /tmp/wb.dump
sudo rsync -a /tmp/agents/ /var/lib/workbeat/storage/agents/ && sudo chown -R workbeat /var/lib/workbeat/storage
cd /opt/workbeat/WorkBeat-Backend/apps/api
sudo -u workbeat node --env-file=/etc/workbeat/api.env dist/scripts/migrate.js
```

Old screenshots stay in your dev R2 bucket. Either use the same bucket in `api.env`, or copy them over
with `rclone sync`.

---

## Part 8. Run the API as a service (starts by itself, restarts on crash)

**VPS:**

```bash
sudo nano /etc/systemd/system/workbeat-api.service
```

Paste:

```ini
[Unit]
Description=WorkBeat API
After=network-online.target postgresql.service
Requires=postgresql.service

[Service]
User=workbeat
WorkingDirectory=/opt/workbeat/WorkBeat-Backend/apps/api
ExecStart=/usr/bin/node --env-file=/etc/workbeat/api.env dist/main.js
Restart=always
RestartSec=3
NoNewPrivileges=yes

[Install]
WantedBy=multi-user.target
```

Start it:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now workbeat-api
curl http://127.0.0.1:3000/health          # must answer, not "connection refused"
```

Useful commands:

| What | Command |
|---|---|
| Is it running? | `sudo systemctl status workbeat-api` |
| Live logs | `sudo journalctl -u workbeat-api -f` (Ctrl+C to stop) |
| Restart | `sudo systemctl restart workbeat-api` |
| Stop | `sudo systemctl stop workbeat-api` |

If it keeps restarting, the logs say why (usually a typo in `api.env`).

---

## Part 9. HTTPS with nginx

**VPS** – first a plain web config:

```bash
sudo nano /etc/nginx/sites-available/api
```

Paste:

```nginx
server {
  listen 80;
  server_name st-developer.tryworkbeat.com;
  client_max_body_size 300m;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 900s;
  }
}
```

Turn it on:

```bash
sudo ln -s /etc/nginx/sites-available/api /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

Get the HTTPS certificate (needs the DNS record from Part 1 to be live):

```bash
sudo certbot --nginx -d st-developer.tryworkbeat.com --key-type ecdsa --reuse-key --redirect -m <your email> --agree-tos
```

> `--reuse-key` keeps the same key forever, also on automatic renewals. The agents pin this key.
> **Never** run certbot for this domain without `--reuse-key`.

Check from **your Mac**:

```bash
curl https://st-developer.tryworkbeat.com/health
```

---

## Part 10. Scheduled jobs (cleanup, digests, ...)

**VPS:**

```bash
# copies CRON_SECRET from api.env, so both files always hold the same value
{ echo 'API_URL=http://127.0.0.1:3000'; sudo grep '^CRON_SECRET=' /etc/workbeat/api.env; } | sudo tee /etc/workbeat/cron.env >/dev/null
sudo chmod 600 /etc/workbeat/cron.env
sudo cp /opt/workbeat/WorkBeat-Backend/db/cron/workbeat-cron@* /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now workbeat-cron@usage-summary.timer workbeat-cron@token-expiry.timer workbeat-cron@alert-digest.timer workbeat-cron@cleanup.timer
systemctl list-timers 'workbeat-cron@*'      # shows when each runs next
sudo systemctl start workbeat-cron@token-expiry.service && sudo journalctl -u workbeat-cron@token-expiry -n 5
```

The last line should show a JSON answer, not `401`.

---

## Part 11. Nightly backups

**VPS** – connect rclone to R2 (make a **separate** bucket `workbeat-backups` first):

```bash
rclone config
# n (new) → name: r2 → storage: s3 → provider: Cloudflare → enter key + secret
# → endpoint: https://<account_id>.r2.cloudflarestorage.com → accept the rest
```

The backup script:

```bash
sudo nano /usr/local/bin/wb-backup
```

```sh
#!/bin/sh
set -e
d=$(date -u +%F)
mkdir -p /var/backups/workbeat
sudo -u postgres pg_dump -Fc workbeat > /var/backups/workbeat/db-$d.dump
tar -C /var/lib/workbeat/storage -czf /var/backups/workbeat/agents-$d.tgz agents
rclone --config /home/deploy/.config/rclone/rclone.conf copy /var/backups/workbeat r2:workbeat-backups/
find /var/backups/workbeat -mtime +3 -delete
rclone --config /home/deploy/.config/rclone/rclone.conf delete r2:workbeat-backups --min-age 30d
```

```bash
sudo chmod 700 /usr/local/bin/wb-backup
sudo /usr/local/bin/wb-backup                       # test it now
echo '0 3 * * * root /usr/local/bin/wb-backup' | sudo tee /etc/cron.d/wb-backup
```

Also keep a copy of `/etc/workbeat/api.env` in your password manager. Without
`SECRETS_ENCRYPTION_KEY` a database backup is useless.

**Test a restore once** (a backup you never restored is not a backup):

```bash
sudo -u postgres createdb restore_test
sudo -u postgres pg_restore -d restore_test /var/backups/workbeat/db-$(date -u +%F).dump
sudo -u postgres psql restore_test -c "SELECT count(*) FROM companies"
sudo -u postgres dropdb restore_test
```

---

## Part 12. Check everything

**Your Mac:**

```bash
cd ~/Documents/work/WorkBeat/WorkBeat-Backend
BASE_URL=https://st-developer.tryworkbeat.com pnpm -C apps/api smoke
```

Then by hand:

- [ ] Admin console (with `API_BASE_URL=https://st-developer.tryworkbeat.com`) can log in.
- [ ] An invite email arrives.
- [ ] One Mac and one Windows agent enroll and show online.
- [ ] Add an uptime check (UptimeRobot, free) on `https://st-developer.tryworkbeat.com/health`.

---

## Part 13. Auto deploy: push to `main` = live

How it works: you push to `main` → GitHub runs the tests → if they pass, GitHub logs in to the
server with a key that can do **only one thing** (run `wb-deploy`) → the server pulls `main`, builds,
backs up, migrates, restarts and checks `/health`. If anything fails, it goes back to the previous
version by itself.

### 13.1 The deploy script

**VPS:**

```bash
sudo nano /usr/local/bin/wb-deploy
```

Paste:

```sh
#!/bin/sh
# Deploys origin/main. Run by GitHub Actions over SSH, or by hand: sudo wb-deploy
set -eu
APP=/opt/workbeat/WorkBeat-Backend
exec 9>/run/wb-deploy.lock
flock -n 9 || { echo "another deploy is running"; exit 1; }

as_deploy() { sudo -u deploy -H sh -c "cd $APP && $1"; }
build() { as_deploy 'pnpm install --frozen-lockfile && pnpm -C apps/api build'; }
migrate() { cd $APP/apps/api && sudo -u workbeat node --env-file=/etc/workbeat/api.env dist/scripts/migrate.js; }
healthy() { for i in 1 2 3 4 5 6 7 8 9 10; do sleep 2; curl -fsS http://127.0.0.1:3000/health >/dev/null && return 0; done; return 1; }
rollback() { echo "FAILED: $1, going back to $old"; as_deploy "git reset -q --hard $old"; build; systemctl restart workbeat-api; exit 1; }

old=$(as_deploy 'git rev-parse HEAD')
as_deploy 'git fetch -q origin main && git reset -q --hard origin/main'
new=$(as_deploy 'git rev-parse HEAD')
[ "$old" = "$new" ] && { echo "already live: $new"; exit 0; }
echo "deploying $old -> $new"

build || rollback "build"
/usr/local/bin/wb-backup                 # database backup before any migration
migrate || rollback "migration"
systemctl restart workbeat-api
healthy || rollback "health check"
echo "live: $new"
```

Make it run as root, editable only by root, and let `deploy` start it without a password:

```bash
sudo chown root:root /usr/local/bin/wb-deploy && sudo chmod 755 /usr/local/bin/wb-deploy
echo 'deploy ALL=(root) NOPASSWD: /usr/local/bin/wb-deploy' | sudo tee /etc/sudoers.d/wb-deploy
sudo chmod 440 /etc/sudoers.d/wb-deploy && sudo visudo -c
sudo wb-deploy                            # try it once by hand: "already live: ..."
```

### 13.2 A key for GitHub (can only deploy)

**Your Mac:**

```bash
ssh-keygen -t ed25519 -f ~/gh_deploy -N "" -C github-deploy
cat ~/gh_deploy.pub                        # copy this line
ssh-keyscan -t ed25519 <VPS IP>           # copy this line too (the server's fingerprint)
```

**VPS** – add the key, locked to the deploy command only:

```bash
nano ~/.ssh/authorized_keys
```

Add one new line at the end (`command=...` then a space then the pasted key):

```
command="sudo /usr/local/bin/wb-deploy",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty ssh-ed25519 AAAA... github-deploy
```

With this key nobody can open a shell on the server. It can only start a deploy.

### 13.3 GitHub secrets

GitHub → WorkBeat-Backend → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**:

| Name | Value |
|---|---|
| `DEPLOY_HOST` | the VPS IP |
| `DEPLOY_SSH_KEY` | everything in `~/gh_deploy` (the file **without** `.pub`), including the BEGIN/END lines |
| `DEPLOY_KNOWN_HOSTS` | the `ssh-keyscan` line from 13.2 |

Then delete the key from your Mac (GitHub has it now):

```bash
rm ~/gh_deploy ~/gh_deploy.pub
```

### 13.4 The workflow file

It lives in the repository at `.github/workflows/deploy.yml`: tests on every push to `main`,
then the deploy. Commit it to `main` **after** 13.1–13.3 are done, or the first run fails.

### 13.5 Protect `main`

GitHub → **Settings** → **Branches** → **Add rule** for `main`: require a pull request and
require the `test` check to pass. Then nothing reaches customers without a review and green tests.

### 13.6 Daily use

| You want | Do |
|---|---|
| Release | Merge `dev-minhaz` into `main` (pull request). Watch it in GitHub → **Actions** |
| See what is live | VPS: `cd /opt/workbeat/WorkBeat-Backend && git log -1 --oneline` |
| Deploy again by hand | GitHub → Actions → deploy → **Run workflow**, or VPS: `sudo wb-deploy` |
| Undo a bad release | Revert the commit on `main` and push. The revert deploys like any change |

The API is down for 2–3 seconds during each restart. Agents retry by themselves.

Migrations are never undone. Every migration must work with the old **and** the new code, because a
rollback runs the old code on the migrated database. Fix a wrong migration with a new one.

---

## When something is wrong

| Problem | Look at |
|---|---|
| API not answering | `sudo systemctl status workbeat-api`, then `sudo journalctl -u workbeat-api -n 50` |
| "Invalid environment: X" in the logs | variable X in `/etc/workbeat/api.env` is missing or wrong |
| 502 Bad Gateway in the browser | nginx is fine, the API is down: see the first row |
| HTTPS error | `sudo certbot certificates`; DNS must point to this server |
| Disk full | `df -h`; old backups in `/var/backups/workbeat`; `sudo journalctl --vacuum-size=500M` |
| Cron job 401 | `CRON_SECRET` differs between `api.env` and `cron.env` |
