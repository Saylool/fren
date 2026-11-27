// Copies the Anchor build output from ../program into src/idl/.
// Usage: npm run sync-idl   (run after `anchor build` in ../program)
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const programTarget = resolve(here, "../../program/target");
const outDir = resolve(here, "../src/idl");
mkdirSync(outDir, { recursive: true });

const idl = resolve(programTarget, "idl/fren.json");
if (!existsSync(idl)) {
  console.error(`IDL not found at ${idl}. Run \`anchor build\` in program/ first.`);
  process.exit(1);
}
copyFileSync(idl, resolve(outDir, "fren.json"));
console.log("copied", idl, "→ src/idl/fren.json");

const types = resolve(programTarget, "types/fren.ts");
if (existsSync(types)) {
  copyFileSync(types, resolve(outDir, "fren-types.ts"));
  console.log("copied", types, "→ src/idl/fren-types.ts");
}
