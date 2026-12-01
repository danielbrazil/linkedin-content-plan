import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const files = new Map([
  ["/", ["index.html", "text/html"]],
  ["/index.html", ["index.html", "text/html"]],
  ["/app.mjs", ["app.mjs", "text/javascript"]],
  ["/search.mjs", ["search.mjs", "text/javascript"]]
]);
const products = [
  { id: 1, name: "Coffee" },
  { id: 2, name: "Cookie" },
  { id: 3, name: "Tea" }
];
const server = createServer((request, response) => {
  void handle(request, response).catch(error => {
    console.error("Local learning server request failed:", error);
    response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Local learning server error");
  });
});

async function handle(request, response) {
  const url = new URL(request.url, "http://localhost");
  if (request.method !== "GET") {
    response.writeHead(405, { Allow: "GET" });
    response.end("Only GET is supported");
    return;
  }
  if (url.pathname === "/api/products") {
    const query = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    if (query.length > 80) {
      response.writeHead(400, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: "Query must not exceed 80 characters" }));
      return;
    }
    const timer = setTimeout(() => {
      if (response.destroyed) return;
      response.writeHead(query === "error" ? 503 : 200,
        { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      response.end(JSON.stringify(query === "error"
        ? { error: "Simulated service failure" }
        : products.filter(product => product.name.toLowerCase().includes(query))));
    }, query.length <= 1 ? 650 : 70);
    response.once("close", () => clearTimeout(timer));
    return;
  }
  const file = files.get(url.pathname);
  if (!file) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }
  const body = await readFile(new URL(file[0], import.meta.url));
  response.writeHead(200, {
    "Content-Type": `${file[1]}; charset=utf-8`,
    "Cache-Control": "no-store"
  });
  response.end(body);
}

const port = Number(process.env.PORT ?? 4173);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new RangeError("PORT must be an integer from 0 to 65535");
}
server.listen(port, "127.0.0.1", () => {
  console.log(`Learning lab ready at http://127.0.0.1:${server.address().port}`);
});
