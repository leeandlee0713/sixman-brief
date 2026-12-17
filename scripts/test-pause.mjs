// Exercise the real hourly entry point in isolation, without any external calls.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { NEWS_Q } from "./news.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sixman-test-"));
const data = file => path.join(tmp, "data", file);
const read = file => JSON.parse(fs.readFileSync(data(file), "utf8"));
try {
  fs.cpSync(new URL("./", import.meta.url), path.join(tmp, "scripts"), { recursive: true });
  fs.mkdirSync(data(""));
  const frozen = { el: [{ title: "saved EL" }], eu: [{ title: "saved EU" }] };
  fs.writeFileSync(data("news.json"), JSON.stringify(frozen));
  fs.writeFileSync(data("status.json"), JSON.stringify({ sources: { el: { ok: true, at: "saved" } } }));
  const requested = [];
  globalThis.fetch = async url => {
    requested.push(new URL(url).searchParams.get("q"));
    return new Response("<rss/>");
  };
  globalThis.setTimeout = fn => queueMicrotask(fn);
  process.env.GITHUB_EVENT_NAME = "schedule";
  process.env.ONLY = "el,eu,news";
  await import(pathToFileURL(path.join(tmp, "scripts/update.mjs")));
  const expected = Object.entries(NEWS_Q).filter(([k]) => !(k in frozen)).flatMap(([, qs]) => qs);
  assert.deepEqual(requested, expected);
  const news = read("news.json");
  for (const key of Object.keys(frozen)) assert.deepEqual(news[key], frozen[key]);
  const { sources } = read("status.json");
  assert.deepEqual(sources.el, { ok: true, at: "saved" });
  assert.deepEqual(Object.keys(sources).sort(), ["el", "news"]);
  assert.equal(sources.news.ok, true);
  console.log("European feeds frozen, other RSS queries preserved");
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
