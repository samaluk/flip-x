"use client";

import type { AppError } from "@/shared/lib/errors/domain";
import { useErrorsMessages } from "./_generated/messages";

export function useAppErrors() {
  const messages = useErrorsMessages();
  return {
    translateToast: ({ message }: AppError) => messages[`Errors.${message}`]?.({}) ?? message,
    matchNotFoundTitle: messages["Errors.MATCH_NOT_FOUND"]({}),
    gameActionFailed: messages["Errors.actionFailed"]({}),
  };
}
