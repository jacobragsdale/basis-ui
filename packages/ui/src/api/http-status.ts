/* The HTTP statuses a basis API answers a failure with, by the names RFC 9110 gives them, so a page tells a refusal
 * apart by a name, `isApiError(error, httpStatus.conflict)`, rather than by a number the lint asks it to name. */

/** The failure statuses basis's contract answers with, by RFC 9110's names: `httpStatus.conflict` is 409. */
const httpStatus = {
  badRequest: 400,
  unauthorized: 401,
  forbidden: 403,
  notFound: 404,
  conflict: 409,
  contentTooLarge: 413,
  unprocessableContent: 422,
  requestHeaderFieldsTooLarge: 431,
  internalServerError: 500,
  badGateway: 502,
  serviceUnavailable: 503,
  gatewayTimeout: 504,
} as const;

/** One of `httpStatus`'s statuses, such as 409. */
type HttpStatus = (typeof httpStatus)[keyof typeof httpStatus];

export { httpStatus };
export type { HttpStatus };
