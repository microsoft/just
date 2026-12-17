import type { BeachballConfig } from 'beachball';

export default {
  commit: false,
  disallowedChangeTypes: ['major'],
  groupChanges: true,
  ignorePatterns: [
    '.*ignore',
    'api-extractor.json',
    'jest.config.js',
    '**/__tests__/**',
    '**/*.spec.ts',
    '**/*.test.ts',
  ],
} satisfies BeachballConfig;
