import babelParser from "@babel/eslint-parser";
import { config } from "@repo/eslint-config/base";

export default [
  ...config,
  {
    files: ["src/**/*.ts"],
    languageOptions: {
      globals: {
        console: "readonly",
        ReadableStream: "readonly",
        ReadableStreamDefaultController: "readonly",
        Response: "readonly",
        TextEncoder: "readonly",
        Bun: "readonly",
      },
      parser: babelParser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          presets: ["@babel/preset-typescript"],
        },
      },
    },
    rules: {
      "no-undef": "off",
      "no-unused-vars": "off",
    },
  },
];
