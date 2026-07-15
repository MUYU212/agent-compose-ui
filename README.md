# agent-compose-ui

Web UI for [agent-compose](https://github.com/chaitin/agent-compose) — a Svelte + Vite single-page app that talks to the agent-compose daemon over ConnectRPC.

The API client is consumed from the published package
[`@chaitin-ai/agent-compose-client`](https://www.npmjs.com/package/@chaitin-ai/agent-compose-client),
which is generated from the backend's `proto/`. Until the published package
contains the v2 Workflow services, those two generated modules are temporarily
vendored under `src/generated`; see [the generated client note](src/generated/README.md).
Do not use a local `file:` npm dependency for this bridge.

## Develop

Requires a running agent-compose daemon on `http://127.0.0.1:7410`. The Vite
dev server proxies v1/v2 ConnectRPC and plain HTTP API calls to it.

```bash
npm ci
npm run dev:ui   # http://127.0.0.1:5174
```

Set `AGENT_COMPOSE_DEV_BACKEND_URL` when the development daemon is not listening
on the default address:

```bash
AGENT_COMPOSE_DEV_BACKEND_URL=http://127.0.0.1:17410 npm run dev:ui
```

The development proxy is defined under `server.proxy` in `vite.config.ts`. It is
used only by `vite dev`; `vite build` does not embed the proxy target in the
static bundle. Production keeps using same-origin requests and the routing in
`nginx/nginx.conf`.

## Build

```bash
npm run build:ui   # outputs to dist/
go test ./...
docker build -f nginx/Dockerfile -t agent-compose-ui:local .
```

Set `AGENT_COMPOSE_BASE` to host the app under a sub-path (default `/`).

## Deploy

`nginx/Dockerfile` builds the Svelte UI and the Go UI server, then packages both
into the nginx-based runtime image. nginx serves static assets and forwards
API/RPC/OAuth/Jupyter routes to the local Go UI server, which handles browser
auth/OAuth and proxies the daemon. CI publishes the image to
`ghcr.io/chaitin/agent-compose-ui`.

## RPC routing maintenance

Browser API clients use the current page origin in both development and
production. Keep the ingress prefixes aligned whenever a ConnectRPC API package
version is added or removed:

- `vite.config.ts` proxies development traffic directly to the daemon.
- `nginx/nginx.conf` forwards production traffic to the UI server.
- `internal/auth` identifies the production routes that require authentication.

After changing these prefixes, verify a representative RPC through the Vite
port, run `npm run build:ui`, and smoke-test the locally built production image.

## Responsive layout maintenance

After changing the runs workbench, verify viewport widths `360`, `640`, `718`,
`900`, `901`, `1130`, `1440`, and `1600`. The context picker, its header
actions, and every selector card must remain inside the workbench boundary.
The summary action group must stay inside its summary card; its two buttons
remain single-line and move together to a contained row when space runs out.
The compact desktop range
(`901–1599px`) deliberately lets the picker shrink between `200px` and `280px`;
do not reintroduce fixed minimum widths for both workbench columns. Run
`npm run check:ui` and confirm the boundary behavior in a real browser.

For the workflow editor, also verify `360`, `900`, `1200`, and `1440` widths.
Below `1200px`, the node catalog and inspector are mutually exclusive overlays;
at phone width each overlay fills the editor while the canvas keeps its viewport.
