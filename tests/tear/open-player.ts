// React must load after the page's globals, so nothing of the page is a static import.
await import("./browser-globals");
const { PlayerPage } = await import("./player-page");

export const openPlayer = (matchId: string, sessionId: string) =>
  new PlayerPage(matchId, sessionId);
