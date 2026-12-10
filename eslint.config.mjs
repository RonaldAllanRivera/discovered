import { builtinModules } from "node:module";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// src/core/ is shared by the page, the CLI and the tests, so it stays plain TypeScript:
// no React, Next.js, Node or browser APIs, and no imports from the layers built on top of it.
// tests/unit/architecture.test.ts checks these rules fire.
const CORE_MESSAGE =
  "src/core/ is shared by the page and the CLI, so it stays plain TypeScript. Do this in src/components, src/lib or src/cli instead.";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/core/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        paths: builtinModules.map((name) => ({ name, message: CORE_MESSAGE })),
        patterns: [
          { regex: "^node:", message: CORE_MESSAGE },
          { regex: "^(react|react-dom|next)(/.*)?$", message: CORE_MESSAGE },
          { regex: "^(@/|(\\.\\./)+)(app|cli|components|lib)(/.*)?$", message: CORE_MESSAGE },
        ],
      }],
      "no-restricted-globals": ["error",
        ...["window", "document", "localStorage", "sessionStorage", "navigator", "process", "Buffer"]
          .map((name) => ({ name, message: CORE_MESSAGE })),
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
