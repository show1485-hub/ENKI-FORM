# 숨숨집 업데이트 도우미: 앱의 「업데이트」 버튼을 누르면 git pull 하고 앱 컨테이너만 다시 빌드한다.
FROM node:22-alpine
RUN apk add --no-cache git docker-cli docker-cli-compose && git config --global --add safe.directory '*'
WORKDIR /updater
COPY index.js .
CMD ["node", "index.js"]
