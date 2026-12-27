"use client";

import { View } from "./view";

import type { MatchSnapshot } from "@/game/logic/match-snapshot";

export function ScoreSummary({ players }: { players: MatchSnapshot["players"] }) {
  return <View request={{ summary: { players } }} />;
}
