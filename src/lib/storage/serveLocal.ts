// A file from local storage as a response that understands Range requests (a video player seeks with them).
// On S3 the routes redirect to a signed link instead, and the storage host does this itself.
import { Readable } from "stream";
import { HttpError } from "../errors";
import * as local from "./local";

export async function localFileResponse(req: Request, key: string, headers: Record<string, string>): Promise<Response> {
  const total = await local.size(key).catch(() => {
    throw new HttpError(404, "Fayl topilmadi.");
  });
  let start = 0;
  let end = total - 1;
  let status = 200;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(Number(range[2]), total - 1);
    } else {
      start = Math.max(total - Number(range[2]), 0); // suffix range: last N bytes
    }
    if (start > end || start >= total) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${total}` } });
    }
    status = 206;
  }

  const stream = Readable.toWeb(local.read(key, { start, end })) as unknown as ReadableStream;
  const all: Record<string, string> = { ...headers, "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes" };
  if (status === 206) all["Content-Range"] = `bytes ${start}-${end}/${total}`;
  return new Response(stream, { status, headers: all });
}
