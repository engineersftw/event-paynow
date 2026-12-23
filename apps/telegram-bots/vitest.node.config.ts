import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'node',
    dir: '../..',
    include: ['apps/telegram-bots/test/node/**/*.test.ts', 'libs/sg-payment-qr/test/**/*.test.ts'],
    environment: 'node',
  },
});
