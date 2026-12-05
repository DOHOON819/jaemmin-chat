// A pair stays together so a short answer never loses the question it answers.
const newTopic =
  /^(?:그건\s*그렇고|(?:완전\s*)?(?:다른|새로운|새)\s*(?:얘기|얘긴|이야기|이야긴|질문|주제)|화제(?:를)?\s*바[꿔꾸]|주제(?:를)?\s*바[꿔꾸])/;
const generic =
  /^(?:오늘|내일|어제|지금|그거|그걸|아까|하나|우리|나도|그럼|근데|말해|알려|추천|다시|기억|있어|왜|이름|내가|제일|말한|뭐였|어떻게|해줘)$/;

export function keywords(input) {
  return new Set(
    (input.toLowerCase().match(/[가-힣a-z0-9]+/g) || [])
      .map((t) =>
        t.replace(
          /(?:이었지|였지|이었어|였어|에서는|으로는|에서|한테|에게|으로|이랑|랑|까지|부터|하고|은|는|을|를|이|가|에|도)$/,
          "",
        ),
      )
      .filter((t) => t.length >= 2 && !generic.test(t)),
  );
}

export function contextFor(input, history) {
  if (newTopic.test(input.trim())) return [];
  const pairs = [];
  let user;
  for (const m of history) {
    if (m.kind || typeof m.text !== "string") continue;
    if (m.role === "user") user = m;
    else if (user && m.role === "assistant") {
      pairs.push([user, m]);
      user = undefined;
    }
  }
  const boundary = pairs.findLastIndex((pair) =>
    newTopic.test(pair[0].text.trim()),
  );
  if (boundary > 0 && !/아까|이전|전에|다시|기억/.test(input))
    pairs.splice(0, boundary);
  const last = pairs.slice(-2);
  const terms = keywords(input);
  const older = pairs.slice(0, -2);
  if (
    /^(?!.*(?:아까|우리|그거|그걸|그럼|그때)).{2,30}(?:이름\s*(?:하나\s*)?지어|번역해|정의해)/.test(
      input,
    ) &&
    !pairs.some((pair) =>
      pair.some((m) => [...terms].some((t) => m.text.includes(t))),
    )
  )
    return [];
  let best,
    bestScore = 0;
  for (const pair of older) {
    const source = pair[0].text.toLowerCase();
    const reply = pair[1].text.toLowerCase();
    let score = 0;
    for (const word of terms)
      score += source.includes(word) ? 2 : reply.includes(word) ? 1 : 0;
    if (score && score >= bestScore) {
      bestScore = score;
      best = pair;
    }
  }
  const selected = (best ? [best, ...last] : last).flat();
  const share = Math.min(240, Math.floor(500 / Math.max(1, selected.length)));
  return selected.map((m) => {
    const text = m.text.trim();
    // Corrections often occur at the end of a long message.
    return {
      role: m.role,
      text:
        text.length <= share
          ? text
          : text.slice(0, Math.floor(share / 2) - 2) +
            " … " +
            text.slice(-Math.floor(share / 2) + 1),
    };
  });
}
