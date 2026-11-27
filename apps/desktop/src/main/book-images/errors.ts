import type { BookImageErrorCode } from "@maomaoxiezuo/contracts";

export class BookImageError extends Error {
  constructor(
    readonly code: BookImageErrorCode,
    message: string
  ) {
    super(message);
  }
}
