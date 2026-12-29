// Generated from game/ui/messages.json by pnpm exec vp run i18n:generate.
import { useExtracted } from "next-intl";
export type Lookup = Record<string, (args: Record<string, string>) => string>;
function useMatchSetupMessages(): Lookup {
  const t = useExtracted("MatchSetup");
  return {
    "MatchSetup.title": () => t("flip-x"),
    "MatchSetup.joinSubtitle": () => t("Enter your name and join the game"),
    "MatchSetup.createSubtitle": () => t("Create a game or join an existing one"),
    "MatchSetup.name": () => t("Your name"),
    "MatchSetup.placeholder": () => t("Enter your name"),
    "MatchSetup.color": () => t("Player color"),
    "MatchSetup.full": () => t("All player colors are taken. This game is full."),
    "MatchSetup.create": () => t("Create New Game"),
    "MatchSetup.or": () => t("or"),
    "MatchSetup.open": () => t("Join Existing Game"),
    "MatchSetup.cancel": () => t("Cancel"),
    "MatchSetup.join": () => t("Join Game"),
  };
}
function useLobbyMessages(): Lookup {
  const t = useExtracted("Lobby");
  return {
    "Lobby.code": () => t("Lobby code"),
    "Lobby.format": () => t("Enter 4 characters using A–Z or 0–9."),
    "Lobby.example": () => t("ABCD"),
  };
}
function useGameMessages(): Lookup {
  const t = useExtracted("Game");
  return {
    "Game.loadFailure": () => t("Could not load the match"),
    "Game.retry": () => t("Try again"),
    "Game.storageTitle": () => t("Your player session is unavailable"),
    "Game.storageHelp": () =>
      t("Allow site storage in your browser, then try again to keep your seat."),
    "Game.invite": () => t("Copy invite link"),
    "Game.invited": () => t("Invite link copied."),
    "Game.copyFailed": () => t("Could not copy the invite link."),
    "Game.manual": () => t("Select and copy this link"),
    "Game.joinTitle": () => t("Join the game"),
    "Game.joinTip": () => t("Enter your name to claim a seat at the table."),
    "Game.name": () => t("Your name"),
    "Game.join": () => t("Join Game"),
    "Game.color": () => t("Player color"),
  };
}
function useCardsMessages(): Lookup {
  const t = useExtracted("Cards");
  return {
    "Cards.0": () => t("ZERO"),
    "Cards.1": () => t("ONE"),
    "Cards.2": () => t("TWO"),
    "Cards.3": () => t("THREE"),
    "Cards.4": () => t("FOUR"),
    "Cards.5": () => t("FIVE"),
    "Cards.6": () => t("SIX"),
    "Cards.7": () => t("SEVEN"),
    "Cards.8": () => t("EIGHT"),
    "Cards.9": () => t("NINE"),
    "Cards.10": () => t("TEN"),
    "Cards.11": () => t("ELEVEN"),
    "Cards.12": () => t("TWELVE"),
    "Cards.13": () => t("THIRTEEN"),
    "Cards.14": () => t("FOURTEEN"),
    "Cards.15": () => t("FIFTEEN"),
    "Cards.16": () => t("SIXTEEN"),
    "Cards.17": () => t("SEVENTEEN"),
    "Cards.18": () => t("EIGHTEEN"),
    "Cards.19": () => t("NINETEEN"),
    "Cards.20": () => t("TWENTY"),
    "Cards.play": () => t("PLAY ON AN ACTIVE PLAYER"),
    "Cards.save": () => t("SAVE THIS CARD UNTIL NEEDED"),
    "Cards.second": () => t("SECOND"),
    "Cards.chance": () => t("CHANCE"),
    "Cards.instant": () => t("INSTANT"),
    "Cards.action": () => t("ACTION"),
    "Cards.flip": () => t("FLIP"),
    "Cards.freeze": () => t("FREEZE"),
    "Cards.double": () => t("×2"),
    "Cards.plus": ({ value }) => t("+{value}", { value }),
    "Cards.doubleTip": () => t("×2 THE SUM OF YOUR NUMBER CARDS"),
    "Cards.plusTip": ({ value }) => t("+{value} THE SUM OF YOUR NUMBER CARDS", { value }),
    "Cards.numberKind": () => t("Number"),
    "Cards.bonusKind": () => t("Bonus"),
    "Cards.actionKind": () => t("Action"),
    "Cards.flip_three": () => t("Flip Three"),
    "Cards.freezeName": () => t("Freeze"),
    "Cards.second_chance": () => t("Second Chance"),
    "Cards.label": ({ label }) => t("No. {label}", { label }),
  };
}
function useGameSettingsMessages(): Lookup {
  const t = useExtracted("GameSettings");
  return {
    "GameSettings.failure": () => t("Could not update game settings."),
    "GameSettings.classic": () => t("Classic"),
    "GameSettings.extended": () => t("Extended"),
    "GameSettings.big-table": () => t("Big Table"),
    "GameSettings.classicTip": () => t("Official baseline. Best for 2-4 players."),
    "GameSettings.extendedTip": () =>
      t("Better for 4-5 players. More cards and a slightly longer match."),
    "GameSettings.big-tableTip": () =>
      t("Better for 6+ players. Larger deck, higher ceiling, longer match."),
    "GameSettings.recommendedFor": ({ preset }) =>
      t("Recommended for this lobby: {preset}", { preset }),
    "GameSettings.recommended": () => t("Recommended"),
    "GameSettings.advanced": () => t("Advanced"),
    "GameSettings.target": () => t("Points to win"),
    "GameSettings.max": () => t("Max number card"),
    "GameSettings.deck": ({ maxNumberCardValue, maxModifierValue }) =>
      t(
        "Cards will include numbers 0-{maxNumberCardValue}. Modifiers will go up to +{maxModifierValue}, plus x2.",
        { maxNumberCardValue, maxModifierValue },
      ),
    "GameSettings.title": () => t("Game settings"),
    "GameSettings.locked": () => t("Locked"),
    "GameSettings.cards": () => t("Cards"),
    "GameSettings.modifiers": () => t("Modifiers"),
    "GameSettings.mode": () => t("Mode"),
  };
}
function useStartGameButtonMessages(): Lookup {
  const t = useExtracted("StartGameButton");
  return {
    "StartGameButton.failure": () => t("Could not start the game."),
    "StartGameButton.pending": () => t("Starting..."),
    "StartGameButton.start": () => t("Start Game"),
  };
}
function useLobbyCodeDisplayMessages(): Lookup {
  const t = useExtracted("LobbyCodeDisplay");
  return {
    "LobbyCodeDisplay.label": () => t("Lobby code"),
    "LobbyCodeDisplay.copied": () => t("Copied"),
    "LobbyCodeDisplay.success": () => t("Lobby code copied!"),
    "LobbyCodeDisplay.failed": () => t("Could not copy the code."),
    "LobbyCodeDisplay.manual": () => t("Select and copy this code"),
    "LobbyCodeDisplay.copy": () => t("Copy"),
  };
}
function useScoreSummaryMessages(): Lookup {
  const t = useExtracted("ScoreSummary");
  return {
    "ScoreSummary.player": () => t("Player"),
    "ScoreSummary.numbers": () => t("Numbers"),
    "ScoreSummary.double": () => t("×2"),
    "ScoreSummary.bonus": () => t("Bonus"),
    "ScoreSummary.flip": () => t("flip-x"),
    "ScoreSummary.total": () => t("Round total"),
    "ScoreSummary.yes": () => t("Yes"),
    "ScoreSummary.no": () => t("No"),
    "ScoreSummary.multiplied": () => t("Multiplier: ×2"),
    "ScoreSummary.plain": () => t("Multiplier: none"),
    "ScoreSummary.final": ({ score }) => t("Final round score: {score}", { score }),
  };
}
function useRoundHistoryMessages(): Lookup {
  const t = useExtracted("RoundHistory");
  return {
    "RoundHistory.title": () => t("Score by round"),
    "RoundHistory.breakdown": () => t("Current round breakdown"),
    "RoundHistory.help": () =>
      t("Detailed scoring for the active or most recently completed round."),
    "RoundHistory.intro": () =>
      t(
        "Track the running total, the gain from each round, and who is closing in on the target score.",
      ),
    "RoundHistory.empty": () =>
      t("No rounds to show yet. Live history appears as soon as the first round starts."),
    "RoundHistory.player": () => t("Player"),
    "RoundHistory.projected": ({ round }) => t("R{round}*", { round }),
    "RoundHistory.round": ({ round }) => t("R{round}", { round }),
    "RoundHistory.live": () => t("Live"),
    "RoundHistory.seat": ({ seat }) => t("Seat {seat}", { seat }),
    "RoundHistory.winner": () => t("Winner"),
    "RoundHistory.reached": () => t("Target reached"),
    "RoundHistory.remaining": ({ points }) => t("{points} to target", { points }),
    "RoundHistory.cell": ({ player, round, total, gain, status }) =>
      t("{player}, {round}. Total {total}, round +{gain}. {status}", {
        player,
        round,
        total,
        gain,
        status,
      }),
    "RoundHistory.gain": ({ gain }) => t("Gain {gain}", { gain }),
  };
}
function useTurnControlsMessages(): Lookup {
  const t = useExtracted("TurnControls");
  return {
    "TurnControls.hit": ({ name }) => t("Hit for {name}", { name }),
    "TurnControls.stay": ({ name }) => t("Stay for {name}", { name }),
    "TurnControls.draw": ({ count }) => t("Draw ({count})", { count }),
    "TurnControls.drawing": () => t("Drawing..."),
    "TurnControls.staying": () => t("Staying..."),
    "TurnControls.next": () => t("Start next round"),
    "TurnControls.join": () => t("Join the game from this device to play."),
    "TurnControls.wait": ({ name }) => t("Waiting for {name}.", { name }),
    "TurnControls.choose": () => t("Click a player lane to select target"),
    "TurnControls.freeze": () => t("Choose who banks their points and freezes out of the round."),
    "TurnControls.flip": () => t("Choose who must keep drawing until three cards resolve."),
    "TurnControls.freezing": () => t("Freeze being resolved..."),
    "TurnControls.flipping": () => t("Flip 3 being resolved..."),
  };
}
function usePlayerLaneMessages(): Lookup {
  const t = useExtracted("PlayerLane");
  return {
    "PlayerLane.busted": () => t("Busted"),
    "PlayerLane.banked": () => t("Banked"),
    "PlayerLane.frozen": () => t("Frozen"),
    "PlayerLane.scored": () => t("Scored"),
    "PlayerLane.waiting": () => t("Waiting"),
    "PlayerLane.dealer": () => t("Dealer"),
    "PlayerLane.you": () => t("You"),
    "PlayerLane.online": () => t("Online"),
    "PlayerLane.self": () => t("Self"),
    "PlayerLane.incoming": () => t("Incoming"),
    "PlayerLane.draw": ({ count }) => t("{count} to draw", { count }),
    "PlayerLane.total": ({ score }) => t("Total score {score}", { score }),
    "PlayerLane.risk": () => t("Points at risk"),
    "PlayerLane.target": ({ name }) => t("Select {name} as target", { name }),
  };
}
function useGameTableMessages(): Lookup {
  const t = useExtracted("GameTable");
  return {
    "GameTable.hand": () => t("Your hand"),
    "GameTable.actions": () => t("Turn actions"),
    "GameTable.won": ({ points }) => t("You win the match with {points} points!", { points }),
    "GameTable.winner": ({ name, points }) =>
      t("{name} wins the match with {points} points!", { name, points }),
    "GameTable.over": () => t("The match is over."),
    "GameTable.scored": () => t("The round is scored and ready for the next deal."),
    "GameTable.deciding": ({ name }) =>
      t("{name} is deciding whether to push or bank points.", { name }),
    "GameTable.waiting": () => t("Waiting for the next resolution."),
    "GameTable.title": ({ id }) => t("Match {id}", { id }),
    "GameTable.setup": () => t("setup"),
    "GameTable.in_progress": () => t("in progress"),
    "GameTable.completed": () => t("completed"),
    "GameTable.race": ({ round, target }) =>
      t("Round {round} of a race to {target} points.", { round, target }),
    "GameTable.dealer": ({ n }) => t("Dealer position {n}", { n }),
    "GameTable.winnerName": ({ name }) => t("Winner: {name}", { name }),
    "GameTable.turn": ({ name }) => t("Turn: {name}", { name }),
    "GameTable.updating": () => t("Updating"),
    "GameTable.call": () => t("Table call"),
    "GameTable.viewer": ({ name }) => t("You are playing as {name}", { name }),
    "GameTable.observer": () => t("Join this game on this device to take turns."),
    "GameTable.latest": () => t("Latest resolution"),
    "GameTable.opponents": () => t("Opponents"),
  };
}
function useEventsMessages(): Lookup {
  const t = useExtracted("Events");
  return {
    "Events.none": () => t("No table event has been logged yet."),
    "Events.pending_action": ({ action }) => t("{action} is waiting for a target.", { action }),
    "Events.second_chance_used": ({ duplicate }) =>
      t("Second Chance discarded duplicate {duplicate} instead of busting the player.", {
        duplicate,
      }),
    "Events.freeze_applied": () => t("Frozen! Points banked and out of round."),
    "Events.flip_three_targeted": ({ cardsRemaining }) =>
      t("Flip Three targeted! {cardsRemaining} cards to draw.", { cardsRemaining }),
    "Events.flip3_hit": () => t("Card drawn."),
    "Events.flip3_completed": () => t("Flip Three completed!"),
    "Events.deferred_action": ({ action }) =>
      t("{action} was queued until Flip Three finished.", { action }),
    "Events.duplicate_bust": ({ duplicate }) =>
      t("Drew duplicate {duplicate} — bust!", { duplicate }),
    "Events.number_drawn": ({ numberValue }) =>
      t("Revealed number {numberValue}.", { numberValue }),
    "Events.flip7": () => t("Triggered flip-x!"),
    "Events.modifier_drawn": ({ modifier }) =>
      t("Player revealed modifier {modifier}.", { modifier }),
    "Events.second_chance_held": () => t("Player stored a Second Chance card."),
    "Events.second_chance_discarded": () =>
      t("Extra Second Chance was discarded because no eligible recipient existed."),
    "Events.second_chance_passed": () =>
      t("Extra Second Chance was passed to another active player."),
    "Events.initial_deal": ({ card }) =>
      t("Initial deal revealed {card} for the player.", { card }),
    "Events.stay": () => t("Stayed and banked points."),
    "Events.hit": ({ card }) => t("Hit and revealed {card}.", { card }),
    "Events.round_scored": ({ score }) => t("Round scored at {score} points.", { score }),
  };
}
export function useErrorsMessages(): Lookup {
  const t = useExtracted("Errors");
  return {
    "Errors.MATCH_NOT_FOUND": () => t("Match not found."),
    "Errors.INVALID_TURN": () => t("It is not your turn or the turn is invalid."),
    "Errors.INVALID_ACTION": () => t("That action is not valid right now."),
    "Errors.INVALID_TARGET": () => t("That target is not allowed."),
    "Errors.DECK_EXHAUSTED": () =>
      t("No cards are left to draw. Every card is in front of a player."),
    "Errors.INVALID_HOST_NAME": () => t("Enter a valid host name."),
    "Errors.INVALID_GAME_SETTINGS": () => t("Choose valid game settings."),
    "Errors.LOBBY_CODE_UNAVAILABLE": () => t("Could not assign a lobby code. Try again."),
    "Errors.LOBBY_NOT_FOUND": () => t("No lobby found for that code."),
    "Errors.INVALID_PLAYER_NAME": () => t("Enter a valid player name."),
    "Errors.NAME_ALREADY_TAKEN": () => t("That name is already taken at this table."),
    "Errors.INVALID_PLAYER_COLOR": () => t("Choose a valid player color."),
    "Errors.PLAYER_COLOR_ALREADY_TAKEN": () =>
      t("That player color is already taken at this table."),
    "Errors.NOT_HOST": () => t("Only the host can do that."),
    "Errors.INSUFFICIENT_PLAYERS": () =>
      t("At least two players need to join before the game can start."),
    "Errors.PLAYER_NOT_JOINED": () => t("Join the game first."),
    "Errors.RATE_LIMITED": () => t("Too many attempts. Please wait a moment and try again."),
    "Errors.INVALID_MATCH_STATE": () => t("This action is not allowed in the current match state."),
    "Errors.STALE_GAME_STATE": () => t("The game changed, so your table was updated."),
    "Errors.INVALID_CONFIRMATION": () => t("Invalid confirmation."),
    "Errors.actionFailed": () => t("Game action failed."),
  };
}
export function useViewMessages(): Lookup {
  return {
    ...useMatchSetupMessages(),
    ...useLobbyMessages(),
    ...useGameMessages(),
    ...useCardsMessages(),
    ...useGameSettingsMessages(),
    ...useStartGameButtonMessages(),
    ...useLobbyCodeDisplayMessages(),
    ...useScoreSummaryMessages(),
    ...useRoundHistoryMessages(),
    ...useTurnControlsMessages(),
    ...usePlayerLaneMessages(),
    ...useGameTableMessages(),
    ...useEventsMessages(),
  };
}
