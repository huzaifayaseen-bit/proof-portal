import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { key, type Location, type StorageAdapter } from "./index";
export function localStorage(root = ".data/storage"): StorageAdapter {
  const path = (l: Location) => join(root, key(l));
  return {
    async put(l, data) {
      const file = path(l);
      await mkdir(dirname(file), { recursive: true, mode: 0o700 });
      await writeFile(file, data, { mode: 0o600, flag: "wx" });
    },
    read: (l) => readFile(path(l)),
    delete: (l) => rm(path(l), { force: true }),
  };
}
