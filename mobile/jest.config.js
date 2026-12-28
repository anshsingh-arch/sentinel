/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  testMatch: ["<rootDir>/__tests__/**/*.test.ts"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
    "^react-native$": "<rootDir>/__mocks__/react-native.ts",
    "^expo-constants$": "<rootDir>/__mocks__/expo-constants.ts",
    "^expo-print$": "<rootDir>/__mocks__/expo-print.ts",
    "^expo-sharing$": "<rootDir>/__mocks__/expo-sharing.ts",
  },
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          strict: true,
          module: "commonjs",
          esModuleInterop: true,
          jsx: "react-jsx",
          skipLibCheck: true,
          types: ["jest"],
          paths: {
            "@/*": ["./src/*"],
          },
        },
      },
    ],
  },
  clearMocks: true,
};
