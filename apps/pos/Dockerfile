FROM docker.io/library/node:24-alpine AS build

WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json ./
COPY apps/pos/package.json apps/pos/package.json
COPY apps/telegram-bots/package.json apps/telegram-bots/package.json
COPY libs/sg-payment-qr/package.json libs/sg-payment-qr/package.json
RUN npm install --global "$(node -p 'require("./package.json").packageManager')" \
    && pnpm --filter 'paynow-pos...' install --frozen-lockfile

COPY apps/pos/ apps/pos/
COPY libs/sg-payment-qr/ libs/sg-payment-qr/
RUN pnpm --filter paynow-pos build \
    && pnpm --filter paynow-pos pm deploy --prod /release

FROM docker.io/library/node:24-alpine

ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /release/ ./
COPY --chown=node:node apps/pos/supabase-ca.crt /app/supabase-ca.crt
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
