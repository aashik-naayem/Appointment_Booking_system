import { existsSync } from "node:fs";
import { PrismaClient } from "./generated/client";

// On Vercel the bundler does not leave the Prisma query engine where Prisma looks for it.
// next.config.ts ships the engine file with every function, so if it exists at this path
// we point Prisma at it. This is done in code instead of a Vercel environment variable,
// because env vars also apply to the build and would break `prisma generate`.
const VERCEL_ENGINE_PATH =
  "/var/task/packages/database/src/generated/client/libquery_engine-rhel-openssl-3.0.x.so.node";

if (!process.env["PRISMA_QUERY_ENGINE_LIBRARY"] && existsSync(VERCEL_ENGINE_PATH)) {
  process.env["PRISMA_QUERY_ENGINE_LIBRARY"] = VERCEL_ENGINE_PATH;
}

// Prevent multiple instances in development (Next.js hot reload)
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env["NODE_ENV"] === "development" ? ["query", "error", "warn"] : ["error"],
  });

if (process.env["NODE_ENV"] !== "production") {
  globalForPrisma.prisma = prisma;
}

// Re-export all types from generated client
export * from "./generated/client";
export type { PrismaClient } from "./generated/client";