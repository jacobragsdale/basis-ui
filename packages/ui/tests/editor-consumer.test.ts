/* A plain Vite app with an installed editor. Linking the workspace package skips dependency optimization. */
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import tailwind from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import { build, createServer, preview } from "vite-plus";
import { expect, test } from "vite-plus/test";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const main = `
import { createRoot } from "react-dom/client";
const { CodeEditor, DiffEditor } = await import("@basis/ui/editor");
createRoot(document.getElementById("root")).render(<>
  <CodeEditor language="json" value='{"bad":}' height={250} />
  <DiffEditor original="before" modified="after" height={250} />
</>);
`;

/** Install below the package so the consumer can resolve its peers from the same node_modules. */
function install(root: string): void {
  const ui = path.join(root, "node_modules/@basis/ui");
  mkdirSync(ui, { recursive: true });
  copyFileSync(path.join(packageRoot, "package.json"), path.join(ui, "package.json"));
  cpSync(path.join(packageRoot, "dist"), path.join(ui, "dist"), { recursive: true });
  writeFileSync(path.join(root, "package.json"), '{"type":"module"}');
  writeFileSync(
    path.join(root, "index.html"),
    '<div id="root"></div><script type="module" src="/main.tsx"></script>',
  );
  writeFileSync(path.join(root, "main.tsx"), main);
}

/** Monaco can mount both editors even when worker loading fails and it falls back to the main thread. */
async function checkEditors(browser: Browser, url: string): Promise<void> {
  const page = await browser.newPage();
  try {
    await page.addInitScript(() => {
      window.Worker = class extends Worker {
        constructor(script: string | URL, options?: WorkerOptions) {
          super(script, options);
          const name = String(script).includes("json.worker") ? "json" : "editor";
          this.addEventListener(
            "message",
            () => {
              document.documentElement.dataset[name] = "ready";
            },
            { once: true },
          );
        }
      };
    });
    await page.goto(url);
    await page.waitForSelector('[data-slot="code-editor"][data-ready="true"] .monaco-editor');
    await page.waitForSelector('[data-slot="diff-editor"][data-ready="true"] .monaco-diff-editor');
    await page.waitForSelector('html[data-json="ready"][data-editor="ready"]');
  } finally {
    await page.close();
  }
}

test("plain Vite runs both Monaco workers from optimized dependencies and production assets", async () => {
  const root = mkdtempSync(path.join(packageRoot, ".editor-consumer-"));
  const browser = await chromium.launch();
  try {
    install(root);
    const config = { root, configFile: false, logLevel: "error" } as const;
    const dev = await createServer({ ...config, plugins: [react(), tailwind()] });
    try {
      await dev.listen();
      await checkEditors(browser, String(dev.resolvedUrls?.local[0]));
      expect(readFileSync(path.join(dev.config.cacheDir, "deps/_metadata.json"), "utf8")).toContain(
        '"@basis/ui/editor"',
      );
    } finally {
      await dev.close();
    }
    await build({ ...config, plugins: [react(), tailwind()] });
    const prod = await preview(config);
    try {
      await checkEditors(browser, String(prod.resolvedUrls?.local[0]));
    } finally {
      await prod.close();
    }
  } finally {
    await browser.close();
    rmSync(root, { force: true, recursive: true });
  }
}, 90_000);
