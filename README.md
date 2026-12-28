# ENKI-FORM

소설처럼 읽히는 AI 캐릭터 채팅 웹앱이에요. 휴대폰과 PC 브라우저에서 같이 쓸 수 있어요.
오픈라우터(OpenRouter)로 모델을 부르고, Gemini 같은 **암시적 캐싱이 잘 맞도록 프롬프트 순서를 직접 관리**해요.

## 지금 되는 것 (v0.1)

- 실리태번·루미버스식 캐릭터 카드 가져오기 (PNG / JSON, V1·V2·V3)
- 말풍선 없는 소설형 채팅: 스트리밍, 다시 쓰기(답변 넘기기), 수정, 복사, 여기서부터 지우기
- 보기 설정: 테마 6가지, 캐릭터·나의 일반/대사/묘사 글씨색, 글자 크기, 줄·문단 간격, 자간, 줄바꿈, 정렬, 좌우 여백, 자동 스크롤, 헤더 자동 숨김
  - 「이 채팅에 적용」 / 「모든 채팅에 저장」 (기기별로 브라우저에 저장)
- 채팅 위쪽에 실제 **캐시 적중률** 표시 (최근 답변들의 `cached_tokens ÷ prompt_tokens`)
- 비밀번호 로그인
- 홈 화면에 앱처럼 추가 가능 (PWA)

다음 단계: 단기·장기 기억 요약과 기억 노트, 로어북.

## 캐시를 지키는 방법

암시적 캐싱은 **요청의 앞부분이 바이트 단위로 똑같을 때만** 적중해요. 그래서 ENKI-FORM은 이렇게 보내요.

1. **맨 앞 시스템 블록은 항상 같은 글자**: 시스템 프롬프트 + 캐릭터 설명 + 페르소나 + 대화 예시. 시간이나 랜덤 값은 넣지 않아요.
2. **바뀌는 지침은 마지막 사용자 메시지 안에만** 붙여요. 중간에 시스템 메시지를 끼우면 일부 공급자가 맨 앞으로 합쳐 버려서 캐시가 깨지거든요.
3. **기록은 묶음으로 잘라요.** 기록이 한도를 넘으면 한 개씩이 아니라 `한 번에 자를 메시지 수`(기본 20개)만큼 한꺼번에 잘라서, 여러 턴 동안 앞부분이 그대로 유지돼요.
4. **같은 채팅은 같은 공급자로**: 오픈라우터 `session_id`에 채팅 ID를 넣어요.

Gemini 4는 명시적 캐싱을 지원하지 않아서 적중이 100% 보장되지는 않아요. 위 규칙은 적중 확률을 최대로 올리는 방법이에요.

## 설치 (AWS Lightsail · Ubuntu · Docker)

이미 Docker가 깔려 있다면 1번은 건너뛰세요.

```bash
# 1) Docker 설치
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER   # 한 번 로그아웃했다가 다시 접속

# 2) 내려받기
git clone https://github.com/show1485-hub/ENKI-FORM.git
cd ENKI-FORM

# 3) 설정 파일 만들기
cp .env.example .env
nano .env   # OPENROUTER_API_KEY 와 ENKI_PASSWORD 를 채우기

# 4) 켜기
docker compose up -d --build
```

브라우저에서 `http://서버주소:3000` 으로 들어가면 돼요. Lightsail **네트워킹 → 방화벽**에서 3000번 포트(TCP)를 열어 주세요.

### 업데이트

```bash
cd ENKI-FORM
git pull
docker compose up -d --build
```

캐릭터와 채팅은 `data/` 폴더에 있어서 업데이트해도 그대로 남아요. 백업은 `data/` 폴더만 복사하면 돼요.

### HTTPS로 쓰고 싶다면

도메인이 있다면 Caddy를 앞에 두는 게 가장 쉬워요. 그때는 `.env`에서 `COOKIE_SECURE=1`, `TRUST_PROXY=1`로 바꿔 주세요.

## 주의

- `.env` 파일(API 키, 비밀번호)은 **절대 GitHub에 올리지 마세요.** `.gitignore`에 이미 들어 있어요.
- `ENKI_PASSWORD`를 비워 두면 로그인 없이 열려요. 서버에 올릴 땐 꼭 정해 주세요.

## 개발

```bash
npm install
cp .env.example .env
node --env-file=.env server/index.js
npm test
```

글꼴: [Pretendard](https://github.com/orioncactus/pretendard) (SIL OFL 1.1)
