FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json ./
COPY ../../packages/shared /shared
WORKDIR /shared
RUN npm install && npm run build
WORKDIR /app
RUN npm install
COPY . .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./
COPY --from=builder /shared/dist /shared/dist
COPY --from=builder /shared/package.json /shared/package.json
COPY src/db/migrations ./dist/db/migrations
EXPOSE 4000
CMD ["node", "dist/index.js"]
