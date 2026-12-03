import { EventEmitter } from "node:events";
import { attachDatabasePool } from "@neon/functions";
import { pool } from "./db/pool.js";
import { handleRequest } from "./app.js";

// Prevent idle client disconnects from crashing the Neon Function isolate
attachDatabasePool(pool);

/**
 * Neon Functions Web-Standard Fetch Adapter
 * Bridges standard Fetch Request/Response directly into Quizo's existing REST router & controllers.
 */
export default {
  async fetch(request) {
    const url = new URL(request.url);
    const headersObj = {};
    request.headers.forEach((value, key) => {
      headersObj[key.toLowerCase()] = value;
    });

    const bodyBuffer =
      request.method !== "GET" && request.method !== "HEAD"
        ? Buffer.from(await request.arrayBuffer())
        : Buffer.alloc(0);

    const mockReq = new EventEmitter();
    mockReq.method = request.method;
    mockReq.url = `${url.pathname}${url.search}`;
    mockReq.headers = headersObj;
    mockReq.destroy = () => {};

    return new Promise((resolve, reject) => {
      let statusCode = 200;
      let responseHeaders = {};

      const mockRes = {
        writeHead(code, hdrs = {}) {
          statusCode = code;
          responseHeaders = { ...responseHeaders, ...hdrs };
        },
        setHeader(name, value) {
          responseHeaders[name] = value;
        },
        end(chunk) {
          const body =
            statusCode === 204 || chunk === undefined || chunk === null
              ? null
              : typeof chunk === "string"
                ? chunk
                : Buffer.from(chunk);
          resolve(new Response(body, { status: statusCode, headers: responseHeaders }));
        },
      };

      // Emit request body asynchronously right after handleRequest attaches listeners
      Promise.resolve().then(() => {
        if (bodyBuffer.length > 0) {
          mockReq.emit("data", bodyBuffer);
        }
        mockReq.emit("end");
      });

      Promise.resolve(handleRequest(mockReq, mockRes)).catch((err) => {
        console.error("[Neon Function Error]", err);
        reject(err);
      });
    });
  },
};
