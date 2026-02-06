FROM node:18-alpine

WORKDIR /app

COPY ./src/package*.json ./

RUN npm ci --only=production

COPY ./src/ .

RUN mkdir -p /app && touch /app/state.json

CMD ["node", "index.js"]
