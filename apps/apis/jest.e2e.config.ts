import type { Config } from "jest";

const config: Config = {
  rootDir: ".",
  testEnvironment: "node",
  moduleFileExtensions: ["ts", "js", "json"],
  transform: {
    "^.+\\.ts$": ["ts-jest", { tsconfig: "tsconfig.json" }],
  },
  setupFiles: ["<rootDir>/test/setup-e2e-env.ts"],
  testRegex: ".*\\.e2e-spec\\.ts$",
  testPathIgnorePatterns: ["/node_modules/"],
  watchman: false,
  testTimeout: 30_000,
};

export default config;
