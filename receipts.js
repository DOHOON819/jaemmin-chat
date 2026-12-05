export function openRound(
  original,
  history,
  style,
  context,
  room = {},
  random = Math.random,
) {
  room.messagesUntilIgnore ??= 13 + Math.floor(random() * 3);
  room.messagesUntilIgnore--;
  let mode = "reply";
  if (room.messagesUntilIgnore === 0) {
    mode = random() < 0.5 ? "read" : "unread";
    delete room.messagesUntilIgnore;
  }
  return {
    original,
    history,
    style,
    context,
    mode,
    target: mode === "reply" ? 0 : 1 + Math.floor(random() * 2),
    count: 0,
    phase: "waiting",
  };
}
// Match requests directed at this conversation, in both spaced and casual Korean.
const requestReply = [
  /(?:답장|대답|답변|응답|대꾸|반응|답)(?:을|를|은|는|이|가)?(?:제발|빨리|얼른|어서|한번만|한마디만|좀|쫌|한번)*(?:해|하라고|하라|하자|하셈|하시|하실|하죠|할래|할거|할꺼|안해|안하|안할|줘|주라|주세|주실|주면|줄래|줄수|줄거|주셈|달라|달라고|보내|부탁)/,
  /(?:답장|대답|답변|응답|대꾸|답)(?:은|이|가|도|을|를)?(?:아직(?:도)?|왜|대체|도대체|이렇게|계속|이리)*(?:없|늦|느려|안오|안와|안주|안줘|안해|안하|언제|아직이)/,
  /(?:답장|대답|답변|응답|대꾸|답)(?:을|를)?(?:기다리|기다렸|기다린)/,
  /(?:대답|답장|답변|응답|대꾸|답)(?:은|는)?(?:좀|쫌)(?:요|제발)?$/,
  /(?:아까|방금)(?:내가)?(?:물어본|물었던|한질문)(?:거|건|것|건데)?(?:부터)?(?:알려|말해|어떻게됐)/,
  /(?:언제|언제쯤)(?:쯤|이면|까지)?(?:내|나한테|내말에|내질문에)?(?:답|대답|대꾸|응답)/,
  /(?:한마디|말)(?:라도|이라도|좀|쫌)(?:해|해줄|하라|해주|해봐)|왜(?:아무)?말(?:이없|을안해|안해|없)/,
  /^(?:(?:야|제발|빨리|얼른|어서|빨랑|좀|쫌|잼민아))*(?:답장|대답|답변|응답|대꾸|답)(?:좀|쫌|제발|빨리|얼른|아직)?$/,
];
const requestAttention = [
  /(?:내|아까|보낸|위에|방금)?(?:메시지|메세지|문자|채팅|카톡|톡|디엠|질문|내말)(?:이나|부터|을|를|좀|쫌)*(?:봐|봤|보라|보긴|안보|확인|읽|안읽|씹|무시)/,
  /(?:읽씹|안읽씹|씹지마|왜씹|왜무시|왜안읽|왜안보|왜안봐|읽으라고|읽어달라|읽어달라고)/,
  /^(?:야|제발|빨리|얼른|좀|쫌|아직|아직도|왜|너|안)*(?:읽어|읽었|읽냐|읽니|읽으셈|읽긴|봐줘|봤어|보고있|듣고있)(?:봐|봄|보라|줘|주세요|주라|줄래|냐|니|어|음|어요|지|잖아|는거야|는거지|라고|라|좀|쫌)*$/,
  /(?:언제까지|얼마나더|얼마나)(?:더|날|나를)?기다(?:려야|리게|릴까)|^(?:나|나지금)?(?:아직도|계속|한참|하염없이|목빠지게)기다(?:리는중|리고있|리잖|렸)/,
  /^(?:나는|나|나지금|여기서)?(?:기다리고있(?:어|잖아)|기다리는중)(?:요)?$/,
  /(?:나|내가|나만)혼자(?:떠드|말하|얘기하)|(?:내말|내질문)(?:이|은|는)?(?:안들려|안보여|못봤|씹는|무시)/,
];
const notDirectedHere = [
  /(?:친구|동생|언니|오빠|엄마|아빠|선생님|걔|그사람)(?:가|이|는|은|한테|에게|도)(?:.*)(?:답|읽|씹|기다|연락)/,
  /(?:책|소설|만화|기사|문제집|교과서)(?:을|를|은|는)?(?:좀)?읽|(?:정답|해답|오답|문제의?답|퀴즈의?답)/,
  /(?:내가|제가)(?:이따|나중에|대신|먼저)?(?:대답|답장|답변|답)(?:을|를)?(?:해줄|할게|할께)|(?:읽씹|안읽씹)(?:당했|당한|이라는|이무슨)/,
  /(?:뜻이|뜻은|뜻을|무슨뜻|라는뜻|라는말|라고(?:말|했|보냈|물었)|라는표현|하는법|하는방법|기능|예문|예시|버튼)/,
  /(?:답장|대답|답변|답|메시지|메세지|톡|읽)(?:.{0,10})(?:고마|감사|하지마|안(?:해|줘|주셔|보내|보셔|하셔)도|필요없|천천히|나중에|괜찮|보내지마)|(?:천천히|나중에)(?:.{0,6})(?:답|읽)|읽지마|안읽어도/,
];
export function isReminder(input) {
  const clauses = input
    .normalize("NFC")
    .replace(/“[^”]*”|‘[^’]*’|"[^"]*"|'[^']*'/gu, "")
    .split(/[.!?！？…。;\n]+|그런데|근데|그래도/u);
  return clauses.some((clause) => {
    const text = clause
      .replace(/답답/g, " ")
      .replace(/[\s\p{P}\p{S}]/gu, "")
      .replace(/[ㅋㅎㅠㅜ]+$/u, "");
    if (!text || notDirectedHere.some((rule) => rule.test(text))) return false;
    return (
      requestReply.some((rule) => rule.test(text)) ||
      requestAttention.some((rule) => rule.test(text))
    );
  });
}
function markReady(room, at) {
  room.round.phase = "ready";
  for (const m of room.messages) {
    if (m.role === "user" && (m.readAt === null || m.readAt > at))
      m.readAt = at;
  }
}
export function restoreRoom(room) {
  // Preserve credit for older saved rounds with longer reminder targets.
  if (room?.round?.target > 2) {
    room.round.target = 2;
    if (room.round.count >= 2) markReady(room, Date.now());
  }
  return room;
}
export function acceptMessage(room, msg, fromComposer = true) {
  const round = room.round;
  msg.readAt = round.mode === "unread" ? null : msg.at;
  if (round.mode === "read") msg.readAt += 700;
  if (msg.id !== round.original.id) {
    const reminder = fromComposer && isReminder(msg.text);
    msg.kind = reminder ? "nudge" : "aside";
    if (reminder) round.count++;
  }
  room.messages.push(msg);
  if (round.count >= round.target) markReady(room, msg.at);
}
