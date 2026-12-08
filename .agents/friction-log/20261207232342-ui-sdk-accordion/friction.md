---
title: 'UI SDK accordion assumes getAnimations in jsdom'
severity: 'minor'
target: '@ui-sdk/core'
---

### Expected Behavior

A UI SDK accordion should settle its open state when the DOM environment cannot animate it.

### Current Behavior

UI SDK beta.24 schedules Element.getAnimations() while opening the panel. jsdom 31 does not expose that API, so opening the accordion in the React UI tests throws asynchronously after the assertion passes.

### Minimal Reproducible Example

In a Vitest jsdom project, render an Accordion with one closed item and click its trigger.

### Possible Solution

Let the presence lifecycle complete immediately when the environment does not expose getAnimations. The app supplies the empty animation list in its jsdom setup and exercises real browser animation separately.
