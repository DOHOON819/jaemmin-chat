const { spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const { createWriteStream } = require("node:fs");
const fs = require("node:fs/promises");
const path = require("node:path");
const { Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const { setTimeout: delay } = require("node:timers/promises");

const origin = "https://dohoon819.github.io";
const base = "http://127.0.0.1:18477";
const modelName = "Qwen3-0.6B-Q4_K_M.gguf";
const modelPath = path.join("/tmp", modelName);
const release =
  "https://github.com/DOHOON819/jaemmin-chat/releases/download/model-qwen3-0.6b-v1/";
const digest =
  "ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "OPTIONS, POST",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8",
  "Access-Control-Max-Age": "3600",
  "Cache-Control": "no-store",
  Vary: "Origin",
};

async function weights(signal) {
  if ((await fs.stat(modelPath).catch(() => null))?.size === 396705472) return;
  const res = await fetch(release + modelName, { signal });
  if (!res.ok) throw Error("weights");
  const sha = createHash("sha256");
  const part = modelPath + ".part";
  try {
    const meter = new Transform({
      transform(chunk, encoding, done) {
        sha.update(chunk);
        done(null, chunk);
      },
    });
    await pipeline(res.body, meter, createWriteStream(part), { signal });
    if (sha.digest("hex") !== digest) throw Error("integrity");
    await fs.rename(part, modelPath);
  } finally {
    await fs.rm(part, { force: true });
  }
}

let engine, starting;
async function start(signal) {
  await weights(signal);
  const child = spawn(
    path.join(__dirname, "llama-server"),
    [
      "--host",
      "127.0.0.1",
      "--port",
      "18477",
      "-m",
      modelPath,
      "-c",
      "3072",
      "-np",
      "1",
      "-t",
      "1",
      "-tb",
      "1",
      "-b",
      "128",
      "--no-warmup",
      "--no-repack",
      "--threads-http",
      "2",
      "--cache-ram",
      "0",
      "--jinja",
      "--reasoning-budget",
      "0",
    ],
    { stdio: "ignore" },
  );
  let stopped = false;
  child.once("error", () => {
    stopped = true;
  });
  child.once("exit", () => {
    stopped = true;
    if (engine === child) engine = undefined;
  });
  child.unref();
  try {
    while (!stopped && child.exitCode === null && child.signalCode === null) {
      signal.throwIfAborted();
      const r = await fetch(base + "/health", { signal }).catch(() => null);
      if (r) {
        await r.body?.cancel();
        if (r.ok) {
          engine = child;
          return;
        }
      }
      await delay(100, undefined, { signal });
    }
    throw Error("engine-exit");
  } catch (error) {
    child.kill("SIGKILL");
    throw error;
  }
}
async function ensureEngine(signal) {
  if (
    engine &&
    engine.exitCode === null &&
    !engine.killed &&
    !engine.signalCode
  )
    return;
  starting ??= start(signal).finally(() => {
    starting = undefined;
  });
  await starting;
}

const clean = (s, size) =>
  s
    .slice(0, size)
    .replace(/<\|[^>]*\|>|<\/?think>|\u0000/g, "")
    .trim();
function messagesFor(data, identity) {
  let system = identity + " 바뀐 건 최신 게 맞아.";
  if (data.style === "tease") system += " 장난은 답한 뒤에만.";
  if (data.meme) system += "\n어울리면 쓸 표현: " + clean(data.meme, 90);
  return [
    { role: "system", content: system },
    ...data.history
      .slice(-6)
      .map((m) => ({ role: m.role, content: clean(m.text, 260) })),
    { role: "user", content: clean(data.text, 1200) },
  ];
}
const valid = (data) =>
  data &&
  typeof data.text === "string" &&
  data.text.trim() &&
  data.text.length <= 1200 &&
  (!data.meme || typeof data.meme === "string") &&
  Array.isArray(data.history) &&
  data.history.length <= 6 &&
  data.history.every(
    (m) =>
      m &&
      ["user", "assistant"].includes(m.role) &&
      typeof m.text === "string" &&
      m.text.length <= 260,
  );

const response = (statusCode, body) => ({
  statusCode,
  headers,
  body: body ? JSON.stringify(body) : "",
});
exports.handler = async function (event, context) {
  if (context) context.callbackWaitsForEmptyEventLoop = false;
  if (event.headers?.origin && event.headers.origin !== origin)
    return response(403, { error: "origin" });
  if (event.httpMethod === "OPTIONS") return response(204);
  if (event.httpMethod !== "POST") return response(405, { error: "method" });
  if (!event.body || Buffer.byteLength(event.body) > 16000)
    return response(400, { error: "input" });
  let data;
  try {
    data = JSON.parse(event.body);
  } catch {
    return response(400, { error: "input" });
  }
  const warmOnly = data?.prepare === true;
  if (!warmOnly && !valid(data)) return response(400, { error: "input" });
  const signal = AbortSignal.timeout(27500);
  try {
    const { identity, characterReply, casualAnswer } = await import(
      "./persona.mjs"
    );
    const fixed = !warmOnly && characterReply(data.text);
    if (fixed) return response(200, { text: fixed, model: "persona" });
    const cold = !engine || engine.killed || engine.exitCode !== null;
    await ensureEngine(signal);
    if (warmOnly) return response(204);
    if (cold && data.clientVersion === 2 && !data.resume)
      return response(202, { state: "ready" });
    const res = await fetch(base + "/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        messages: messagesFor(data, identity),
        max_tokens: 64,
        temperature: 0.35,
        top_p: 0.9,
        chat_template_kwargs: { enable_thinking: false },
        cache_prompt: true,
      }),
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw Error("inference");
    }
    const result = await res.json();
    let output = result.choices?.[0]?.message?.content;
    if (
      result.choices?.[0]?.finish_reason === "length" &&
      typeof output === "string"
    ) {
      const complete = output.match(/^.*[.!?ㅋㅎ](?=\s|$)/su);
      if (complete) output = complete[0];
    }
    const text = casualAnswer(output);
    if (!text || text.trim() === data.text.trim())
      return response(422, { error: "voice" });
    return response(200, { text, model: "Qwen3-0.6B-Q4_K_M" });
  } catch (e) {
    // Only log failure categories; prompts and generated text stay out of logs.
    const stage = ["weights", "integrity", "engine-exit", "inference"].includes(
      e.message,
    )
      ? e.message
      : e.name;
    console.error("Chat unavailable", stage);
    return response(503, { error: "unavailable", reason: stage });
  }
};
exports.messagesFor = messagesFor;
