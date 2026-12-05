import test from "node:test";
import assert from "node:assert/strict";
import { contextFor } from "../context.mjs";
import { appointmentReply, rememberedQuote } from "../recall.mjs";
import { planReply } from "../dialogue.js";
import { baseline } from "../vocab.js";

const u = (text) => ({ role: "user", text });
const a = (text) => ({ role: "assistant", text, style: "tease" });
const appointment = "토요일 오후 네 시에 민지랑 도서관에서 만나기로 했어.";

test("short fragments keep their question and matching older facts survive intervening topics", () => {
  const names = [u("우리 고양이 이름은 후추야."), a("후추 귀엽겠다.")];
  const history = [
    ...names,
    u("게임 할래?"),
    a("뭐 할 건데?"),
    u("오늘 축구했어"),
    a("몇 골 넣었어?"),
    u("기타를 배워"),
    a("어떤 곡?"),
  ];
  assert.deepEqual(
    contextFor("파랑새", history),
    history.slice(-4).map(({ role, text }) => ({ role, text })),
  );
  assert.equal(
    contextFor("고양이 이름 기억나?", history)[0].text,
    names[0].text,
  );
  assert.equal(
    rememberedQuote("고양이 이름 뭐였지?", history),
    "네가 “우리 고양이 이름은 후추야.”라고 했잖아 ㅋ",
  );
  assert.equal(
    rememberedQuote("고양이 이름 뭐였지?", [u("우리 고양이는 회색이야.")]),
    null,
  );
  assert.equal(
    rememberedQuote("고양이 이름 뭐였지?", [
      ...names,
      u("후추 말고 이제 소금이야."),
    ]),
    null,
  );
});

test("explicit topic switches, reminder messages and long turns stay out of irrelevant context", () => {
  const history = [
    u("집에 선인장이 있어"),
    a("창가에 놔 봐"),
    u("다른 얘긴데 스케이트 배울까?"),
    a("넘어지는 연습부터 해 ㅋ"),
    { ...u("내 톡 봐"), kind: "nudge" },
  ];
  assert.deepEqual(
    contextFor("어디서 연습해?", history).map((m) => m.text),
    history.slice(2, 4).map((m) => m.text),
  );
  assert.deepEqual(contextFor("새 질문인데 파이는 뭐야?", history), []);
  const verbose = Array.from({ length: 4 }, (_, i) =>
    i % 2 ? a("아".repeat(600) + "마지막") : u("길".repeat(600) + "끝"),
  );
  const c = contextFor("그럼?", verbose);
  assert.ok(c.reduce((n, m) => n + m.text.length, 0) <= 504);
  assert.ok(c.at(-1).text.endsWith("마지막"));
});

test("reply uses the original appointment, time changes and explicit place corrections", () => {
  const base = [
    u("토요일에 민지랑 도서관에서 만나기로 했어."),
    a("몇 시에 만나?"),
  ];
  assert.match(
    appointmentReply("오후 네 시. 우리 약속을 한 줄로 정리해 줘.", base),
    /토요일 오후 4시 민지랑 도서관에서/,
  );
  const extended = [
    ...base,
    u("오후 네 시. 우리 약속을 한 줄로 정리해 줘."),
    a("토요일 네 시에 민지랑 도서관!"),
  ];
  assert.match(
    appointmentReply("한 시간 늦추면 몇 시에 어디에서 누구랑 만나?", extended),
    /토요일 오후 5시 민지랑 도서관에서/,
  );
  assert.match(
    appointmentReply("아니, 도서관 말고 체육관이야. 최종 약속은?", [
      u(appointment),
    ]),
    /토요일 오후 4시 민지랑 체육관에서/,
  );
  assert.match(
    appointmentReply("20분 당기면 몇 시야?", [
      u("목요일 오후 2시 10분에 보리랑 학교에서 만나."),
    ]),
    /오후 1시 50분/,
  );
  assert.equal(
    appointmentReply("몇 시에 누구랑 만나?", [u("내일 도서관에서 만나.")]),
    null,
  );
  assert.equal(
    appointmentReply("몇 시에 만나?", [u(appointment), u("그 약속 취소했어.")]),
    null,
  );
  assert.equal(
    appointmentReply("몇 시에 만나?", [
      u(appointment),
      u("다른 얘긴데 게임하자."),
    ]),
    null,
  );
  assert.equal(
    appointmentReply("다섯 시간 당기면 몇 시야?", [
      u("화요일 오전 한 시에 보리랑 집에서 만나."),
    ]),
    null,
  );
  assert.equal(
    appointmentReply("도서관은 몇 시에 문 열어?", [u(appointment)]),
    null,
  );
  assert.equal(
    appointmentReply("몇 시야?", [u(appointment), u("어제 아홉 시에 잤어.")]),
    null,
  );
  assert.match(
    appointmentReply("그럼 몇 시야?", [u(appointment), u("한 시간 늦추자.")]),
    /오후 5시/,
  );
  assert.match(
    appointmentReply("그럼 몇 시야?", [
      u(appointment),
      u("한 시간 늦추면 몇 시야?"),
    ]),
    /오후 4시/,
  );
});

test("specific requests reach the model while simple chat remains immediate", () => {
  assert.equal(planReply("안녕!", [], baseline, "tease").precise, true);
  assert.equal(
    planReply("오늘 점메추 해줘", [], baseline, "tease").precise,
    true,
  );
  assert.equal(
    planReply("오늘 점메추 해줘", [u("난 고기를 못 먹어.")], baseline, "tease")
      .precise,
    false,
  );
  assert.equal(
    planReply("내가 쓰던 드립으로 농담 하나 만들어 봐", [], baseline, "tease")
      .precise,
    false,
  );
  assert.equal(
    planReply("친구가 속상해하는데 뭐라고 말할까?", [], baseline, "tease")
      .precise,
    false,
  );
});
