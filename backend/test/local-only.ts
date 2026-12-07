// Hard stop: the tests may only use a MongoDB on this machine (127.0.0.1) without credentials.
// An Atlas address (mongodb+srv://...), any other host or a user:password@ throws before anything connects.
export const assertLocalMongoUri = (uri: string): void => {
  if (!uri.startsWith("mongodb://")) {
    throw new Error("Tests refuse to connect: only a local mongodb:// address is allowed.");
  }

  const authority = uri.slice("mongodb://".length).split(/[/?]/)[0];

  if (authority.includes("@")) {
    throw new Error("Tests refuse to connect: the test database address must not contain credentials.");
  }

  const hosts = authority.split(",").map(host => host.replace(/:\d+$/, ""));

  if (hosts.length === 0 || hosts.some(host => host !== "127.0.0.1")) {
    throw new Error("Tests refuse to connect: the test database must be on 127.0.0.1.");
  }
};
