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
export function useViewMessages() {
  const messages: Messages = {
    ...useMatchSetupMessages(),
    ...useLobbyMessages(),
    ...useGameMessages(),
  };
  return (key: string, args: Record<string, string> = {}) => {
    const lookup = messages[key];
    if (!Object.hasOwn(messages, key)) throw new Error(`Unknown view message ${key}`);
    return lookup(args);
  };
}
