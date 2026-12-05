import { appointmentReply, rememberedQuote } from "./recall.mjs";
import { matchedTerms } from "./vocab.js";
import { reaction } from "./learner.js";
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
const menu = [
  "김치볶음밥에 계란후라이",
  "잔치국수에 김가루 듬뿍",
  "제육덮밥",
  "떡볶이에 김말이",
  "참치마요 주먹밥",
];
const jokes = [
  "문어가 시험 볼 때 제일 자신 있는 과목이 뭔지 앎? 국어. 문어체가 기본 장착이잖아 ㅋ",
  "수학책이 왜 늘 피곤한지 앎? 자꾸 문제가 생겨서.",
  "감자가 자기소개하면? 나 포테이토인데. 왜, 고구마 기대함?",
];
const spelling = (s) => s.replace(/[\s\p{P}\p{S}]/gu, "");
const memeRequest = (s) => /밈|유행어|신조어|유행.{0,3}말|유행하는/.test(s);
const describe = (t) =>
  "「" +
  t.term +
  "」" +
  (t.curated
    ? " 써 봐. " +
      t.meaning +
      (t.example ? "\n예를 들면, “" + t.example + "”" : "")
    : " 들어봤냐? " + t.meaning + " 정확한 쓰임은 밑에 원문 달아 둠.");
