import CircuitBreaker from "opossum";
import pRetry from "p-retry";

const breakerOptions = {
  timeout: 35000,
  errorThresholdPercentage: 50,
  resetTimeout: 15000,
};

export async function withRetryAndCircuitBreaker<TArgs extends unknown[], TResult>(
  operation: (...args: TArgs) => Promise<TResult>,
  ...args: TArgs
): Promise<TResult> {
  const breaker = new CircuitBreaker((...inner: TArgs) => operation(...inner), breakerOptions);

  return pRetry(
    async () => breaker.fire(...args),
    {
      retries: 2,
      factor: 2,
      minTimeout: 250,
      maxTimeout: 2000,
    },
  );
}
