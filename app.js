import { contextFor } from "./context.mjs";
import { casualAnswer, characterReply } from "./persona.mjs";
import { baseline, fetchTerms, matchedTerms, mergeTerms } from "./vocab.js";
import { openRound, acceptMessage, restoreRoom } from "./receipts.js";
import { contextOf, selectStyle, reaction, setReward } from "./learner.js";
import { planReply } from "./dialogue.js";

const $ = (id) => document.getElementById(id);
const stateKey = "jaemmin.chat.room.v1";
const vocabKey = "jaemmin.chat.vocab.v1";
const day = 24 * 60 * 60 * 1000;
const make = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
};
const icon = (name) => {
  const el = make("i", "icon i-" + name);
  el.setAttribute("aria-hidden", "true");
  return el;
};
const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
const time = (n) =>
  new Date(n).toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
  });
const welcome = () => ({
  id: crypto.randomUUID(),
  role: "assistant",
  text: "ㅎㅇ, 나 잼민이. 마침 심심했는데 잘 왔네 ㅋ\n오늘은 무슨 얘긴데?",
  at: Date.now(),
});
const fresh = () => ({
  id: crypto.randomUUID(),
  messages: [welcome()],
  policy: {},
});
const readRoom = () => restoreRoom(read(stateKey));
let state = readRoom() || fresh();
let memoryOnly = false;
async function change(edit) {
  const run = () => {
    if (!memoryOnly) state = readRoom() || state;
    edit(state);
    state.messages = state.messages.slice(-100);
    memoryOnly = !save(stateKey, state);
    if (memoryOnly)
      $("announce").textContent =
        "브라우저 저장 공간을 사용할 수 없어. 이번 탭에서만 기억해.";
    renderChat();
  };
  if (navigator.locks) await navigator.locks.request(stateKey, run);
  else run();
}
window.addEventListener("storage", (e) => {
  if (e.key === stateKey && e.newValue) {
    state = readRoom() || state;
    renderChat();
  }
  if (e.key === vocabKey && e.newValue) {
    cache = read(vocabKey);
    words = mergeTerms(cache?.terms);
  }
});

let cache = read(vocabKey),
  words = mergeTerms(cache?.terms || baseline),
  syncing = false;
async function sync() {
  if (syncing || cache?.at > Date.now() - day) return;
  syncing = true;
  try {
    const terms = await fetchTerms();
    cache = { at: Date.now(), terms };
    save(vocabKey, cache);
    words = mergeTerms(terms);
  } catch {
    // Keep using the last available vocabulary when the feed is offline.
  } finally {
    syncing = false;
  }
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) sync();
});

let busy = false,
  serving = false,
  receiptTimer;
const endpoint =
  "https://jaemmin-chat-dohoon819.netlify.app/.netlify/functions/chat";
function post(data, signal) {
  return fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal,
    body: JSON.stringify(data),
  });
}
let preparing,
  warmAt = 0,
  typingTimer;
function prepareWhileTyping() {
  if (
    preparing ||
    Date.now() - warmAt < 180000 ||
    state.round ||
    $("message").value.trim().length < 6
  )
    return;
  preparing = post({ prepare: true }, AbortSignal.timeout(20000))
    .then((r) => {
      if (r.ok) warmAt = Date.now();
      return r.body?.cancel();
    })
    .catch(() => {})
    .finally(() => {
      preparing = undefined;
    });
}
async function generate(input, history, style, plan) {
  const clue =
    plan.word ||
    (style === "meme" &&
      matchedTerms(input, words).find((w) => input.includes(w.term)));
  const payload = {
    text: input,
    history,
    style,
    clientVersion: 2,
    meme: clue ? clue.term + " · " + clue.meaning : "",
  };
  const signal = AbortSignal.timeout(58000);
  if (preparing) await preparing;
  let result = await post(payload, signal);
  if (result.status === 202) {
    await result.body?.cancel();
    result = await post({ ...payload, resume: true }, signal);
  }
  if (!result.ok || result.status === 202) throw new Error("shared inference");
  warmAt = Date.now();
  return casualAnswer((await result.json()).text);
}
$("open-mode").onclick = () => $("settings").showModal();
for (const btn of document.querySelectorAll("[data-close]"))
  btn.onclick = () => $(btn.dataset.close).close();
