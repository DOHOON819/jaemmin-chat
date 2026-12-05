import { keywords } from "./context.mjs";

// Answer only when the speaker supplied an unambiguous fact in this room.
const namedHours = [
  "열두",
  "한",
  "두",
  "세",
  "네",
  "다섯",
  "여섯",
  "일곱",
  "여덟",
  "아홉",
  "열",
  "열한",
];
const numeral =
  "(?:열두|열한|다섯|여섯|일곱|여덟|아홉|한|두|세|네|열|\\d{1,2})";
const clock = new RegExp(
  "(오전|오후|저녁|아침)?\\s*(" +
    numeral +
    ")\\s*시(?!간)(?:\\s*(반|\\d{1,2}\\s*분))?",
);
const shift = new RegExp(
  "(" +
    numeral +
    ")\\s*(시간|분)\\s*(?:만\\s*)?(늦추|늦춰|미루|미뤄|당기|당겨|앞당)",
);
const meeting = /약속|만나|만날|보기로|모이기로/;
const correction = /아니|말고|정정|바뀌|바꿨|변경/;
const timeAlone = new RegExp(
  "^" + clock.source + "(?:야|에|쯤|로|로 하자)?[.!~\\s]*$",
);
const bareQuestion =
  /^(?:(?:우리|그럼|그래서|아까)\s*)*(?:몇\s*시|언제|어디서|누구랑)(?:였지|였어|더라|야|지|에|라고|라고 했지)?[?!~.\s]*$/;
const number = (s) =>
  /^\d+$/.test(s) ? Number(s) : namedHours.indexOf(s) || 12;

function parseClock(s) {
  const m = s.match(clock);
  if (!m) return null;
  const h = number(m[2]);
  const min = m[3] === "반" ? 30 : parseInt(m[3] || "0", 10);
  if (h > 23 || min > 59 || (m[1] && (h > 12 || h === 0))) return null;
  const offset = /오후|저녁/.test(m[1] || "") ? 12 : 0;
  return {
    minutes: (m[1] ? (h % 12) + offset : h) * 60 + min,
    period: !!m[1],
    military: h === 0 || h > 12,
  };
}
function displayTime(t) {
  const h = Math.floor(t.minutes / 60),
    min = t.minutes % 60;
  const label = t.period ? (h >= 12 ? "오후 " : "오전 ") : "";
  return (
    label + (t.period ? h % 12 || 12 : h) + "시" + (min ? " " + min + "분" : "")
  );
}

