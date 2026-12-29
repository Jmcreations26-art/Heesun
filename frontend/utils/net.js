/**
 * Shared network resilience helper: timeout + exponential backoff retry (F-07).
 */
export async function withTimeoutAndRetry(
  fn,
  { timeoutMs = 8000, retries = 2, baseDelayMs = 300 } = {}
) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const result = await Promise.race([
        fn(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Request timed out")), timeoutMs)
        )
      ]);
      return result;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        const delay = baseDelayMs * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
  throw lastError;
}
