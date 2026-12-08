import { connection } from "next/server";

import { buildCommitSha } from "@/shared/lib/build-identity";

export async function GET() {
  await connection();

  return Response.json({ sha: buildCommitSha }, { headers: { "Cache-Control": "no-store" } });
}
