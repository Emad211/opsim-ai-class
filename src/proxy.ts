import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: pages still verify the session against the database.
export function proxy(request: NextRequest) {
  if (!request.cookies.has("opal_session")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
}

export const config = { matcher: ["/"] };
