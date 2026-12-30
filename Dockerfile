FROM node:22-bookworm-slim
WORKDIR /app
# better-sqlite3 를 직접 빌드해야 할 때(미리 만든 파일이 없는 Node 버전) 필요한 도구
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev || npm install --omit=dev
COPY server ./server
COPY public ./public
# 업데이트 확인용: 어느 버전으로 빌드했는지 (업데이트 도우미가 넣어 줌)
ARG GIT_SHA=
ENV GIT_SHA=$GIT_SHA
ENV NODE_ENV=production DATA_DIR=/app/data PORT=3000
EXPOSE 3000
VOLUME ["/app/data"]
CMD ["node", "server/index.js"]
