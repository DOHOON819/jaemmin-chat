const { execFile } = require("node:child_process");
const { createHash } = require("node:crypto");
const { createWriteStream } = require("node:fs");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pipeline } = require("node:stream/promises");
const { Transform } = require("node:stream");
const { promisify } = require("node:util");

const run = promisify(execFile);
const origin = "https://dohoon819.github.io";
const release =
  "https://github.com/DOHOON819/jaemmin-chat/releases/download/model-qwen3-0.6b-v1/";
const modelName = "Qwen3-0.6B-Q4_K_M.gguf";
const modelPath = path.join("/tmp", modelName);
const digest =
  "ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "OPTIONS, POST",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  Vary: "Origin",
};
let loading;
async function ensureModel() {
  // Only atomically renamed, hash-verified files ever have this name.
  if ((await fs.stat(modelPath).catch(() => null))?.size === 396705472) return;
  if (!loading)
    loading = download().finally(() => {
      loading = undefined;
    });
  await loading;
}
async function download() {
  const signal = AbortSignal.timeout(28000);
  const res = await fetch(release + modelName, { signal });
  if (!res.ok) throw new Error("weights-http-" + res.status);
  const sha = createHash("sha256");
  const meter = new Transform({
    transform(chunk, encoding, done) {
      sha.update(chunk);
      done(null, chunk);
    },
  });
  const part = modelPath + ".part";
  try {
    await pipeline(res.body, meter, createWriteStream(part), { signal });
    if (sha.digest("hex") !== digest) throw new Error("weights-integrity");
    await fs.rename(part, modelPath);
  } finally {
    await fs.rm(part, { force: true });
  }
}
const clean = (s, size) =>
  s
    .slice(0, size)
    .replace(/<\|[^>]*\|>|<\/?think>|\u0000/g, "")
    .trim();
const turn = (role, content) =>
  "<|im_start|>" + role + "\n" + content + "<|im_end|>\n";
function leadIn(data) {
  if (/속상|슬퍼|울었|괴롭|우울|힘들|불안/.test(data.text)) return "";
  return { tease: "야, ", blunt: "음, ", meme: "오, " }[data.style] || "음, ";
}
function recentContext(question, history) {
  const recent = history.slice(-4);
  if (!recent.length) return [];
  if (
    /아까|방금|그거|그게|그건|그걸|그때|그러면|그럼|왜냐|뭐라고|다른\s*거|하나\s*더|그다음|이어서|그\s*중|그\s*이름|^(?:응|아니|왜|웅|ㅇㅇ|그래서|또|다시|진짜)[\s?!.ㅋㅎ]*$/.test(
      question,
    )
  )
    return recent;
  // Tiny models tend to repeat the previous answer when two unrelated topics are adjacent.
  const terms = (question.match(/[가-힣a-zA-Z]{2,}/g) || [])
    .map((t) =>
      t.replace(
        /(?:에서|으로|이랑|한테|에게|까지|부터|을|를|은|는|이|가|랑)$/,
        "",
      ),
    )
    .filter(
      (t) =>
        t.length >= 2 &&
        !/^(?:오늘|어제|이름|하나|알려|지어|추천|어떤|하는|있어|이제|나도|우리|나는|얘기|지금|골라|그냥|싶어)/.test(
          t,
        ),
    );
  return recent.some((m) => terms.some((t) => m.text.includes(t)))
    ? recent
    : [];
}
function promptFor(data, identity) {
  const tone =
    {
      blunt: "짧고 툭 던지는 말투로 말해.",
      tease: "친한 친구처럼 장난을 살짝 쳐.",
      meme: "어울리는 유행어 하나를 자연스럽게 써.",
    }[data.style] || "";
  let system = identity + " " + tone;
  if (typeof data.meme === "string" && data.meme.trim())
    system += "\n요즘 쓰는 표현 참고: " + clean(data.meme, 110);
  const previous = recentContext(data.text, data.history)
    .map((m) => turn(m.role, clean(m.text, 260)))
    .join("");
  return (
    turn("system", system) +
    turn("user", "누구야?") +
    turn("assistant", "나 잼민이야. 무슨 얘기 하려고 불렀냐 ㅋ") +
    previous +
    turn("user", clean(data.text, 1200)) +
    "<|im_start|>assistant\n<think>\n\n</think>\n\n" +
    leadIn(data)
  );
}
function valid(data) {
  return (
    data &&
    typeof data.text === "string" &&
    data.text.trim() &&
    data.text.length <= 1200 &&
    Array.isArray(data.history) &&
    data.history.length <= 4 &&
    data.history.every(
      (m) =>
        m &&
        ["user", "assistant"].includes(m.role) &&
        typeof m.text === "string" &&
        m.text.length <= 260,
    )
  );
}
const response = (statusCode, body) => ({
  statusCode,
  headers,
  body: body ? JSON.stringify(body) : "",
});
exports.handler = async function (event) {
  if (event.headers?.origin && event.headers.origin !== origin)
    return response(403, { error: "origin" });
  if (event.httpMethod === "OPTIONS") return response(204);
  if (event.httpMethod !== "POST") return response(405, { error: "method" });
  if (!event.body || Buffer.byteLength(event.body) > 12000)
    return response(400, { error: "input" });
  let data;
  try {
    data = JSON.parse(event.body);
  } catch {
    return response(400, { error: "input" });
  }
  if (!valid(data)) return response(400, { error: "input" });
  const start = Date.now();
  try {
    const { identity, characterReply, casualAnswer } = await import(
      "./persona.mjs"
    );
    const fixed = characterReply(data.text);
    if (fixed) return response(200, { text: fixed, model: "persona" });
    await ensureModel();
    const { stdout } = await run(
      path.join(__dirname, "llama-cli"),
      [
        "-m",
        modelPath,
        "-p",
        promptFor(data, identity),
        "-n",
        "104",
        "-c",
        "2304",
        "-t",
        "2",
        "-b",
        "96",
        "--temp",
        "0.65",
        "--top-p",
        "0.85",
        "--repeat-penalty",
        "1.08",
        "--no-conversation",
        "--no-escape",
        "--no-display-prompt",
        "--no-warmup",
        "--simple-io",
      ],
      {
        timeout: Math.max(1000, 54000 - (Date.now() - start)),
        killSignal: "SIGKILL",
        maxBuffer: 32768,
      },
    );
    const text = stdout
      .split(/<\|im_end\|>|<\|im_start\|>|\[end of text\]/)[0]
      .trim();
    if (!text || !/[가-힣]/.test(text)) throw new Error("generation-empty");
    const reply = casualAnswer(leadIn(data) + text);
    if (!reply) return response(422, { error: "voice" });
    return response(200, { text: reply, model: "Qwen3-0.6B-Q4_K_M" });
  } catch (error) {
    // Never log the command line or error message; both can contain the chat.
    console.error(
      "Inference unavailable",
      error.code || error.name,
      process.arch,
      Date.now() - start,
    );
    const reason =
      error.signal ||
      error.code ||
      (/^(weights-|generation-)/.test(error.message)
        ? error.message
        : error.name);
    return response(503, {
      error: "unavailable",
      reason: String(reason).slice(0, 40),
    });
  }
};

exports.buildPrompt = promptFor;
