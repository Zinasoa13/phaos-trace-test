module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/**/*.spec.ts'],
  transform: {
    '^.+\\.(t|j)s$': [
      'ts-jest',
      {
        tsconfig: '<rootDir>/tsconfig.json',
        diagnostics: false,
      },
    ],
  },
  transformIgnorePatterns: [
    'node_modules/.pnpm/(?!(@nestjs\\+axios|@nestjs\\+config))',
  ],
  setupFilesAfterEnv: ['<rootDir>/setup.ts'],
  clearMocks: true,
};
