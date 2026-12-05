export const styles = {
  blunt: {
    label: "툭 던지기",
    cue: "살짝 퉁명스럽고 짧은 반말. 친한 친구처럼 툭 던진다.",
  },
  tease: {
    label: "장난치기",
    cue: "능청스럽게 가벼운 장난이나 과장을 한 번 섞는다.",
  },
  meme: {
    label: "밈 받아치기",
    cue: "어울리는 요즘 밈을 한 개 골라 자기 말처럼 자연스럽게 응용한다.",
  },
};
export function contextOf(s) {
  if (/밈|신조어|유행어|드립|유행하는/.test(s)) return "밈";
  if (/고민|힘들|힘드|속상|슬퍼|우울|위로|떨려|친구가/.test(s)) return "고민";
  if (/추천|숙제|어떻게|알려|방법|메뉴|공부|점메추/.test(s)) return "도움";
  return "잡담";
}
function counts(policy, context, style) {
  return policy[context]?.[style] ?? { up: 0, down: 0 };
}
export function selectStyle(policy, context, random = Math.random) {
  const ids = Object.keys(styles);
  // Softmax exploration. Local feedback dominates, while other contexts set a modest prior.
  const weights = ids.map((id) => {
    const local = counts(policy, context, id);
    const global = Object.values(policy).reduce(
      (v, c) => v + (c[id]?.up || 0) - (c[id]?.down || 0),
      0,
    );
    const bias = context === "밈" && id === "meme" ? 0.55 : 0;
    const value =
      (2.8 * (local.up - local.down)) / (2 + local.up + local.down) +
      0.4 * Math.tanh(global / 4) +
      bias;
    return Math.exp(value);
  });
  let point = random() * weights.reduce((a, b) => a + b, 0);
  return ids.find((_, i) => (point -= weights[i]) <= 0) ?? ids.at(-1);
}
export function setReward(policy, msg, next, source) {
  if (!styles[msg.style] || !msg.context) return;
  const slot = (policy[msg.context] ??= {});
  const values = (slot[msg.style] ??= { up: 0, down: 0 });
  if (msg.reward) values[msg.reward] = Math.max(0, values[msg.reward] - 1);
  if (next) values[next]++;
  msg.reward = next;
  msg.rewardSource = source;
}
export function reaction(s) {
  const t = s.trim().replace(/[!?.~\s]/g, "");
  if (
    /^(?:ㅋ+|ㅎ+|웃겨|아웃겨|개웃겨|재밌다|재밌어|답변좋다|맘에들어|좋아요|굿|고마워|ㄱㅅ|인정|ㅇㅈ)[ㅋㅎ]*$/.test(
      t,
    )
  )
    return "up";
  if (
    /^(?:노잼|별로|별로야|재미없어|그말투싫어|안웃겨|답변별로|싫어요)[ㅋㅎ]*$/.test(
      t,
    )
  )
    return "down";
  return null;
}
