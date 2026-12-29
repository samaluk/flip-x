---
title: 'Fallow reports duplicate blocks inside a literal translation dictionary'
severity: 'minor'
---

### Expected Behavior
Distinct translation entries in a single dictionary should be maintainable together.

### Current Behavior
Staged Fallow classified two adjacent groups of ten different wire codes and English messages inside one Errors lookup object as a drifted clone.

### Possible Solution
Keep the strings in the existing view message catalog and emit literal translator calls with the project generator. This passed the audit without changing the gate.

### Minimal Reproducible Example
In a hook using useExtracted("Errors"), return a lookup with all 20 wire codes from the Errors catalog as keys and each corresponding literal t() call as its value. Stage the hook and run pnpm exec vp run fallow:staged with coverage available.

### Context
This arose when moving error construction to Blood and removing the TypeScript wire code table.
