// build:vercel creates the bundled Hono application before Vercel packages functions.
// @ts-ignore The generated bundle is intentionally excluded from Git.
import app from "./index.js";

export default {
  fetch(request: Request) {
    const url = new URL(request.url);
    const originalPath = url.searchParams.get("__campusfind_path");
    if (!originalPath?.startsWith("/api/")) return app.fetch(request);

    url.searchParams.delete("__campusfind_path");
    url.pathname = originalPath;
    return app.fetch(new Request(url, request));
  },
};
