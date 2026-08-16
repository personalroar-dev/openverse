# Openverse

A self-hostable Miiverse replacement that the **Wii U** and **Nintendo 3DS** Miiverse
applets can talk to directly. It implements the pieces the consoles actually use:

- the discovery document at `/v1/endpoint` that tells the applet where everything lives,
- the `olv` XML API (communities, posts, replies, empathy, people),
- console authentication via `X-Nintendo-ServiceToken` and `X-Nintendo-ParamPack`,
- two separate web UIs — a Wii U portal and a narrow 3DS (`ctr`) portal — written in
  markup the 2012-era console browsers can actually parse.

Posts, replies, "Yeah!"s, drawings, screenshots, profiles, community follows and user
follows all work from the console UI and from a desktop browser.

## Requirements

- Node.js 20 or newer
- A C toolchain (for `better-sqlite3`)

## Local development

```bash
npm install
npm run seed     # a few communities and posts to look at
DEV_AUTH=true npm run dev
```

Then open <http://localhost:8080/>. With `DEV_AUTH=true` any request without a service
token is treated as `DEV_AUTH_PID`, which is what makes the portal usable from a desktop
browser. Never enable it on a public deployment.

To emulate a console instead, mint the two headers the applet sends:

```bash
npm run token -- --pid 1000001 --platform 3ds
curl -H "Host: ctr.olv.nintendo.net" \
     -H "X-Nintendo-ServiceToken: ..." \
     -H "X-Nintendo-ParamPack: ..." \
     http://localhost:8080/
```

Other scripts: `npm run build`, `npm start`, `npm run lint`, `npm run typecheck`, `npm test`.

## Configuration

All settings come from the environment; see [.env.example](.env.example).

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | HTTP port |
| `OPENVERSE_DATA_DIR` | `./data` | SQLite database and uploaded images |
| `DISCOVERY_HOST` | `discovery.olv.nintendo.net` | Host serving `/v1/endpoint` |
| `API_HOST` | `api.olv.nintendo.net` | Host serving the XML API |
| `PORTAL_HOST` | `portal.olv.nintendo.net` | Host serving the Wii U UI |
| `CTR_HOST` | `ctr.olv.nintendo.net` | Host serving the 3DS UI |
| `PUBLIC_SCHEME` | `https` | Scheme advertised to the console |
| `SERVICE_TOKEN_SECRET` | dev value | HMAC key shared with the account server |
| `DEV_AUTH` | `false` | Accept unauthenticated requests as a fixed account |
| `DEV_AUTH_PID` | `1000000` | Account used by `DEV_AUTH` |

Every service runs in one process and is selected by `Host`, exactly as the consoles
expect. When the host is unknown (local development) the service is picked from the
path and user agent instead.

## Deployment

```bash
cp .env.example .env      # set SERVICE_TOKEN_SECRET
mkdir -p deploy/certs     # fullchain.pem + privkey.pem
docker compose up -d --build
```

[`deploy/nginx.conf`](deploy/nginx.conf) terminates TLS with the old protocols and
ciphers the consoles require and proxies every Miiverse host to the app.

## Console setup

1. **DNS.** Point the four `*.olv.nintendo.net` hostnames at your server. See
   [`deploy/dnsmasq.conf`](deploy/dnsmasq.conf), then set that resolver as the DNS
   server in the console's internet settings.
2. **Certificates.** The consoles pin Nintendo's CA, so plain self-signed certificates
   are rejected. Either patch the console's SSL verification (Inkay/Nimbus on Wii U,
   an equivalent patch on 3DS) and install your own CA, or terminate TLS with a
   certificate the console already trusts.
3. **Accounts.** Openverse does not mint service tokens; it verifies them. Point your
   account server (for example a Pretendo-style NNID server) at the same
   `SERVICE_TOKEN_SECRET`. Any console presenting a valid token gets a profile created
   on first contact.
4. Open the Miiverse applet. It fetches `/v1/endpoint`, then loads the portal for its
   platform.

Only the console UIs are language-restricted by the applet; the same server can also be
browsed from a desktop browser for moderation.

## Service token format

`X-Nintendo-ServiceToken` is base64 (Nintendo's URL-safe alphabet) of:

```text
offset  0  u32be  principal id
offset  4  u64be  title id
offset 12  u64be  issued at, milliseconds
offset 20  u64be  expires at, milliseconds
offset 28  32     HMAC-SHA256 of the preceding 28 bytes, keyed with SERVICE_TOKEN_SECRET
```

Tokens are rejected when the signature does not verify or the expiry has passed.

## Layout

```text
src/auth        service token + ParamPack parsing, console auth middleware
src/services    discovery, XML API, and the shared portal/ctr web router
src/models      SQLite access for users, communities, posts
views/portal    Wii U templates
views/ctr       3DS templates
public/         legacy-safe CSS and ES5 JavaScript per platform
deploy/         nginx TLS front end and dnsmasq example
```

## Legal

Openverse is an independent reimplementation for private servers. It ships no Nintendo
code or assets, and it is not affiliated with or endorsed by Nintendo. Licensed under
AGPL-3.0-only.
