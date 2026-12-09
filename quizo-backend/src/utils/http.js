/** Send a JSON response with CORS headers */
export function sendJson(res, statusCode, data) {
  const payload = JSON.stringify(data);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  });
  res.end(payload);
}

/** Handle CORS preflight requests */
export function handleCorsPreflight(_req, res) {
  res.writeHead(204, {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
  });
  res.end();
}

function parseJsonObject(raw) {
  if (!raw) return {};
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "Invalid JSON request body.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new HttpError(400, "JSON request body must be an object.");
  }
  return parsed;
}

/** Parse incoming JSON body with a 10MB safety cap (supports embedded question images) */
export function readJsonBody(req, maxBytes = 10 * 1024 * 1024) {
  if (Buffer.isBuffer(req._rawBody)) {
    if (req._rawBody.length > maxBytes) {
      return Promise.reject(new HttpError(413, "Request body too large."));
    }
    try {
      return Promise.resolve(parseJsonObject(req._rawBody.toString("utf8").trim()));
    } catch (err) {
      return Promise.reject(err);
    }
  }

  return new Promise((resolve, reject) => {
    let bytes = 0;
    let settled = false;
    const chunks = [];

    req.on("data", (chunk) => {
      if (settled) return;
      bytes += chunk.length;
      if (bytes > maxBytes) {
        settled = true;
        reject(new HttpError(413, "Request body too large."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (settled) return;
      settled = true;
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      try {
        resolve(parseJsonObject(raw));
      } catch (err) {
        reject(err);
      }
    });

    req.on("error", () => {
      if (settled) return;
      settled = true;
      reject(new HttpError(400, "Failed to read request body."));
    });
  });
}

/** Safely coerce a value to a bounded integer, falling back if NaN/Infinity */
export function toSafeInt(value, fallback = 0, min = -2147483648, max = 2147483647) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

/** Typed HTTP error for clean controller error responses */
export class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}
