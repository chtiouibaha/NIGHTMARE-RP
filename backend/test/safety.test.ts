import { readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import mongoose from "mongoose";
import { describe, expect, it } from "vitest";

import { assertLocalMongoUri } from "./local-only.js";

// Every file app.ts loads, following relative imports.
const importGraph = (entry: string): Map<string, string> => {
  const files = new Map<string, string>();
  const visit = (file: string): void => {
    if (files.has(file)) return;
    const text = readFileSync(file, "utf8");
    files.set(file, text);
    for (const match of text.matchAll(/(?:import|export)[^'"]*?from\s+["'](\.[^"']+)["']|import\s+["'](\.[^"']+)["']/g)) {
      visit(normalize(join(dirname(file), (match[1] ?? match[2]).replace(/\.js$/, ".ts"))));
    }
  };
  visit(normalize(entry));
  return files;
};

describe("the tests can never reach Atlas or .env", () => {
  it("app.ts loads no dotenv, no server.ts and no database connection code", () => {
    const files = importGraph(join(__dirname, "../src/app.ts"));
    expect(files.size).toBeGreaterThan(40);
    for (const [file, text] of files) {
      expect(text, file).not.toMatch(/dotenv/);
      expect(text, file).not.toMatch(/mongoose\.connect\(/);
      expect(file, file).not.toMatch(/server\.ts$|config[\/]database\.ts$/);
    }
  });

  it("refuses every database address that is not the local test server", () => {
    for (const address of [
      "mongodb+srv://cluster0.example.mongodb.net/nightmare",
      "mongodb://user:password@127.0.0.1:27017",
      "mongodb://10.0.0.5:27017",
      "mongodb://localhost:27017",
      "mongodb://127.0.0.1:27017,db.example.com:27017/?replicaSet=rs"
    ]) expect(() => assertLocalMongoUri(address), address).toThrow(/refuse/);
    expect(() => assertLocalMongoUri("mongodb://127.0.0.1:51234/?replicaSet=testset")).not.toThrow();
  });

  it("is connected to 127.0.0.1, and mongoose.connect refuses an Atlas address before connecting", async () => {
    expect(mongoose.connection.host).toBe("127.0.0.1");
    expect(mongoose.connection.name).toBe("nightmare_rp_test");
    assertLocalMongoUri(process.env.MONGODB_URI ?? "");
    expect(() => mongoose.connect("mongodb+srv://cluster0.example.mongodb.net/nightmare")).toThrow(/refuse/);
  });
});
