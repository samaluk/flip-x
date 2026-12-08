import { getExtracted } from "next-intl/server";

import { buildCommitSha } from "@/shared/lib/build-identity";

export async function BuildFooter() {
  const t = await getExtracted("BuildFooter");
  const shortSha = buildCommitSha?.slice(0, 7);

  return (
    <footer className="px-4 py-2 text-center text-sm text-muted-foreground">
      {buildCommitSha && shortSha ? (
        <a
          href={`https://github.com/samaluk/flip-x/commit/${buildCommitSha}`}
          aria-label={t("View build {sha} on GitHub", { sha: shortSha })}
          className="inline-flex rounded-sm px-2 py-1 font-mono underline underline-offset-3 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          {shortSha}
        </a>
      ) : (
        t("Build unavailable")
      )}
    </footer>
  );
}
