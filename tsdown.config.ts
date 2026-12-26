import { defineConfig } from "tsdown";

export default defineConfig([
  {
    clean: true,
    copy: [{ from: "src/svelte", to: "dist" }],
    dts: true,
    entry: {
      index: "src/index.ts",
    },
    format: "esm",
    minify: { codegen: true, compress: false, mangle: false },
    outputOptions: { comments: false },
    platform: "neutral",
    target: "es2023",
    treeshake: true,
  },
  {
    banner: {
      js: '"use client";',
    },
    clean: false,
    deps: {
      neverBundle: ["react", "react/jsx-runtime"],
    },
    dts: true,
    entry: {
      react: "src/react.tsx",
    },
    format: "esm",
    minify: { codegen: true, compress: false, mangle: false },
    outputOptions: { comments: false },
    platform: "browser",
    target: "es2023",
    treeshake: true,
  },
  {
    clean: false,
    deps: {
      neverBundle: ["vue"],
    },
    dts: true,
    entry: {
      vue: "src/vue.ts",
    },
    format: "esm",
    minify: { codegen: true, compress: false, mangle: false },
    outputOptions: { comments: false },
    platform: "browser",
    target: "es2023",
    treeshake: true,
  },
  {
    clean: false,
    deps: {
      neverBundle: ["solid-js", "@solidjs/web"],
    },
    dts: true,
    entry: {
      solid: "src/solid.ts",
    },
    format: "esm",
    minify: { codegen: true, compress: false, mangle: false },
    outputOptions: { comments: false },
    platform: "neutral",
    target: "es2023",
    treeshake: true,
  },
]);
