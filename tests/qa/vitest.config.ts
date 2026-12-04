import { defineConfig } from 'vitest/config'

// QA 獨立測試專用設定。專案根目錄的 vite.config.ts 只收 src/**，因此 `npm test` 不會跑 tests/qa。
// 執行方式（不需修改他人檔案）：  npx vitest run --config tests/qa/vitest.config.ts
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/qa/**/*.test.ts'],
    testTimeout: 60_000,
  },
})