export function appointmentReply(input, history) {
  if (
    !meeting.test(input) &&
    !shift.test(input) &&
    !bareQuestion.test(input.trim())
  )
    return null;
  const users = history
    .filter((m) => m.role === "user" && !m.kind)
    .slice(-6)
    .map((m) => m.text);
  let event = null;
  for (const [i, line] of [...users, input].entries()) {
    const last = i === users.length;
    if (
      /취소|미정|미확정|만날지|만날까|(?:시나|시\s*또는)|안\s*만나|못\s*만나|만나지\s*않|다른\s*약속|(?:아니면|또는)|(?:부터|까지).{0,14}시|[?？].*(?:시|에서)/.test(
        line,
      )
    ) {
      event = null;
      continue;
    }
    const change = correction.test(line);
    // One thread per appointment. Skip unrelated chatter rather than combining facts.
    if (
      !last &&
      !change &&
      meeting.test(line) &&
      !/[?？]|정리|요약|몇\s*시|어디|누구/.test(line) &&
      (!event || /(?:에서|이랑|랑)\s*.*(?:만나|보기로|모이기)/.test(line))
    )
      event = {};
    if (!event) continue;
    const time = parseClock(line.split(/말고|아니고/).at(-1));
    const adjustment = line.match(shift);
    const correctsPlace = change && event.place && line.includes(event.place);
    if (
      !last &&
      !meeting.test(line) &&
      !correctsPlace &&
      !timeAlone.test(line.trim()) &&
      !adjustment &&
      !bareQuestion.test(line.trim())
    ) {
      event = null;
      continue;
    }
    const day = line.match(/(?:월|화|수|목|금|토|일)요일|모레|내일|오늘/g);
    const place = line.match(
      /(?:^|[\s,])([가-힣A-Za-z\d]{2,16})에서(?=\s|[.!?,]|$)/,
    );
    const person = line.match(
      /(?:^|[\s,])([가-힣A-Za-z]{1,12}?)(?:이랑|랑)\s*(?!누구)/,
    );
    if (day?.length === 1) event.day = day[0];
    else if (day?.length > 1) return null;
    if (person && !/^(누구|누|친구들하고)$/.test(person[1]))
      event.person = person[0].replace(/^[\s,]+|\s+$/g, "");
    if (place && !/^(어디|누구|몇시)$/.test(place[1])) event.place = place[1];
    if (time) event.time = time;
    if (change && line.includes("말고") && !time && !place) {
      const [before, after] = line.split("말고");
      const value = after
        .trim()
        .match(
          /^([가-힣A-Za-z\d]{1,16}?)(?:이야|야|로|으로)(?=[\s.!?,]|$)/,
        )?.[1];
      if (event.place && before.includes(event.place) && value)
        event.place = value;
      else return null;
    }
    if (adjustment && (last || !/[?？]|면/.test(line))) {
      if (!event.time) return null;
      const amount =
        number(adjustment[1]) * (adjustment[2] === "시간" ? 60 : 1);
      const next =
        event.time.minutes + (/당/.test(adjustment[3]) ? -amount : amount);
      if (
        next < 0 ||
        next >= 1440 ||
        (!event.time.period && !event.time.military && next >= 780)
      )
        return null;
      event.time = { ...event.time, minutes: next };
    }
    if (last) {
      if (
        !event.time ||
        !(event.person || event.place) ||
        (/누구/.test(line) && !event.person) ||
        (/어디/.test(line) && !event.place)
      )
        return null;
      if (/추천|어때|가져|이유|뭐\s*할|방법|몇\s*(?:분|시간)\s*걸/.test(line))
        return null;
      if (/늦추|늦춰|미루|미뤄|당기|당겨/.test(line) && !adjustment)
        return null;
      if (
        !adjustment &&
        !/몇\s*시|정리|요약|확인|최종|언제|어디|누구|뭐였|뭐더라/.test(line)
      )
        return null;
      return (
        [
          event.day,
          displayTime(event.time),
          event.person,
          event.place && event.place + "에서",
        ]
          .filter(Boolean)
          .join(" ") + (adjustment ? " 만나면 돼!" : " 만나기로 한 거지!")
      );
    }
  }
  return null;
}

export function rememberedQuote(input, history) {
  if (!/(?:뭐였|뭐더라|어디였|뭐라고\s*했|기억나|기억해[?？])/.test(input))
    return null;
  const topic = [...keywords(input)].filter(
    (t) => !/^(?:뭐|어디|기억|했|내|이름|다시)/.test(t),
  );
  if (!topic.length) return null;
  const attribute = input.match(
    /이름|색깔|별명|음식|생일|요일|시간|장소|가격/,
  )?.[0];
  const users = history.filter((m) => m.role === "user" && !m.kind);
  for (let i = users.length - 1; i >= 0; --i) {
    const text = users[i].text.trim();
    if (/[?？]|기억나|기억해|뭐였|뭐더라/.test(text)) continue;
    if (attribute && !text.includes(attribute)) continue;
    if (text.length > 110 || !topic.some((t) => text.toLowerCase().includes(t)))
      continue;
    if (
      users.slice(i + 1).some((m) => /아니라|말고|정정|바뀌|바꿨/.test(m.text))
    )
      return null;
    return "네가 “" + text + "”라고 했잖아 ㅋ";
  }
  return null;
}
