/** @type {import('jest').Config} */
module.exports = {
  clearMocks: true,
  preset: 'ts-jest',
  roots: ['<rootDir>/tests'],
  testEnvironment: 'node',
  testTimeout: 60000,
};
