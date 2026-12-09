import { URL } from "node:url";
import { resolveRoute } from "./routes/index.js";
import { handleCorsPreflight, HttpError, sendJson } from "./utils/http.js";

/**
 * Main HTTP Request Handler for Quizo Backend
 * Handles CORS, URL routing, structured JSON errors, and request logging.
 */
export async function handleRequest(req, res) {
  if (req.method === "OPTIONS") {
    handleCorsPreflight(req, res);
    return;
  }

  try {
    let parsedUrl;
    try {
      parsedUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    } catch {
      throw new HttpError(400, "Malformed request URL or Host header.");
    }

    const pathname = parsedUrl.pathname;
    const method = (req.method || "GET").toUpperCase();

    const matched = resolveRoute(method, pathname);
    if (!matched) {
      sendJson(res, 404, { error: `Route not found: ${method} ${pathname}` });
      return;
    }

    await matched.handler(req, res, matched.params, parsedUrl.searchParams);
  } catch (err) {
    if (err instanceof HttpError) {
      sendJson(res, err.statusCode, { error: err.message });
      return;
    }
    console.error("[Quizo Backend Error]", err);
    sendJson(res, 500, { error: "Internal server error." });
  }
}
