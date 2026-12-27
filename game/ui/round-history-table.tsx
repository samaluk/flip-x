"use client";
import { View } from "./view";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";

export type RoundHistoryTableProps = {
  history: MatchSnapshot["roundHistory"];
  players: MatchSnapshot["players"];
  winnerPlayerId?: MatchSnapshot["winnerPlayerId"];
};

export function RoundHistoryTable({ history, players, winnerPlayerId }: RoundHistoryTableProps) {
  return <View request={{ scoreboard: { players, rounds: history, winner: winnerPlayerId } }} />;
}
