import { canonical } from "./canonical.mjs";
import { now } from "./players.mjs";

function tableIn(body) {
  if (body.type === "snapshot") return body.snapshot;
  const updates = body.type === "Transition" ? body.modifications : [];
  return updates.find(({ value }) => value?.matchId)?.value;
}

/** Finds the frames that carried this command's answer and the new table. */
function wireTimes(player, from, version) {
  const frames = player.frames.slice(from);
  const incoming = frames
    .filter(({ way }) => way === "in")
    .map((frame) => ({ ...frame, body: JSON.parse(frame.data) }));
  // A Convex mutation also returns the table, but the app only shows what its query pushes.
  const table = incoming.find(({ body }) => tableIn(body)?.version === version);
  const answer = incoming.find(
    ({ body }) => body.type === "MutationResponse" || body.type === "reply",
  );
  const sent = frames.find(({ way }) => way === "out");
  return { sent: sent?.at, answer: answer?.at, table: table?.at, bytes: table?.data.length };
}

/** Sends one command and waits until its player has the answer and both players have the table. */
async function measureCommand(table, command) {
  const { players } = table;
  const [actor, opponent] = command.seat === 0 ? players : [players[1], players[0]];
  const next = actor.snapshot.version + 1;
  const marks = [actor.frames.length, opponent.frames.length];
  const start = now();
  const own = actor.sees(next);
  const other = opponent.sees(next);
  const acknowledged = table.send(command.seat, command).then(now);
  const [ack, ownTable, opponentTable] = await Promise.all([acknowledged, own, other]);
  await Promise.resolve();
  const mine = wireTimes(actor, marks[0], next);
  const theirs = wireTimes(opponent, marks[1], next);
  const since = (at) => (at === undefined ? null : Number((at - start).toFixed(3)));
  if (actor.snapshot.version !== next || opponent.snapshot.version !== next)
    throw new Error("a command advanced the match twice");
  return {
    type: command.type,
    round: command.round,
    version: next,
    sent: since(mine.sent),
    answerFrame: since(mine.answer),
    ownFrame: since(mine.table),
    ack: since(ack),
    ownTable: since(ownTable),
    opponentFrame: since(theirs.table),
    opponentTable: since(opponentTable),
    bytes: theirs.bytes,
  };
}

export async function playGame(table, game, { thinkMs, limit = Infinity, onCommand = () => {} }) {
  const samples = [];
  for (const [index, command] of game.commands.slice(0, limit).entries()) {
    if (thinkMs > 0) await new Promise((resolve) => setTimeout(resolve, thinkMs));
    const sample = { index, ...(await measureCommand(table, command)) };
    samples.push(sample);
    onCommand(sample);
  }
  if (limit === Infinity) {
    const ends = table.players.map(({ snapshot }) => canonical(snapshot));
    if (ends[0] !== game.end || ends[1] !== game.endSam)
      throw new Error(
        `seed ${game.seed} ended differently: ${ends} not ${game.end},${game.endSam}`,
      );
  }
  return samples;
}
