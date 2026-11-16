FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --omit=dev

COPY . .
RUN npm run build

ENV PORT=8787
EXPOSE 8787
VOLUME ["/app/data"]

CMD ["node", "src/platforms/node/server.js"]
