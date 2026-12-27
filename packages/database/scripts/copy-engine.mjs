// Copies the Prisma query engine next to the web app, so Vercel's function bundle contains it
// at /var/task/apps/web/src/generated/client (one of the places Prisma searches).
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";

const from = new URL("../src/generated/client/", import.meta.url);
const to = new URL("../../../apps/web/src/generated/client/", import.meta.url);

if (!existsSync(from)) {
  console.error("copy-engine: Prisma client not generated yet (run db:generate first)");
  process.exit(1);
}
mkdirSync(to, { recursive: true });
for (const file of readdirSync(from)) {
  if (file.endsWith(".node") || file === "schema.prisma") {
    cpSync(new URL(file, from), new URL(file, to));
    console.log("copy-engine: copied", file);
  }
}