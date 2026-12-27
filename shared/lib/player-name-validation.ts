/** Shared validation for trimmed lobby/player display names (create + join flows). */

export type TrimmedPlayerNameIssue = "empty" | "too_long" | "no_session";
