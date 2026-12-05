const article = (id) => "https://gogumafarm.kr/?p=" + id;
const initial = [
  [
    57875,
    "2026-11-24",
    "회사에 와졌어",
    "정신 차려 보니 어느새 도착했다는 말. 가기 싫은 곳에 도착했을 때 특히 잘 어울려.",
    ["등교", "출근", "학교", "도착", "회사"],
    "등교 완료? 눈 깜빡했더니 학교에 와졌어… 이거잖아 ㅋ",
  ],
  [
    57875,
    "2026-11-24",
    "이 부분 진짜 감동",
    "마음에 쏙 든 대목을 화살표로 콕 집어서 호들갑 떨 때 써.",
    ["칭찬", "감동", "선물", "간식", "고마", "좋아"],
    "“간식 사 왔어” ← 이 부분 진짜 감동.",
  ],
  [
    57875,
    "2026-11-24",
    "어차피 오늘 울려고 했음",
    "감동해서 울컥한 걸 들키기 싫을 때 미리 울 계획이었다고 우기는 말이야.",
    ["눈물", "감동", "울컥", "영화"],
    "눈에 먼지 들어간 거임. 어차피 오늘 울려고 했음.",
  ],
  [
    57875,
    "2026-11-24",
    "54000개",
    "갖고 싶거나 잔뜩 하고 싶은 걸 터무니없이 큰 숫자로 부풀리는 드립.",
    ["배고", "간식", "먹고", "떡볶이", "많이", "숙제"],
    "숙제 딱 한 장인데 내 눈에는 54000개로 보임.",
  ],
  [
    57875,
    "2026-11-24",
    "라우럴",
    "공연에서 관객에게 더 크게 외쳐 달라는 “Louder!”가 이렇게 들린다는 밈이야.",
    ["음악", "무대", "공연", "응원", "소리"],
    "응원 소리 그게 끝임? 라우럴~",
  ],
  [
    56935,
    "2026-10-27",
    "이거 제 이모지야",
    "자기 표정이나 행동이 어떤 이모지랑 똑같을 때 그 이모지 주인 행세를 하는 말.",
    ["표정", "이모지", "이모티콘", "닮"],
    "😎 이거 제 이모지야. 반박은 안 받음.",
  ],
  [
    56935,
    "2026-10-27",
    "나 왜 이게 영원할 것 같지?",
    "좋아하는 순간이 쭉 이어졌으면 할 때 혼잣말처럼 던지는 밈이야.",
    ["방학", "주말", "행복", "휴일"],
    "나 왜 주말이 영원할 것 같지? 월요일은 눈치껏 빠져.",
  ],
];
export const baseline = initial.map(
  ([post, date, term, meaning, tags, example]) => ({
    term,
    meaning,
    tags,
    example,
    date,
    url: article(post),
    curated: true,
  }),
);

const groups = {
  학교: ["학교", "등교", "수업", "시험", "학생"],
  먹거리: ["먹", "간식", "음식", "배고", "메뉴"],
  게임: ["게임", "플레이", "캐릭터", "레벨"],
  음악: ["음악", "노래", "목소리", "공연", "가사", "무대"],
  일상: ["일상", "출근", "회사", "퇴근", "일정"],
  기분: ["기분", "행복", "감정", "기쁨", "슬픔", "반응"],
  친구: ["친구", "사람", "관계", "대화"],
  영상: ["영상", "동작", "춤", "챌린지", "패러디"],
};
function plain(html) {
  const box = document.createElement("textarea");
  box.innerHTML = html.replace(/<[^>]*>/gs, " ");
  return box.value.replace(/\s+/g, " ").trim();
}
const key = (s) => s.replace(/[\s\p{P}\p{S}]/gu, "");
export function collectPosts(posts) {
  const terms = [];
  for (const post of posts) {
    if (
      !Number.isInteger(post.id) ||
      !/^\d{4}-\d\d-\d\d/.test(post.date) ||
      !/\d+월 최신 밈 모음/.test(plain(post.title?.rendered ?? ""))
    )
      continue;
    const sections = (post.content?.rendered ?? "")
      .split(/<h3\b[^>]*>/i)
      .slice(1);
    for (const section of sections) {
      const end = section.search(/<\/h3>/i);
      if (end < 0) continue;
      const heading = plain(section.slice(0, end));
      if (
        !/^\p{Extended_Pictographic}/u.test(heading) ||
        /어떤 밈|활용|인사이트|콘텐츠인가요/.test(heading)
      )
        continue;
      const term = heading.replace(/^[^가-힣a-zA-Z0-9~“‘「]+/u, "").trim();
      if (term.length < 2 || term.length > 42) continue;
      const known = baseline.find(
        (t) =>
          t.url === article(post.id) &&
          (key(term).includes(key(t.term)) ||
            (t.term.startsWith("나 왜") && term.startsWith("나 왜"))),
      );
      if (known) {
        terms.push(known);
        continue;
      }
      const passage = plain(section.slice(end + 5).split(/📌/u)[0]).slice(
        0,
        1600,
      );
      const categories = Object.entries(groups)
        .map(([name, words]) => ({
          name,
          words: words.filter((w) => passage.includes(w) || term.includes(w)),
        }))
        .filter((x) => x.words.length)
        .sort((a, b) => b.words.length - a.words.length)
        .slice(0, 2);
      terms.push({
        term,
        date: post.date.slice(0, 10),
        url: article(post.id),
        tags: categories.flatMap((c) => [c.name, ...c.words]),
        meaning: categories.length
          ? "원문에서 함께 다룬 주제 · " +
            categories.map((c) => c.name).join(", ")
          : "월간 밈 모음에서 발견한 표현이야.",
        example: "",
        curated: false,
      });
    }
  }
  return terms;
}
export function mergeTerms(online = []) {
  const byName = new Map();
  for (const item of [...baseline, ...online].sort((a, b) =>
    b.date.localeCompare(a.date),
  )) {
    if (!byName.has(key(item.term))) byName.set(key(item.term), item);
  }
  return [...byName.values()].slice(0, 50);
}
export async function fetchTerms() {
  const params = new URLSearchParams({
    search: "최신 밈 모음",
    per_page: "4",
    _fields: "id,date,title,content",
  });
  const response = await fetch(
    "https://gogumafarm.kr/wp-json/wp/v2/posts?" + params,
    {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!response.ok) throw new Error("feed");
  const terms = collectPosts(await response.json());
  if (!terms.length) throw new Error("empty");
  return terms;
}
export function matchedTerms(message, words) {
  const normalized = key(message.toLowerCase());
  return words
    .map((word, index) => {
      const exact = normalized.includes(key(word.term.toLowerCase()));
      const score =
        (exact ? 50 : 0) + word.tags.filter((w) => message.includes(w)).length;
      return { word, index, score };
    })
    .filter((x) => x.score)
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.word.curated) - Number(a.word.curated) ||
        a.index - b.index,
    )
    .map((x) => x.word);
}
