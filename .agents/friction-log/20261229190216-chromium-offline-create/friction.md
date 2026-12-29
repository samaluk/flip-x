---
title: 'Chromium offline-create check can reach the lobby before showing the offline notice'
severity: 'minor'
---

## Expected Behavior

After the DevTools driver takes the guest offline, submitting a create request keeps the guest on the home form and shows the reconnecting notice. The suite then verifies that joining from the original invite supersedes the pending create.

## Current Behavior

One local run with Blood 0.0.26 and Chrome for Testing 161.0.8219.4 failed with `Missing .landing .reconnecting`. The guest was already the host of a new lobby and the reconnecting notice appeared there instead. A rerun with the same build passed the whole Chromium journey. The cause of the intermittent failure is unknown.

## Possible Solution

Capture the create request alongside the DevTools response when the guest goes offline to determine which happened first.

## Minimal Reproducible Example

Run `./blood/flipx verify` with Chrome for Testing 161.0.8219.4 and watch the `rejoin_invite` scenario in `blood/checks/screens.blood`. After building, `cd blood && scripts/loopback.sh e2e` can rerun the scenario. Reproduction is intermittent.

## Context

Observed while verifying the Blood 0.0.26 upgrade in #1405. The failure occurs after browser startup. The original CI failures occurred at package fetch.
