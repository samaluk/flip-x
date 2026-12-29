# Historical migration from Convex to Workers

The one-time [Convex import](https://github.com/samaluk/flip-x/blob/35b9aee79fe731517fb1b6ce449f956d45ea92f2/docs/convex-cutover.md)
predates the native Blood server. Convex lacks subsequent moves saved on
Cloudflare. Neither store supplies room files to the native server.

Leave the existing services, credentials, data and rollback resources intact.
See [ADR 3](adr/0003-native-blood.md#rollout) before moving traffic.
