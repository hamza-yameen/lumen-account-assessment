/** An error that becomes `{ "error": "<code>" }` with the given HTTP status. */
export class HttpError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string) {
    super(code);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export const unauthorized = (): HttpError => new HttpError(401, "unauthorized");
export const notFound = (): HttpError => new HttpError(404, "not_found");
