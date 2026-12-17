/**
 * Client for the Nurvivo API Gateway (same backend as dental.nurvivo.ai).
 * Every request carries the Cognito ID token; a 401 triggers one token
 * refresh and retry, and if that fails the app signs out.
 */
import { ENV } from "../config/env";
import { session } from "./session";
import { CognitoError } from "./cognito";

/** Server errors are `{error, errorCode, statusCode, timestamp, requestId}`; `error` is safe to show. */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public errorCode?: string,
    public requestId?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** save-clinical-note returns 403 with this message when the monthly note quota is used up. */
export const isNoteLimitError = (e: unknown) =>
  e instanceof ApiError && e.status === 403 && /monthly note limit/i.test(e.message);

type Query = Record<string, string | undefined>;

let onUnauthorized: (() => void) | null = null;
/** Registered by AuthProvider so an expired session returns the user to Login. */
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

function buildUrl(route: string, query?: Query) {
  const qs = Object.entries(query ?? {})
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v as string)}`)
    .join("&");
  return `${ENV.apiBaseUrl}/${route}${qs ? `?${qs}` : ""}`;
}

async function send<T>(method: "GET" | "POST", route: string, opts: { query?: Query; body?: unknown; auth?: boolean }): Promise<T> {
  const auth = opts.auth !== false;
  const attempt = async (forceRefresh: boolean) => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (auth) headers.Authorization = `Bearer ${await session.idToken(forceRefresh)}`;
    return fetch(buildUrl(route, opts.query), {
      method,
      headers,
      body: method !== "GET" && opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  };

  let res: Response;
  try {
    res = await attempt(false);
    if (res.status === 401 && auth) res = await attempt(true);
  } catch (e) {
    const sessionGone =
      (e instanceof CognitoError && e.code !== "NetworkError") || (e instanceof Error && e.message === "Not signed in");
    if (auth && sessionGone) {
      onUnauthorized?.();
      throw new ApiError("Your session has expired. Please log in again.", 401);
    }
    throw new ApiError("Can't reach Nurvivo. Check your connection and try again.", 0);
  }

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && auth) onUnauthorized?.();
    // An unknown route or wrong method is a 403 from API Gateway itself, with no errorCode.
    if (res.status === 403 && !json?.errorCode && !json?.error) {
      throw new ApiError("This feature isn't available on the server yet.", 403, "ROUTE_NOT_FOUND");
    }
    throw new ApiError(
      json?.error ?? json?.message ?? `Request failed (${res.status})`,
      res.status,
      json?.errorCode,
      json?.requestId,
    );
  }
  return json as T;
}

export const api = {
  get: <T>(route: string, query?: Query) => send<T>("GET", route, { query }),
  post: <T>(route: string, body?: unknown) => send<T>("POST", route, { body }),
  /** Public routes (waitlist) that don't need a signed-in user. */
  postPublic: <T>(route: string, body?: unknown) => send<T>("POST", route, { body, auth: false }),
};
