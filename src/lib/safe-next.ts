const DEFAULT_PATH = "/river";

/**
 * Where to send the user after sign-in. Only same-site paths are allowed,
 * so a crafted link can't bounce a signed-in user to another website.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next) return DEFAULT_PATH;
  // Must start with exactly one "/" — "//x" and "/\x" mean "another host".
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return DEFAULT_PATH;
  }
  return next;
}
