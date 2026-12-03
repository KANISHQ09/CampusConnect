module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src', '<rootDir>/test'],
  testMatch: ['**/*.spec.ts'],
  moduleNameMapper: {
    '^@campus-connect/shared-types$': '<rootDir>/../../packages/shared-types/src/index.ts',
    '^@campus-connect/validation$': '<rootDir>/../../packages/validation/src/index.ts',
    '^@campus-connect/database$': '<rootDir>/../../packages/database/src/index.ts',
  },
};
