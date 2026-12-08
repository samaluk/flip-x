---
title: 'Next start with an IPv4 loopback hostname loops locale rewrites'
severity: 'minor'
target: 'vercel/next.js'
---

The production server serves the home route with the locale selected by next-intl.

### Current Behavior

With Next.js 16.5.0, `next start --hostname 127.0.0.1 --port 4311` returns a 307 to `/` for every request to `/`. The response includes `x-middleware-rewrite: http://localhost:4311/en`. Next.js normalizes the loopback IP to `localhost` in `NextURL`, while the router compares the rewrite against the configured IPv4 origin. The mismatched origins cause a second trip through the locale proxy.

### Possible Solution

Start with the default hostname and request the `localhost` URL. The same production build returns HTTP 200 and `x-middleware-rewrite: /en` with that setup.

### Minimal Reproducible Example

Build flip-x, start it with `--hostname 127.0.0.1 --port 4311`, and run `curl -i http://127.0.0.1:4311/`. Restart the same build with `next start --port 4311` and request `http://localhost:4311/`.

### Context

This came up while verifying the build SHA footer through the normal home route on a local production build.
