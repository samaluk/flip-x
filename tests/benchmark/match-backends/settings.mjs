import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "../../..");
/** The last commit on Convex. The candidate is the commit that is checked out. */
export const ORIGINAL = "2bfdc8d";
/** Everything the benchmark builds or stores, outside the repository. Safe to delete. */
export const WORK = process.env.BENCH_WORK ?? path.join(process.env.TMPDIR ?? "/tmp", "bench-1344");
export const OLD = path.join(WORK, "old");
export const TEMPLATE = path.join(WORK, "convex-template");
export const RESULTS = process.env.BENCH_RESULTS ?? path.join(import.meta.dirname, "results");

export const PORTS = { convex: 3950, convexSite: 3951, workerd: 8950 };
/** Both backends get the same four physical cores in turn, and the clients get the other two. */
export const SERVER_CPUS = process.env.BENCH_SERVER_CPUS ?? "0-3,6-9";
export const CLIENT_CPUS = process.env.BENCH_CLIENT_CPUS ?? "4,5,10,11";
