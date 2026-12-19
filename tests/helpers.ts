import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { createClient, type LetitClient } from "../src/index";

export interface Seen {
  line: string;
  token: string | undefined;
  body: string;
}

/** A local server that answers every call with a fixed status and body and records what it saw. */
export async function withMock(
  status: number,
  answer: string,
  run: (client: LetitClient, seen: Seen) => Promise<void>
): Promise<void> {
  const seen: Seen = { line: "", token: undefined, body: "" };
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      seen.line = `${req.method} ${req.url}`;
      seen.token = req.headers["user-api-token"] as string | undefined;
      seen.body = Buffer.concat(chunks).toString("utf8");
      res.writeHead(status, { "Content-Type": "application/json", Connection: "close" });
      res.end(status === 204 ? undefined : answer);
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));

  try {
    const { port } = server.address() as AddressInfo;
    await run(createClient({ apiKey: "test-token", baseUrl: `http://127.0.0.1:${port}/` }), seen);
  } finally {
    await new Promise((done) => server.close(done));
  }
}

export const field = (name: string, value: string): string => `name="${name}"\r\n\r\n${value}\r\n`;

export const logo = { filename: "a.png", bytes: new TextEncoder().encode("abc"), mimeType: "image/png" };
