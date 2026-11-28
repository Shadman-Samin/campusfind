import type { Client, Transaction } from "@libsql/client";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type * as schema from "../db/schema";

export type AppDb = LibSQLDatabase<typeof schema>;
export type AppClient = Client;
export type AppTransaction = Transaction;

export type SchemaVersion = {
  version: number;
  appliedAt: number;
};