for (const dlg of document.querySelectorAll("dialog"))
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) {
      const r = dlg.getBoundingClientRect();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      )
        dlg.close();
    }
  });
for (const btn of document.querySelectorAll("[data-new]"))
  btn.onclick = () => {
    if ($("settings").open) $("settings").close();
    $("reset").showModal();
  };
$("confirm-new").onclick = async () => {
  await change((s) => {
    s.id = crypto.randomUUID();
    s.messages = [welcome()];
    delete s.round;
    delete s.messagesUntilIgnore;
  });
  $("reset").close();
  $("message").value = "";
  autoSize();
  $("message").focus();
};
function scrollEnd() {
  requestAnimationFrame(() => {
    const el = $("log");
    el.scrollTop = el.scrollHeight;
  });
}
function messageEl(m) {
  const human = m.role === "user",
    box = make("div", "msg " + (human ? "user" : "bot"));
  if (!human) {
    const avatar = make("img", "avatar");
    avatar.src = "./assets/avatar.png";
    avatar.alt = "";
    box.append(avatar);
  }
  const body = make("div", "msg-main"),
    by = make("div", "byline");
  if (!human) {
    by.textContent = "잼민이";
    body.append(by);
  }
  if (m.replyToText)
    body.append(make("div", "quoted", "↳ " + m.replyToText.slice(0, 90)));
  const stamp = make("time", "", time(m.at));
  stamp.dateTime = new Date(m.at).toISOString();
  const balloon = make("div", "balloon", m.text);
  const line = make("div", "balloon-line");
  if (human) {
    const meta = make("div", "receipt-stack");
    if (m.readAt === null || m.readAt > Date.now()) {
      const one = make("span", "receipt", "1");
      one.title = "아직 안 읽음";
      one.setAttribute("aria-label", "안 읽음 1");
      meta.append(one);
    } else meta.append(make("span", "sr-only", "읽음"));
    meta.append(stamp);
    line.append(meta, balloon);
  } else line.append(balloon, stamp);
  body.append(line);
  box.append(body);
  if (m.style) {
    const meta = make("div", "message-meta");
    for (const [value, label, glyph] of [
      ["up", "좋아요", "hand-thumbs-up"],
      ["down", "별로예요", "hand-thumbs-down"],
    ]) {
      const btn = make("button", "vote");
      btn.title = label;
      btn.setAttribute("aria-label", label);
      btn.setAttribute("aria-pressed", String(m.reward === value));
      btn.append(icon(glyph));
      btn.onclick = () =>
        change((s) => {
          const current = s.messages.find((x) => x.id === m.id);
          if (current)
            setReward(
              s.policy,
              current,
              current.reward === value ? null : value,
              "button",
            );
          $("announce").textContent = "말투 평가를 반영했어.";
        });
      meta.append(btn);
    }
    if (m.fallback) meta.append(make("span", "", "내장 답변"));
    if (m.source) {
      const ref = make("a", "cite", "밈 출처 ↗");
      ref.href = m.source;
      ref.target = "_blank";
      ref.rel = "noopener noreferrer";
      meta.append(ref);
    }
    body.append(meta);
  }
  return box;
}
function renderChat() {
  const log = $("log");
  const scroll = log.scrollTop;
  const firstVisit = !state.messages.some((m) => m.role === "user");
  const items = document.createDocumentFragment();
  let lastDate = "";
  for (const m of state.messages) {
    const date = new Date(m.at).toLocaleDateString("ko-KR", {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "short",
    });
    if (date !== lastDate) {
      items.append(make("div", "date", date));
      lastDate = date;
    }
    if (firstVisit && m === state.messages[0])
      items.append($("profile-intro").content.cloneNode(true));
    items.append(messageEl(m));
  }
  log.replaceChildren(items);
  const latest = state.messages.at(-1);
  $("preview").textContent = latest.text;
  $("preview-time").textContent = time(latest.at);
  log.scrollTop = scroll;
  const replying = state.round?.phase === "ready";
  if (replying) {
    const wait = make("div", "msg pending");
    wait.append(make("span", "balloon", "잼민이가 답하는 중…"));
    log.append(wait);
  }
  $("starter").hidden = state.messages.some((m) => m.role === "user");
  for (const btn of document.querySelectorAll("[data-new]"))
    btn.disabled = busy || replying;
  $("send").disabled = busy || replying;
  $("wait-note").hidden = state.round?.phase !== "waiting";
  if (state.round?.phase === "waiting")
    $("wait-count").textContent = state.round.count
      ? "한 번 더 톡해 볼까?"
      : "답장이 뜸하네. 내 톡 좀 보라고 해 볼까?";
  clearTimeout(receiptTimer);
  const now = Date.now();
  const nextRead = Math.min(
    ...state.messages.filter((m) => m.readAt > now).map((m) => m.readAt),
  );
  if (Number.isFinite(nextRead))
    receiptTimer = setTimeout(renderChat, Math.max(1, nextRead - now + 5));
  if (replying && !serving) queueMicrotask(deliver);
}
async function send(raw, fromComposer = true) {
  const input = raw.trim().slice(0, 1200);
  if (!input || busy || state.round?.phase === "ready") return;
  busy = true;
  try {
    await change((s) => {
      if (s.round?.phase === "ready") return;
      const user = {
        id: crypto.randomUUID(),
        role: "user",
        text: input,
        at: Date.now(),
      };
      if (!s.round) {
        const history = s.messages.filter((m) => !m.kind);
        const prev = history.at(-1),
          vote = reaction(input);
        if (vote && prev?.style && !prev.rewardSource)
          setReward(s.policy, prev, vote, "chat");
        const context = contextOf(input);
        s.round = openRound(
          user,
          history,
          selectStyle(s.policy, context),
          context,
          s,
        );
      }
      acceptMessage(s, user, fromComposer);
      $("message").value = "";
      autoSize();
    });
  } finally {
    busy = false;
    renderChat();
    scrollEnd();
  }
}
async function deliver() {
  if (serving || state.round?.phase !== "ready") return;
  serving = true;
  const roundId = state.round.original.id;
  const run = async () => {
    const latest = (!memoryOnly && readRoom()) || state;
    const round = latest.round;
    if (round?.phase !== "ready" || round.original.id !== roundId) {
      state = latest;
      return;
    }
    const { original, history, style, context } = round;
    const plan = planReply(original.text, history, words, style);
    const identityReply = characterReply(original.text);
    let answer = identityReply || plan.text;
    let fallback = false;
    if (!identityReply && !plan.precise) {
      try {
        const generated = await generate(
          original.text,
          contextFor(original.text, history),
          style,
          plan,
        );
        if (generated) answer = generated;
        else fallback = true;
      } catch {
        fallback = true;
      }
    }
    const msg = {
      id: crypto.randomUUID(),
      role: "assistant",
      text: answer,
      fallback,
      context,
      style,
      at: Date.now(),
      replyTo: roundId,
    };
    if (round.mode !== "reply") msg.replyToText = original.text;
    if (
      plan.word &&
      (answer === plan.text || answer.includes(plan.word.term))
    ) {
      msg.source = plan.word.url;
      msg.term = plan.word.term;
    }
    if (plan.name) msg.name = plan.name;
    await change((s) => {
      if (s.round?.original.id !== roundId) return;
      s.messages.push(msg);
      delete s.round;
    });
  };
  try {
    // A waiting tab can finish a released turn even if the generating tab closes.
    if (navigator.locks)
      await navigator.locks.request("jaemini.reply." + roundId, run);
    else await run();
  } finally {
    serving = false;
    renderChat();
    scrollEnd();
  }
}
function autoSize() {
  const box = $("message");
  box.style.height = "auto";
  box.style.height = Math.min(100, box.scrollHeight) + "px";
}
$("message").oninput = () => {
  autoSize();
  clearTimeout(typingTimer);
  typingTimer = setTimeout(prepareWhileTyping, 450);
};
$("composer").onsubmit = (e) => {
  e.preventDefault();
  send($("message").value);
};
$("message").onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    send($("message").value);
  }
};
for (const btn of document.querySelectorAll("[data-prompt]"))
  btn.onclick = () => send(btn.dataset.prompt, false);
if (location.hash && !document.getElementById(location.hash.slice(1))) {
  history.replaceState(history.state, "", "#chat");
}
renderChat();

sync();
scrollEnd();
