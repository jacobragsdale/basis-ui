/* The error a request that got no whole answer fails with, apart from the `TypeError` the page's own code throws. */

/** What a request the API did not answer whole fails with: the `TypeError` `fetch` or the reading of the response's
 * body threw, for a refused connection, one lost before or during the answer, or a redirect the browser would not
 * follow, as its `cause`, with its message. The API may have received the request. Only it is a network failure, which
 * the query client retries and the shell says could not reach the server: a `TypeError` thrown by the page's own code,
 * in a `select` or a token source, is a bug that asking again would not mend. */
class NetworkError extends TypeError {
  /** `apiFetch` makes it from the browser's own failure. A test of code that reads a failure makes one with no
   * arguments, as a lost connection. */
  public constructor(message = "Failed to fetch", options?: ErrorOptions) {
    super(message, options);
    this.name = "NetworkError";
  }
}

/** Whether `error` is a request that got no whole answer, as `apiFetch` and `arrowResponse` throw it. */
function isNetworkError(error: unknown): error is NetworkError {
  return error instanceof NetworkError;
}

/** Runs `step`, a `fetch` or the reading of a response's body, throwing the `TypeError` a lost connection gives it as
 * a `NetworkError`. */
async function overNetwork<TResult>(step: () => Promise<TResult>): Promise<TResult> {
  try {
    return await step();
  } catch (error) {
    throw error instanceof TypeError ? new NetworkError(error.message, { cause: error }) : error;
  }
}

export { isNetworkError, NetworkError, overNetwork };