function intro(style) {
  return style === "tease"
    ? pick(["잠깐, 이거 내 전문인데? ", "내가 또 한 수 알려 준다 ㅋ "])
    : style === "blunt"
      ? pick(["딱 말해 줌. ", "ㅇㅋ, "])
      : "";
}
function calculation(s) {
  const hit = s.match(
    /^\s*(-?\d{1,9}(?:\.\d{1,6})?)\s*([+\-*/×÷x])\s*(-?\d{1,9}(?:\.\d{1,6})?)\s*(?:=|는|은|이|가|얼마|뭐야|뭐임|임|야|\s|\?)*$/i,
  );
  if (!hit) return "";
  const a = Number(hit[1]),
    b = Number(hit[3]);
  if ("/÷".includes(hit[2]) && b === 0)
    return "0으로는 못 나눠. 계산기도 거기선 퇴근함.";
  const result = {
    "+": a + b,
    "-": a - b,
    "*": a * b,
    "×": a * b,
    x: a * b,
    "/": a / b,
    "÷": a / b,
  }[hit[2].toLowerCase()];
  return (
    hit[1] +
    " " +
    hit[2] +
    " " +
    hit[3] +
    " = " +
    Number(result.toPrecision(13)) +
    ". 이건 암산 컷 ㅋ"
  );
}
export function planReply(input, history, words, style) {
  const lastBot = history
    .filter((x) => x.role === "assistant" && x.style)
    .at(-1);
  const previous = history.filter((x) => x.role === "user").at(-1)?.text ?? "";
  const followup =
    /^(다른 거|다른거|또|하나 더|다른 걸로|더 알려줘|다른건|그래서)[?!.~ㅋ\s]*$/.test(
      input,
    );
  const text = followup ? previous + " " + input : input;
  const matches = matchedTerms(text, words);
  const specific = words.find((w) =>
    spelling(input).includes(spelling(w.term)),
  );
  const make = (text, word = null, precise = false) => ({
    text,
    word,
    precise,
  });
  // Keep both real choices when a friend explicitly asks us to pick just one.
  const choice = input
    .trim()
    .match(
      /^([^,.!?]{1,28}?)(?:이랑|랑|하고|\s+아니면\s+|\s+vs\.?\s+)\s*([^,.!?]{1,28}?)\s*중(?:에|에서)?[^.!?]{0,28}(?:골라|고를래|픽해|뭐가\s*(?:나아|좋아))/i,
    );
  if (choice) {
    const options = choice
      .slice(1)
      .map((s) => s.replace(/^(?:그럼|야,?|오늘은|솔직히)\s+/, "").trim());
    return make(
      pick(options) + "! 하나만 고르라며. 나 이미 마음 정함 ㅋ",
      null,
      true,
    );
  }
  if (/^(?:안녕|ㅎㅇ|하이|반가워)[.!?~ㅋㅎ\s]*$/.test(input))
    return make(
      lastBot
        ? "또 왔냐 ㅋ 아까 하던 얘기 마저 할까?"
        : "ㅎㅇ, 뭐 하다 왔냐 ㅋ",
      null,
      true,
    );
  if (/^(?:고마워|ㄱㅅ|땡큐|고맙다)[.!?~ㅋㅎ\s]*$/.test(input))
    return make("뭐, 이 정도쯤이야 ㅋ", null, true);
  const reward = /말투|답변|노잼/.test(input) ? reaction(input) : null;
  if (reward && lastBot)
    return make(
      reward === "up"
        ? pick([
            "오, 방금 건 통했냐? 그 말투 기억해 둠 ㅋ",
            "ㅋ 취향 접수. 다음에 또 써먹는다.",
          ])
        : "ㅇㅋ 방금 그 말투 감점. 다음엔 다르게 받아쳐 볼게.",
      null,
      true,
    );
  const appointment = appointmentReply(input, history);
  if (appointment) return make(appointment, null, true);
  const remembered = rememberedQuote(input, history);
  if (remembered) return make(remembered, null, true);
  const calc = calculation(input);
  if (calc) return make(calc, null, true);
  if (
    (memeRequest(text) &&
      /요즘|추천|알려|무슨|뭐|뜻|소개|유행이야/.test(text) &&
      !/만들|지어|써서|섞어|활용|이용해/.test(text)) ||
    (specific && /뜻|뭐|설명|무슨/.test(text))
  ) {
    const pool = matches.length
      ? matches
      : words.filter((w) => w.date >= words[0].date.slice(0, 7));
    const unused = pool.filter(
      (w) => !history.slice(-6).some((m) => m.term === w.term),
    );
    const term = specific || pick(unused.length ? unused : pool);
    return make(intro(style) + describe(term), term, true);
  }
  const named = input.match(
    /(?:내\s*(?:이름|별명)(?:은|는)?\s+|나를\s+)([가-힣a-zA-Z0-9]{1,14}?)(?:이야|야|라고\s*불러|이라고\s*불러|임)[.!~\s]*$/,
  );
  if (named)
    return {
      ...make(named[1] + "? 접수. 이 방에서는 그렇게 부를게 ㅋ", null, true),
      name: named[1],
    };
  if (/내\s*(이름|별명).*(뭐|기억|알아)/.test(input)) {
    const name = history.filter((m) => m.name).at(-1)?.name;
    return make(
      name
        ? name + "잖아. 내 기억력 무시함? ㅋ"
        : "아직 못 들었는데? “내 이름은 보리야” 이런 식으로 알려 줘.",
      null,
      true,
    );
  }
  if (
    /^(?:(?:내가|나)\s*)?(?:방금|아까)\s*(?:내가\s*)?뭐(?:라(?:고)?|라고)?\s*(?:했(?:지|어|더라)?|물었지|물어봤지)[?!.~\s]*$/.test(
      input,
    )
  )
    return make(
      previous
        ? "방금 “" + previous.slice(0, 100) + "”라고 했잖아. 나 듣고 있었거든?"
        : "방금 들어왔잖아. 이제 말해 봐.",
      null,
      true,
    );
  if (
    !/[?？]|어떻게|방법|고장|실패|어렵|아프|아파|싫어/.test(text) &&
    /처음(?:으로)?\s*.{0,22}(?:해\s*봤|쳐\s*봤|타\s*봤|만들어\s*봤|배웠|도전했)/.test(
      text,
    )
  ) {
    const activity = text.match(
      /(기타|피아노|드럼|바이올린|스케이트|보드|수영|농구|베이킹|그림|코딩)/,
    )?.[1];
    const subject = activity
      ? activity + " 처음 해 본 거야?"
      : "첫 도전이었어?";
    return make(
      subject + " 그래서 어땠는데? 은근 잘해서 자랑하러 온 거 아님? ㅋ",
      null,
      true,
    );
  }
  if (/(?:역전(?:승|했)|결승골|우승했|이겼어)/.test(text))
    return make(
      "오, 그건 인정이지. 마지막에 뭐 했길래 이긴 건데? 하이라이트 풀어 봐 ㅋ",
      null,
      true,
    );
  if (
    /^(?:(?:나|오늘|진짜|너무|좀|완전)\s*)*(?:슬퍼|우울해|힘들어|속상해|불안해|외로워)[!.?ㅠㅜ\s]*$/.test(
      input,
    )
  )
    return make(
      pick([
        "그건 좀 속상할 만한데. 오늘 무슨 일 있었어? 듣고 있음.",
        "잠깐, 그 얘기는 장난 안 칠게. 뭐가 제일 걸렸는데?",
      ]),
      null,
      true,
    );
  const simpleMenu =
    /^(?:오늘\s*)?(?:(?:점메추|저메추|메뉴\s*추천|뭐\s*먹지)(?:\s*(?:해\s*줘|좀))?|배고파)[ㅋㅎ?!~.\s]*$/.test(
      input,
    );
  const menuFollowup =
    followup && menu.some((item) => lastBot?.text.includes(item));
  const foodConstraint = history
    .slice(-8)
    .some(
      (m) =>
        m.role === "user" &&
        /알레르기|채식|빼|못\s*먹|안\s*먹|싫어|말고|남은\s*재료/.test(m.text),
    );
  if ((simpleMenu || menuFollowup) && !foodConstraint) {
    const choices = menu.filter((x) => !lastBot?.text.includes(x));
    return make(
      intro(style) + pick(choices) + ". 이 조합이면 솔직히 반박 못 함 ㅋ",
      null,
      true,
    );
  }
  if (
    /^(?:아재개그|드립|농담)(?:\s*(?:하나|해\s*줘|쳐\s*봐|좀))*[?!.ㅋㅎ\s]*$/.test(
      input,
    ) ||
    (followup && jokes.includes(lastBot?.text))
  )
    return make(pick(jokes.filter((j) => j !== lastBot?.text)), null, true);
  if (
    /^(?:심심(?:해|하다|한데)?(?:\s*놀자)?|놀자|게임\s*하자)[!.?ㅋㅎ\s]*$/.test(
      input,
    )
  )
    return make(
      pick([
        "끝말잇기 ㄱ? 내가 먼저 간다. 기차!",
        "밸런스 게임 간다. 평생 급식에 피자만 나오기 vs 매일 다른 반찬인데 후식 없음. 골라 봐.",
      ]),
      null,
      true,
    );
  if (lastBot?.text.includes("기차!"))
    return make(
      input.startsWith("차")
        ? "오, 차로 시작했네. 그럼 나는 " +
            input.replace(/[.!?~]/g, "").slice(-1) +
            "으로 시작하는 단어 생각 중… 일단 네 점수 1점."
        : "기차니까 “차”로 시작해야지 ㅋ 차표 같은 거!",
    );
  if (/반찬|후식|피자/.test(input) && lastBot?.text.includes("밸런스 게임"))
    return make("그쪽 골랐네? 그럼 네가 다음 문제 내 봐. 내가 골라 줌.");
  if (/숙제|공부|시험|수학|과제|집중/.test(text))
    return make(
      intro(style) +
        pick([
          "일단 제일 만만한 거 하나만 펴. 5분 타이머 끝나고 계속할지 정해. 무슨 과목인데?",
          "지금 막힌 문제 딱 하나만 던져 봐. 숙제 54000개처럼 보여도 첫 문제부터 가는 거임.",
        ]),
    );
  if (/안녕|ㅎㅇ|하이|반가|누구야|자기소개/.test(text))
    return make(
      style === "tease"
        ? "드디어 왔냐 ㅋ 나 잼민이. 닉값 하는 중임. 넌 뭐 하다 옴?"
        : "ㅎㅇ. 나 잼민이인데, 뭐 하고 놀 거임?",
    );
  if (/어쩌라고|킹받|까불|긁혔/.test(text))
    return make("어쩌라고~ 먼저 말 건 사람 누구더라? ㅋ");
  if (/날씨|몇\s*도|뉴스|주가/.test(text))
    return make(
      "실시간 수치는 여기선 확인하기 어려워. 지금 보고 있는 내용 알려 주면 같이 얘기해 줌.",
    );
  if (matches.length) {
    const term = matches[0];
    if (term.term === "회사에 와졌어")
      return make(
        /회사|출근/.test(text)
          ? "의지로 출근했다고? 정신 차려 보니 회사에 와졌어… 그거 아님? ㅋ"
          : "눈 한 번 감았다 뜨면 학교에 와졌어… 등교 진짜 자동 진행임?",
        term,
      );
    if (
      style === "meme" ||
      term.tags.some((tag) => tag.length > 1 && text.includes(tag))
    )
      return make(
        term.example ||
          "이 얘기 들으니까 「" + term.term + "」 생각나는데? " + term.meaning,
        term,
      );
  }
  if (/고마|감사/.test(text)) return make("뭐, 고맙긴. 한 번 더 물어보든가 ㅋ");
  if (/잘\s*가|바이|잘\s*자/.test(text))
    return make("ㅇㅋ 잘 가. 다음에 오면 또 받아 줌.");
  return make(
    "잠깐, 방금 얘기는 제대로 못 알아들었어. 한 번만 다시 말해 줄래?",
  );
}
