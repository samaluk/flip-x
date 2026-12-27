import { View } from "@/game/ui/view";

export function HomePageLoading() {
  return <View request={{ loading: { game: false } }} />;
}
