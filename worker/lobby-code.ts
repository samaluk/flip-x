import * as Schema from "effect/Schema";

import { claimCode } from "../game/application/delivery";
import { Identifier } from "../game/protocol/match-protocol";

const MATCH_KEY = "matchId";
const decodeOwner = Schema.decodeUnknownSync(Schema.NullOr(Identifier));
const decodeMatchId = Schema.decodeUnknownSync(Identifier);

/** One object per four-letter code, so two new matches can never claim the same one. */
export class LobbyCode implements DurableObject {
  constructor(private readonly state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    switch (request.method) {
      case "GET":
        return Response.json({ matchId: await this.#owner() });
      case "PUT":
        // Read first: only storage may be awaited between finding a code free and claiming it.
        return Response.json({ claimed: await this.#claim(decodeMatchId(await request.text())) });
      case "DELETE":
        await this.state.storage.deleteAll();
        return Response.json({ matchId: null });
      default:
        return new Response(null, { status: 405 });
    }
  }

  async #owner() {
    return decodeOwner((await this.state.storage.get(MATCH_KEY)) ?? null);
  }

  async #claim(matchId: string) {
    const { claimed, write } = claimCode(await this.#owner(), matchId);
    if (write) {
      await this.state.storage.put(MATCH_KEY, matchId);
    }
    return claimed;
  }
}
