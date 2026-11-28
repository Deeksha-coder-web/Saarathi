# Saarathi: voice-first ride assistant prototype.
# A small Node server serves the app and keeps the Sarvam API key on the server side.
FROM node:22-alpine
WORKDIR /srv
COPY package.json ./
COPY server/ ./server/
COPY app/ ./app/
ENV PORT=8080 NODE_ENV=production
EXPOSE 8080
USER node
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:8080/api/config >/dev/null || exit 1
CMD ["node", "server/server.js"]
