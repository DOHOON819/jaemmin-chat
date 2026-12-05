import test from "node:test";
import assert from "node:assert/strict";
import {
  openRound,
  acceptMessage,
  isReminder,
  restoreRoom,
} from "../receipts.js";

const reminders = [
  "왜 답이 없어?",
  "나 언제까지 기다려야 돼?",
  "내 말에 대꾸 좀 해 줘",
];
const message = (id, text = "24 × 7") => ({
  id,
  role: "user",
  text,
  at: Date.now(),
});
const reload = (room) => restoreRoom(JSON.parse(JSON.stringify(room)));

test("each interval independently lasts 13, 14 or 15 new messages; one or two reminders release the original question", () => {
  let room = { messages: [] };
  const values = [0, 0.2, 0.1, 0.99, 0.8, 0.7, 0.4, 0.3, 0.99];
  const random = () => {
    assert.ok(values.length, "unexpected draw");
    return values.shift();
  };
  let turn = 0;
  for (const [interval, mode, target] of [
    [13, "read", 1],
    [15, "unread", 2],
    [14, "read", 2],
  ]) {
    for (let i = 1; i <= interval; i++) {
      const original = message(String(++turn));
      room.round = openRound(original, [], "blunt", "잡담", room, random);
      acceptMessage(room, original);
      if (i < interval) {
        assert.equal(room.round.mode, "reply");
        assert.equal(room.round.phase, "ready");
        assert.equal(original.readAt, original.at);
        delete room.round;
        room = reload(room);
        continue;
      }
      assert.equal(room.round.mode, mode);
      assert.equal(room.round.phase, "waiting");
      assert.equal(original.readAt, mode === "read" ? original.at + 700 : null);
      for (let count = 1; count <= target; count++) {
        room = reload(room);
        acceptMessage(room, message("aside" + count, "오늘 날씨가 좋네"));
        assert.equal(room.round.count, count - 1);
        acceptMessage(room, message("reminder" + count, reminders[count - 1]));
        assert.equal(room.round.count, count);
        assert.equal(room.round.phase, count === target ? "ready" : "waiting");
      }
      assert.equal(room.round.original.id, original.id);
      assert.ok(
        room.messages.every(
          (m) => typeof m.readAt === "number" && m.readAt <= Date.now(),
        ),
      );
      delete room.round;
    }
  }
  assert.equal(values.length, 0);
});

test("saved conversations keep reminder credit under the new threshold", () => {
  for (const count of [0, 1, 2, 3, 12]) {
    const original = { ...message("old"), readAt: null };
    const room = reload({
      messages: [original],
      round: { original, mode: "unread", count, target: 15, phase: "waiting" },
    });
    assert.equal(room.round.target, 2);
    assert.equal(room.round.phase, count >= 2 ? "ready" : "waiting");
    assert.equal(room.messages[0].readAt === null, count < 2);
    if (count === 1) {
      acceptMessage(room, message("last", "답장 좀"));
      assert.equal(room.round.phase, "ready");
    }
  }
});

test("one reminder per message, no credit for ordinary conversation", () => {
  for (const text of [
    ...reminders,
    "읽으라고!!!",
    "제발 답장을 좀 보내 줘 ㅠㅠ",
    "계속 기다리고 있잖아",
    "듣고 있어?",
    "언제쯤 대답할 거야?",
    "내 톡 봤냐?",
    "대답 좀!!!",
    "답장해줘서 고마워. 근데 이번에도 왜 답이 없어?",
    "이제 내 말에도 한마디라도 해 봐",
    "왜 답 안 해?",
    "메시지 좀 읽어 줄래?",
  ])
    assert.equal(isReminder(text), true, text);
  for (const text of [
    "오늘 뭐 먹지?",
    "버스 기다리고 있어",
    "창문 닫아서 답답해",
    "오늘 읽씹 당했어",
    "내가 대신 답장해 줄게",
    "답장 안 줘도 돼",
    "주말에 책 읽었어",
    "오늘 뭐 해?",
    "야",
    "친구가 답을 안 해",
    "답장해 줘서 고마워",
    "답장 좀 해 달라는 뜻이야?",
    "‘빨리 대답해’라는 표현 웃기지 ㅋ",
    "주말에 무슨 영화 봤어?",
    "내일 일정 확인해 줘",
    "이 수학 문제 답 좀 알려줘",
    "나중에 답장해도 돼",
    "안 읽어도 돼",
    "답장 안 해도 돼",
  ])
    assert.equal(isReminder(text), false, text);
  const room = { messages: [], messagesUntilIgnore: 1 };
  const original = message("q");
  room.round = openRound(original, [], "tease", "잡담", room);
  acceptMessage(room, original);
  acceptMessage(room, message("shortcut", "답장 좀 해줘"), false);
  assert.equal(room.round.count, 0);
  acceptMessage(room, message("n", "읽어! ".repeat(16)));
  assert.equal(room.round.count, 1);
});
