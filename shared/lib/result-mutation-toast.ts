import * as Result from "effect/Result";
import { toast } from "@/shared/ui/toast-queue";

import type { AppError } from "@/shared/lib/errors/domain";

export async function toastResultMutationFailure<Value>(
  resultPromise: Promise<Result.Result<Value, AppError>>,
  options: {
    missingMessage: string;
    translateError: (error: AppError) => string;
  },
): Promise<Result.Result<Value, AppError> | null> {
  const result = await resultPromise.catch(() => null);
  if (!result) {
    toast.error(options.missingMessage);
    return null;
  }
  if (Result.isFailure(result)) {
    toast.error(options.translateError(result.failure));
    return result;
  }
  return result;
}
