# 잼민AI

[잼민AI 대화방 열기](https://dohoon819.github.io/jaemmin-chat/)

GitHub Pages에서 바로 입장하는 한국어 채팅방. 방문자는 로그인이나 모델 설치 없이 잼민이에게 말을 걸 수 있어.

## 대화 규칙

- 사용자가 새 말을 13~15번 걸 때마다 한 번씩 읽씹이나 안읽씹을 무작위로 골라. 안읽씹이면 내 말풍선에 숫자 1이 남아.
- “내 톡 좀 읽어”처럼 읽거나 답하라는 독촉을 직접 한두 번 보내면 잼민이가 미뤘던 메시지를 인용해서 답해. 대기 중의 다른 잡담은 독촉 횟수에서 빠져. 새로고침해도 이어져.
- 밈은 고구마팜 월간 모음에서 하루에 한 번 갱신해. 밈을 인용한 답변에는 원문 링크가 붙어.

## 모델과 대화 기록

공유 서버가 GitHub Release의 Qwen3-0.6B GGUF를 검증한 뒤 llama.cpp로 실행해. 첫 입력을 쓰는 동안 서버를 준비하고, 같은 서버가 살아 있는 동안 모델을 메모리에서 재사용해. 방문자의 브라우저에는 웹 화면과 텍스트만 전달돼. 일반 대화에서는 현재 메시지와 최근 대화 일부를 서버로 보내. 서버 코드는 대화를 따로 저장하거나 로그에 쓰지 않아. 계산, 밈 사전, 전에 직접 말한 사실의 인용, 사람·시간·장소가 명확한 약속 확인은 브라우저에서 바로 처리해. 연결이 끊기면 내장 답변이라는 표시를 붙여.

최근 대화 100개와 말투 평가는 브라우저에 저장돼. 새 대화를 시작하면 그 방의 메시지가 지워져.

## 출처

- [Qwen3-0.6B](https://huggingface.co/Qwen/Qwen3-0.6B) · [Unsloth GGUF 양자화](https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/tree/50968a4468ef4233ed78cd7c3de230dd1d61a56b) · Apache 2.0
- [llama.cpp](https://github.com/ggml-org/llama.cpp/tree/b9000) · MIT
- [고구마팜 월간 밈 모음](https://gogumafarm.kr/?p=57875)
- [Galmuri 글꼴](https://github.com/quiple/galmuri) · SIL OFL, [Bootstrap Icons](https://icons.getbootstrap.com/) · MIT

## 개발과 배포

- 정적 화면은 main 브랜치의 루트를 GitHub Pages로 배포해. 로컬 미리 보기는 `python -m http.server 8000`, 회귀 테스트는 `node --test`로 실행해. 공개 추론 서버는 운영 Pages 출처의 브라우저 요청을 허용해.
- 서버 함수는 `server/chat.cjs`, 말투 설정과 검사는 `persona.mjs`에 있어. 직전 두 차례의 문답과 현재 화제에 맞는 과거 문답 한 쌍까지 골라 보내. 메시지를 보류한 동안의 독촉은 문맥에서 빼고, 정체성은 매번 별도 시스템 메시지로 전달해. 모델이 존댓말을 내면 반말로 바꾸거나 원래 질문에 맞는 내장 답변을 골라.
- 서버를 재배포할 때는 Linux x86-64용 정적 llama.cpp 실행 파일을 사용해. Alpine 3.22에서 `server/build-runtime.sh /tmp/llama-server`로 빌드한 다음 `python server/package-function.py /tmp/llama-server /tmp/chat.zip`으로 Netlify용 함수를 묶어. 함수 이름은 `chat`이야. 모델은 서버가 처음 요청을 받을 때 Release에서 가져오고 실행 환경이 유지되는 동안 재사용해.
- 운영자가 재배포할 때는 빈 정적 디렉터리와 chat.zip만 든 함수 디렉터리를 준비해서 해당 Netlify 프로젝트에 `netlify deploy --prod --no-build --dir <정적-디렉터리> --functions <함수-디렉터리>`를 실행해.
