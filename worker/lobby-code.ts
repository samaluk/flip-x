const MATCH_KEY = "matchId";

/** One object per four-letter code, so two new matches can never claim the same one. */
export class LobbyCode implements DurableObject {
  constructor(private readonly state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    const { storage } = this.state;
    const claimedBy = (await storage.get<string>(MATCH_KEY)) ?? null;
    switch (request.method) {
      case "GET":
        return Response.json({ matchId: claimedBy });
      case "PUT": {
        if (claimedBy !== null) {
          return Response.json({ claimed: false });
        }
        await storage.put(MATCH_KEY, await request.text());
        return Response.json({ claimed: true });
      }
      case "DELETE":
        await storage.deleteAll();
        return Response.json({ matchId: null });
      default:
        return new Response(null, { status: 405 });
    }
  }
}
