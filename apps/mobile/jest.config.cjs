module.exports = {
  rootDir: __dirname,
  testEnvironment: 'node',
  testMatch: [
    '<rootDir>/src/services/distributions.api.spec.ts',
    '<rootDir>/src/services/distribution-sync.service.spec.ts',
    '<rootDir>/src/services/mouvement-sync.service.spec.ts',
    '<rootDir>/src/types/auth.spec.ts',
    '<rootDir>/src/utils/recadrageVisee.spec.ts',
  ],
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        diagnostics: false,
        tsconfig: {
          module: 'CommonJS',
          moduleResolution: 'Node',
          target: 'ES2022',
          esModuleInterop: true,
          allowSyntheticDefaultImports: true,
          isolatedModules: true,
        },
      },
    ],
  },
};
