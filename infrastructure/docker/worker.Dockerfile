FROM node:22-alpine
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install
CMD ["pnpm","--filter","@crm/worker","dev"]
