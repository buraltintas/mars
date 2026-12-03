// The few Workers runtime types this worker uses, so it needs no extra package.
interface Fetcher {
  fetch(request: Request): Promise<Response>
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void
}

interface CacheStorage {
  default: Cache
}
