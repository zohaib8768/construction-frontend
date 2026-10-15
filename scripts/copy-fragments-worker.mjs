import { createRequire } from "node:module";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const require = createRequire(import.meta.url);
const worker = require.resolve("@thatopen/fragments/worker");
const packageJson = JSON.parse(readFileSync(resolve(dirname(worker), "../../package.json"), "utf8"));
if (packageJson.version !== "3.4.8") throw new Error("Fragments worker must match pinned version 3.4.8");
const directory = resolve("public/vendor/fragments");
mkdirSync(directory, { recursive: true });
copyFileSync(worker, resolve(directory, "worker-3.4.8.mjs"));
const licenses = [
  ["three", "LICENSE"], ["earcut", "LICENSE"], ["flatbuffers", "LICENSE"],
  ["lru-cache", "LICENSE"], ["pako", "LICENSE"], ["xxhash-wasm", "LICENSE.md"],
];
writeFileSync(resolve(directory, "THIRD_PARTY_NOTICES.txt"), licenses.map(([name, file]) => `${name}\n\n${readFileSync(resolve("node_modules", name, file), "utf8")}\n`).join("\n"));
