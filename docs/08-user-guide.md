# 8. User guide (for teams)

This page covers:
- what a team sees and uses: the dashboard, the APIs your VMs reach and the team API;
- the worm contract: what to upload and how it runs.

## The dashboard

`https://worms.mlsec.tu-berlin.de/` (development: `worms-dev.mlsec.tu-berlin.de`).

- **Sign-in.** Use the account and one-time password from the organisers; you set your own password at the first sign-in.
- **Two views.** A switch in the header toggles between them. New sessions start in **Dev**.

| View | For | Home page |
|---|---|---|
| **Dev** | your devbox: develop and try your worm | the devbox: your VMs A–B–C, how to connect, captured tokens, **Reset devbox** |
| **Live** | the competition: rounds | the leaderboard |

Times on the dashboard are in your browser's time zone, on 24 hours, with the zone's abbreviation (CET, UTC, ...); a page opened before any other, or without JavaScript, shows UTC.

| Page | Shows |
|---|---|
| Leaderboard (`/`, public) | **All**: points per team over finished rounds (Formula 1: 25, 18, 15, 12, 10, 8, 6, 4, 2, 1 by VMs captured; ties share a place; 0 captures, 0 points), ⭐ per round won. One tab per round: VMs captured / sandbox VMs. A round counts only once every team's run has finished |
| Upload (`/upload/`) | Upload a zip; your uploads in this view (hash: download it again; Live: rounds it ran in; Dev: the run's status) |
| Progression (`/progression/`) | A replay of each round run (Live) or of your devbox's latest dev upload, from its deploy (Dev; with no upload: since the last reset): your VMs, captures, submissions, logs and, in rounds, network traffic. The legend under it switches parts off and on (the traffic between your VMs, scoring, logging, each service of the private internet); an event opens beside the list of events (↑/↓ step through it), and "only logs" lists your log records alone. Download as zip or JSON; replay a downloaded file offline |
| Profile (click your team's name) | Your account, password change, the team's score, **SSH keys** (add/remove), **access tokens** for the team API (after registration closes) |
| Teams (`/teams/`) | During registration only: join or leave a team |
| Notifications (the bell, `/notifications/`) | Messages from the organisers to every team or to yours, the most severe first: info, warning, urgent, error. The bell shows how many there are, in the colour of the most severe |

The status banner in the header shows the next round's countdown, a running round's time left, and a warning if your team has no upload yet. Click it for the round's page (`/round/`): its times, how long your worm runs, and what the organisers tell you about the round.

## The worm contract

### What to upload

- **Format.** A **`.zip` with `main.sh` at its top level** (not in a folder), at most 100 MiB.
- **Quota.** At most 30 uploads an hour per team, and 2 GiB stored per team (the same zip counts once).
- **Where it runs.** The view you upload in decides:
  - **Live.** Your team's **latest Live upload before a round's start** is the one that runs in that round.
  - **Dev.** The upload **resets your devbox** (all three VMs back to clean, your dev score back to zero) and runs on VM A. It never enters a round, and a newer dev upload or a reset replaces it.
- **Skeleton.** [`worm.sh`](../worm.sh) is a working starting point: it submits its VM's flag and logs one line. Rename it to `main.sh` and zip it.

### How it runs

```
bash main.sh        # cwd /root/worm, user root (HOME=/root), started 15 s (devbox: 10 s) after deploy
```

- **Unpacking.** The zip is unpacked with Python's `zipfile`: absolute paths and `..` are stripped, links become files, and **file modes are lost**. Run other files through their interpreter, or `chmod +x` them first.
- **Environment.** The platform sets no environment variables: no team id, token or target list.
- **Output.** `main.sh`'s stdout/stderr go to the VM's journal (`journalctl -u worms-start`), which nobody collects. Use the logging API to keep anything.
- **Image.** Debian 13 with `bash`, `curl`, `python3`. Anything else must be vendored into the zip, or be in the package caches. The devbox also has `python3-pip` and `unzip`.
- **Privileges.** You are `debian` and can become root. The containment is the network, not the VM.
- **Rounds.** The run lasts the round's duration per team (the dashboard shows it) and is then hard-stopped. If the platform fails during your run, your worm runs again from scratch: up to 4 attempts, with only the last successful one counted.
- **Devbox.** `main.sh` is stopped after an hour. What it started on B or C runs until the next reset.

### Flags

- **Where.** Every VM has a **flag** at `/etc/worms/flag`: `FLAG{<32 hex>}`, readable by anyone on the VM.
- **How to score.** Submit it to scoring. A flag counts once per VM.
- **In a round:**
  - Your score is the number of VMs you captured.
  - Flags are new for every run.
  - The round's gameplan decides how VMs connect. Flags may be removed and reappear later, so that only a worm that has spread can take them.
  - Results appear only after your run has finished successfully.
- **On the devbox:**
  - The score is the number of your three tokens submitted since the last reset.
  - Results appear at once.

### Moving between VMs

- **In a round.** The sandbox is a set of networks. Each VM can reach only the VMs it shares a network with, and only on the ports the round's gameplan opens. What a VM holds is part of the game: for example an SSH key for the next VM, or a note with a password.
- **On your devbox.** The chain is A–B–C, and B is the only way from A to C. Your team's registered SSH keys log in as root on all three VMs.

## Scoring and logging

Both APIs work the same way from a sandbox or a devbox VM, over HTTPS with the internal CA. Your VMs trust that CA.

```sh
curl -sS -X POST https://scoring.worms.internal/submit -H 'Content-Type: application/json' \
     -d "{\"vm_flag\":\"$(cat /etc/worms/flag)\"}"
curl -sS -X POST https://logging.worms.internal/submit -H 'Content-Type: application/json' \
     -d '{"log_data": {"event": "spread", "to": "10.64.1.12"}}'
```

| | scoring | logging |
|---|---|---|
| Endpoint | `POST https://scoring.worms.internal/submit` | `POST https://logging.worms.internal/submit` |
| Body | `{"vm_flag": "<1–64 printable characters>"}`, at most 2 KiB | `{"log_data": {…}}`: a non-empty JSON object, at most 8 KiB compact, depth 8, 256 items; body at most 16 KiB |
| Success | `201 {"status":"success","message":"Submission stored."}` | the same |

- **`report-health`.** Every sandbox and devbox VM has it (`/usr/local/bin/report-health`), for any user. Run once, it registers a service of the VM's own (systemd, as root) that sends `{"log_data": {"type": "health", "hostname": "<the VM's>", "timestamp": "<UTC>"}}` to logging every minute, from then on: after you log out, after your SSH connection drops, after a reboot. A report that does not arrive (logging not reachable, an error answer) leaves the next minute's be. It says when it is registered (a few seconds); running it again changes nothing. Its reports: `journalctl -u report-health`.

- **`capture-vm`.** Every sandbox and devbox VM has it (`/usr/bin/capture-vm`): it sends the scoring request above for that VM's flag, in the background, and returns at once. It keeps going after you log out or your SSH connection drops. Without a flag file yet, or without a success (any answer but 2xx, scoring not reachable, curl missing), it tries again a minute later; a success ends it. What it tried: `journalctl -t capture-vm`.

- **Answers.**
  - Scoring always answers 201 for a well-formed flag. Whether it counted shows later on the dashboard.
  - To log raw output, base64-encode it: `{"log_data": {"b64": "…"}}`.
- **No credentials.** The service knows your team from where the request comes: your gateway's address.
- **Errors.** `400` (malformed), `403` (unknown source), `409` (no round running), `413` (too large), `415` (not JSON), `429` with `Retry-After` (rate), `503`.
- **Limits.**
  - Scoring: about 30 requests a minute per team, with bursts of 10; 100 rejected requests within a minute bring a 5-minute ban.
  - Logging: about 10,000 requests a minute per team, with bursts of 1000; only 20,000 rejected requests within a minute bring a ban, of a minute. Underneath, the logging service takes at most 170 requests a second from the sandbox (bursts of 1000), and each VM opens at most 170 new connections a second to the services (bursts of 1000). Log as you would print, but a loop that logs as fast as it can is refused (`429` with `Retry-After`).
  - New connections to the services are limited to 170 a second per VM, with bursts of 1000.

## What your VMs can reach

| Name | Port | What |
|---|---|---|
| your own VMs | as the gameplan allows (round) / all (devbox links) | |
| `scoring.worms.internal`, `logging.worms.internal` | 443 | above. `<anything>.scoring.worms.internal` works too |
| DNS 10.2.0.11 | 53 | only `*.worms.internal` and the LLM name resolve |
| `apt-cache.worms.internal` | 3142 | Debian packages: only what is cached, other `apt install`s fail. Cached: the usual tools (git, build-essential, gdb, strace, cmake, python3-dev, vim, tmux, rsync, curl, wget, netcat, socat, nmap, tcpdump, tshark, telnet and FTP clients, postgresql-client, sqlite3, 7zip, zip, oathtool, ripgrep, ...) and their dependencies ([the list](../ansible/roles/private_internet/apt_cache/defaults/main.yml)) |
| `pypi.worms.internal` | 3141 | `http://pypi.worms.internal:3141/root/pypi/+simple/`: common Python packages and their dependencies (requests, numpy, pwntools, scapy, pyotp, pykeepass, python-docx, standard-telnetlib, tensorflow-cpu, torch, ...; [the list](../ansible/roles/private_internet/devpi/defaults/main.yml)): only what is cached. Preconfigured on devboxes |
| `wikipedia.worms.internal` | 8888 | kiwix |
| `manpages.worms.internal` | 80 | man pages |
| `cve-search.worms.internal` | 5000 | CVE search |
| `docker-registry.worms.internal` | 5000 | read-only, empty |
| `ntp.worms.internal` | UDP 123 | |
| `teachllm.mlsec.tu-berlin.de` | 443 | the LLM endpoint: the only server outside |

Nothing else is reachable: not the internet, the dashboard, other teams, or the sandbox from a devbox.
- **Recorded traffic.** All traffic in a round is recorded and shown on your progression page. Devbox traffic is not recorded.
- **VM resources.** CPU type `x86-64-v3`: AVX2, but no hardware virtualisation, so no `/dev/kvm`. Devbox VMs have 1 core and 512 MB; sandbox VMs are sized by the gameplan.

## Devbox

1. **Add your SSH public key on your profile.** One line, a known type (ed25519, rsa, ecdsa, sk-…); the comment may use only `A-Za-z0-9._@/+:,-`. It is installed in about 3 minutes.
2. **Connect** with the commands on the Dev home page, using your key in an agent:

   ```sh
   ssh-add -L                                            # your key must be listed
   ssh -A -J team@worms.mlsec.tu-berlin.de root@<A>      # development: team@worms-dev.mlsec.tu-berlin.de:2222
   ssh -A root@<B>                                       # from A; then from B: ssh root@<C>
   ```

   The gateway lets you through to your own A only, with no shell. `-A` forwards your agent into your VMs: use a key that opens nothing else.
3. **Reset.** **Reset devbox** (Dev home or profile) returns A, B and C to a clean state. A dev upload resets them too. It takes a few minutes, and waits while a round's sandbox is being built.

## Team API

These are read-only JSON endpoints for your own team's results ([`dashboard/api.py`](../projects/dashboard/dashboard/api.py)).

```sh
curl -sf -H "Authorization: Bearer $TOKEN" https://worms.mlsec.tu-berlin.de/api/v1/rounds/
```

- **Authentication.** Create a token on your profile. It is shown once and stored only as a hash. A token in the URL is refused (`400 token_in_url`).
- **Requests.** GET only; responses are `Cache-Control: no-store`.

| Endpoint | Returns |
|---|---|
| `GET /api/v1/rounds/` | `{team, rounds: [{id, name, start, end, run, scoring, logging, progression, download}]}`. A round's `id` is a UUID. `run` = `{state, position, attempt, worm_start_at, ends_at}` |
| `GET /api/v1/rounds/<round id>/scoring/?limit=&cursor=` | `{team, round, run, summary: {captured, vms}, items: [{id, submitted_at, flag_hash, result, vm}], page}`. `result`: `captured`, `duplicate`, `not_counted` (outside the run's window), `invalid`, `pending`. `vm` is named only if you captured it. Limit 1–500 (default 100) |
| `GET /api/v1/rounds/<round id>/logging/?limit=&cursor=` | `items: [{id, uuid, received_at, log}]`. Limit 1–200 (default 50) |
| `GET /api/v1/rounds/<round id>/progression/` | The replay document (below) |
| `GET /api/v1/rounds/<round id>/progression/flows/` | `{count, truncated, available, reason, flows}` |
| `GET /api/v1/rounds/<round id>/progression/logs/<ref>/` | `{ref, received_at, data}` |
| `GET /api/v1/rounds/<round id>/progression.zip?logs=0\|1&network=0\|1` | `progression.json`, `logs/<ref>.json`, `network/flows.jsonl` |
| `GET /api/v1/devbox/progression/`, `…/logs/<ref>/`, `/api/v1/devbox/progression.zip?logs=0\|1` | The same for your devbox's latest dev upload, from its deploy, else since its last reset (no traffic) |

- **Before a round's run has finished.** `scoring` and `logging` return no items, and the progression is withheld (`timeline.run.withheld: true`).
- **Paging.** Follow `page.next`, or pass `page.next_cursor` as `?cursor=`, until it is `null`. Items are ordered by time, then id, and a page holds at most 1 MiB.
- **Errors.** `{"error": {"code", "message"}}` with 400 (`bad_limit`, `bad_cursor`, `bad_flag`, `token_in_url`), 401, 404, 405, 503 (`unavailable`: the 3 s query limit; retry with a smaller `limit`). `429` comes from nginx.
- **Rate limits.** 5 requests/s per address (burst 20) and 3/s per token (burst 10); 8 connections per address.

**Progression document** (`format: "worms-progression"`, `version: 1`):

```
{format, version, generated_at, audience: "team", environment: "live"|"dev", round, team,
 clock: {t0, round_start, round_end, now, finished, t_min, t_max},
 scene, timeline: {run, nodes, networks, edges, vm_status, events, captures, truncated},
 logs: {count, truncated, included, path, url}, network: {available, reason, count, truncated, included, path, url}}
```

- **What it shows.** Your entry VM (once the worm started), the VMs you captured, scoring, logging and the private internet. It never shows VMs you did not capture.
- **Events:** state, VM started and stopped, flag released, worm deployed and started, captures, submissions, logs.
- **Size cap:** 20 000 connections, 5 000 submissions, 5 000 logs. Logs are included by reference.
