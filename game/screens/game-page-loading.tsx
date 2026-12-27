import { View } from "@/game/ui/view";

export function GamePageLoading() {
  return <View request={{ loading: { game: true } }} />;
}
