# 잼민AI

[잼민AI 대화방 열기](https://dohoon819.github.io/jaemmin-chat/)

GitHub Pages에서 바로 입장하는 한국어 채팅방. 방문자는 로그인이나 모델 설치 없이 잼민이에게 말을 걸 수 있어.

## 대화 규칙

- 사용자가 새 말을 13~15번 걸 때마다 한 번씩 읽씹이나 안읽씹을 무작위로 골라. 안읽씹이면 내 말풍선에 숫자 1이 남아.
- “내 톡 좀 읽어”처럼 읽거나 답하라는 독촉을 직접 한두 번 보내면 잼민이가 미뤘던 메시지를 인용해서 답해. 대기 중의 다른 잡담은 독촉 횟수에서 빠져. 새로고침해도 이어져.
- 밈은 고구마팜 월간 모음에서 하루에 한 번 갱신해. 밈을 인용한 답변에는 원문 링크가 붙어.

## 모델과 대화 기록

공유 추론 서버가 GitHub Release의 Qwen3-0.6B GGUF를 가져와 SHA-256을 확인하고 llama.cpp로 실행해. 방문자의 브라우저에는 웹 화면과 텍스트만 전달돼. 일반 대화에서는 현재 메시지와 최근 대화 일부를 서버로 보내. 서버 코드는 대화를 따로 저장하거나 로그에 쓰지 않아. 계산과 밈 사전 같은 기능은 브라우저에서 바로 처리해. 연결이 끊기면 내장 답변이라는 표시를 붙여.

최근 대화 100개와 말투 평가는 브라우저에 저장돼. 새 대화를 시작하면 그 방의 메시지가 지워져.

## 출처

- [Qwen3-0.6B](https://huggingface.co/Qwen/Qwen3-0.6B) · [Unsloth GGUF 양자화](https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/tree/50968a4468ef4233ed78cd7c3de230dd1d61a56b) · Apache 2.0
- [llama.cpp](https://github.com/ggml-org/llama.cpp/tree/b6500) · MIT
- [고구마팜 월간 밈 모음](https://gogumafarm.kr/?p=57875)
- [Galmuri 글꼴](https://github.com/quiple/galmuri) · SIL OFL, [Bootstrap Icons](https://icons.getbootstrap.com/) · MIT
