import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/db/proxy";

// Next.js "proxy" (called middleware before Next 16): runs before each request.
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Everything except static files and images.
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
