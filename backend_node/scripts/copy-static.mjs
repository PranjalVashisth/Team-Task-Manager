import { existsSync } from "node:fs";
import { cpSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const backendDist = path.resolve(__dirname, "..", "dist");
const frontendDist = path.resolve(__dirname, "..", "..", "frontend", "dist");
const target = path.join(backendDist, "public");

if (!existsSync(frontendDist)) {
  process.exit(0);
}

mkdirSync(target, { recursive: true });
cpSync(frontendDist, target, { recursive: true });

