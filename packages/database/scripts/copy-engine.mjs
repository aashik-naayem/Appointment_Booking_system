import { cpSync, existsSync, mkdirSync } from "node:fs";

const from = new URL("../../../node_modules/.prisma/client/", import.meta.url);
const to = new URL("../../../apps/web/src/generated/client/", import.meta.url);
const engine = "libquery_engine-rhel-openssl-3.0.x.so.node";
const schema = "schema.prisma";

if (!existsSync(new URL(engine, from)) || !existsSync(new URL(schema, from))) {
  console.error("copy-engine: Prisma client not generated with the RHEL query engine");
  process.exit(1);
}

mkdirSync(to, { recursive: true });
cpSync(new URL(engine, from), new URL(engine, to));
cpSync(new URL(schema, from), new URL(schema, to));
