/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { createReadStream, copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

const here = (path: string) => new URL(path, import.meta.url);

// The service worker keeps a copy of the built files, so it needs their names. The large engines are kept the
// first time they are used instead.
const offline: Plugin = {
  name: "service-worker",
  apply: "build",
  generateBundle(_options, bundle) {
    const fixed = ["/", "/theme.js", "/favicon.svg", "/icon-192.png", "/manifest.json"];
    const built = Object.keys(bundle).filter((name) => /^assets\/.*\.(js|css)$/.test(name) && !/^assets\/pdf[.-]/.test(name));
    const files = JSON.stringify([...fixed, ...built.map((name) => `/${name}`)]);
    const source = readFileSync(here("src/sw.js"), "utf8").replace("__FILES__", files);
    this.emitFile({ type: "asset", fileName: "sw.js", source });
  },
};

// The same headers the server sends, so that several threads work in development too.
const isolated = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };

const OCR_LANGUAGES = ["eng", "ara", "chi_sim", "deu", "fra", "hin", "ita", "por", "rus", "spa"];

// What the app downloads when it needs it: the trained model, and the reader for photos and scans.
const FILES: Record<string, URL> = Object.fromEntries([
  ...["meta.json", "vocab.json", "model.onnx"].map((name) => [`model/${name}`, here(`../artifacts/deid/${name}`)]),
  ["ocr/worker.min.js", here("node_modules/tesseract.js/dist/worker.min.js")],
  ...["", "simd-", "relaxedsimd-"].map((kind) => {
    const name = `tesseract-core-${kind}lstm.wasm.js`;
    return [`ocr/${name}`, here(`node_modules/tesseract.js-core/${name}`)];
  }),
  ...OCR_LANGUAGES.map((code) => [`ocr/${code}.traineddata.gz`, here(`node_modules/@tesseract.js-data/${code}/4.0.0_best_int/${code}.traineddata.gz`)]),
]);
const TYPES: Record<string, string> = { json: "application/json", js: "text/javascript" };

/** Serve those files in development, and put them beside the built app. */
function downloads(): Plugin {
  return {
    name: "downloads",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const name = request.url?.split("?")[0]!.slice(1) ?? "";
        if (!Object.hasOwn(FILES, name)) return next();
        response.setHeader("Content-Type", TYPES[name.split(".").pop()!] ?? "application/octet-stream");
        for (const [header, value] of Object.entries(isolated)) response.setHeader(header, value); // a worker needs them itself
        createReadStream(FILES[name]!).on("error", next).pipe(response);
      });
    },
    writeBundle(options) {
      for (const [name, from] of Object.entries(FILES)) {
        mkdirSync(`${options.dir}/${name.split("/")[0]}`, { recursive: true });
        copyFileSync(from, `${options.dir}/${name}`);
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), downloads(), offline],
  worker: { format: "es" },
  optimizeDeps: { include: ["pdfjs-dist", "tesseract.js"] }, // loaded late: found then, the page would reload
  preview: { headers: isolated },
  server: {
    headers: isolated,
    fs: { allow: [".."] }, // the rules are shared with the server
    // Same origin in development too, so the refresh cookie works as in production.
    proxy: { "/api": process.env.API_URL ?? "http://127.0.0.1:8000" },
  },
  test: {
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
  },
});
