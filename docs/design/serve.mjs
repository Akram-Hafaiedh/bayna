// Local viewer for the design mockups. From the project root: node docs/design/serve.mjs
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import path from "node:path";

const root = import.meta.dirname;
const port = 4100;
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

createServer((req, res) => {
  let file;
  try {
    const { pathname } = new URL(req.url, "http://localhost");
    file = path.join(root, pathname === "/" ? "Main.dc.html" : decodeURIComponent(pathname));
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (!file.startsWith(root + path.sep) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end("Not found");
    return;
  }
  res.writeHead(200, { "Content-Type": types[path.extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`Mockups: http://127.0.0.1:${port}/`));
