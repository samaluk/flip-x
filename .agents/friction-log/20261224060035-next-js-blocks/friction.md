---
title: 'Next.js blocks app `fetch` calls inside an `instant()` test scope'
severity: 'minor'
target: 'vercel/next.js'
---

## What happened

`instant()` from `@next/playwright` (16.5.3) replaces `window.fetch` with a blocker for the whole scope. A button that creates a record with `fetch` and then navigates never navigates, and the test times out after three minutes without saying why.

## Workaround

Send the request before the scope and hold its response with `page.route`, then release it inside the scope. See `holdResponse` in `e2e/helpers/instant-navigation.ts`.

## Expected

The testing guide says that every `fetch` waits, or the timeout names the blocked request.
