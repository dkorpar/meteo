import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['{app/src,shared,pipeline,tools}/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
