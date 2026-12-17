// @ts-check
/** @type {import('beachball').BeachballConfig} */
const config = {
  commit: false,
  // Preserve both existing changelog formats with Beachball v3.
  generateChangelog: true,
  groupChanges: true,
  ignorePatterns: [
    '.*ignore',
    'api-extractor.json',
    'jest.config.js',
    '**/__tests__/**',
    '**/*.spec.ts',
    '**/*.test.ts',
  ],
};

module.exports = config;
