import { useExtracted } from "next-intl";
type Messages = Record<string, (args: Record<string, string>) => string>;
function useMatchSetupMessages(): Messages {
  const t = useExtracted("MatchSetup");
  return {
    "MatchSetup.empty": () => t("Please enter your name."),
    "MatchSetup.tooLong": () => t("Name must be 20 characters or less."),
    "MatchSetup.session": () => t("Session not available."),
    "MatchSetup.title": () => t("flip-x"),
    "MatchSetup.joinSubtitle": () => t("Enter your name and join the game"),
    "MatchSetup.createSubtitle": () => t("Create a game or join an existing one"),
    "MatchSetup.name": () => t("Your name"),
    "MatchSetup.placeholder": () => t("Enter your name"),
    "MatchSetup.color": () => t("Player color"),
    "MatchSetup.create": () => t("Create New Game"),
    "MatchSetup.or": () => t("or"),
    "MatchSetup.open": () => t("Join Existing Game"),
    "MatchSetup.cancel": () => t("Cancel"),
    "MatchSetup.join": () => t("Join Game"),
    "MatchSetup.invalidCode": () => t("Please enter a 4-character code."),
    "MatchSetup.joinFailed": () => t("Could not join the game."),
    "MatchSetup.createFailed": () => t("Could not create the match."),
  };
}
function useLobbyMessages(): Messages {
  const t = useExtracted("Lobby");
  return {
    "Lobby.code": () => t("Lobby code"),
    "Lobby.example": () => t("ABCD"),
  };
}
function useGameMessages(): Messages {
  const t = useExtracted("Game");
  return {
    "Game.empty": () => t("Please enter your name."),
    "Game.tooLong": () => t("Name must be 20 characters or less."),
    "Game.session": () => t("Session not available."),
    "Game.joinFailed": () => t("Could not join the game."),
    "Game.copied": () => t("Invite link copied."),
    "Game.copyFailed": () => t("Could not copy the invite link."),
    "Game.missing": () => t("The requested match is unavailable or has not been created yet."),
    "Game.loadFailure": () => t("Could not load the match"),
    "Game.retry": () => t("Try again"),
    "Game.invite": () => t("Copy invite link"),
    "Game.joinTitle": () => t("Join the game"),
    "Game.joinTip": () => t("Enter your name to claim a seat at the table."),
    "Game.name": () => t("Your name"),
    "Game.join": () => t("Join Game"),
    "Game.color": () => t("Player color"),
  };
}
function useCardsMessages(): Messages {
  const t = useExtracted("Cards");
  return {
    "Cards.play": () => t("PLAY ON AN ACTIVE PLAYER"),
    "Cards.save": () => t("SAVE THIS CARD UNTIL NEEDED"),
    "Cards.second": () => t("SECOND"),
    "Cards.chance": () => t("CHANCE"),
    "Cards.instant": () => t("INSTANT"),
    "Cards.action": () => t("ACTION"),
    "Cards.flip": () => t("FLIP"),
    "Cards.3": () => t("THREE"),
    "Cards.freeze": () => t("FREEZE"),
    "Cards.double": () => t("×2"),
    "Cards.plus": ({ value }) => t("+{value}", { value }),
    "Cards.doubleTip": () => t("×2 THE SUM OF YOUR NUMBER CARDS"),
    "Cards.plusTip": ({ value }) => t("+{value} THE SUM OF YOUR NUMBER CARDS", { value }),
    "Cards.0": () => t("ZERO"),
    "Cards.1": () => t("ONE"),
    "Cards.2": () => t("TWO"),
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
    "Cards.numberKind": () => t("Number"),
    "Cards.bonusKind": () => t("Bonus"),
    "Cards.actionKind": () => t("Action"),
    "Cards.flip_three": () => t("Flip Three"),
    "Cards.freezeName": () => t("Freeze"),
    "Cards.second_chance": () => t("Second Chance"),
    "Cards.label": ({ label }) => t("No. {label}", { label }),
  };
}
function useGameSettingsMessages(): Messages {
  const t = useExtracted("GameSettings");
  return {
    "GameSettings.classic": () => t("Classic"),
    "GameSettings.extended": () => t("Extended"),
    "GameSettings.big-table": () => t("Big Table"),
    "GameSettings.classicTip": () => t("Official baseline. Best for 2-4 players."),
    "GameSettings.extendedTip": () =>
      t("Better for 4-5 players. More cards and a slightly longer match."),
    "GameSettings.big-tableTip": () =>
      t("Better for 6+ players. Larger deck, higher ceiling, longer match."),
    "GameSettings.failed": () => t("Could not update game settings."),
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
function useStartGameButtonMessages(): Messages {
  const t = useExtracted("StartGameButton");
  return {
    "StartGameButton.failed": () => t("Could not start the game."),
    "StartGameButton.pending": () => t("Starting..."),
    "StartGameButton.start": () => t("Start Game"),
  };
}
function useLobbyCodeDisplayMessages(): Messages {
  const t = useExtracted("LobbyCodeDisplay");
  return {
    "LobbyCodeDisplay.copiedToast": () => t("Lobby code copied!"),
    "LobbyCodeDisplay.failed": () => t("Could not copy the code."),
    "LobbyCodeDisplay.label": () => t("Lobby code"),
    "LobbyCodeDisplay.copied": () => t("Copied"),
    "LobbyCodeDisplay.copy": () => t("Copy"),
  };
}
export function useViewMessages() {
  const messages: Messages = {
    ...useMatchSetupMessages(),
    ...useLobbyMessages(),
    ...useGameMessages(),
    ...useCardsMessages(),
    ...useGameSettingsMessages(),
    ...useStartGameButtonMessages(),
    ...useLobbyCodeDisplayMessages(),
  };
  return (key: string, args: Record<string, string> = {}) => {
    const lookup = messages[key];
    if (!Object.hasOwn(messages, key)) throw new Error(`Unknown view message ${key}`);
    return lookup(args);
  };
}
