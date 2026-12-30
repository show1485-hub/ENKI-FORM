FROM node:22-bookworm-slim
WORKDIR /app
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
