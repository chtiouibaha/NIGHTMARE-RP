import type { TestProject } from "vitest/node";
import { MongoMemoryReplSet } from "mongodb-memory-server";

import { assertLocalMongoUri } from "./local-only.js";

declare module "vitest" {
  export interface ProvidedContext {
    mongoUri: string;
  }
}

// Starts one MongoDB in memory for the whole test run, as a one-member replica set:
// mongoose.connection.transaction (used by bans, reviews, role changes) needs a replica set.
// The first run downloads the MongoDB binary once into backend/node_modules/.cache/mongodb-memory-server
// (package.json "config"), which git ignores with node_modules/.
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger", ip: "127.0.0.1" }
  });
  const uri = replSet.getUri();

  assertLocalMongoUri(uri);
  project.provide("mongoUri", uri);

  return async () => {
    await replSet.stop();
  };
}
