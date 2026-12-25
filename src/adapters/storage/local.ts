import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { ExistingObject, objectPath, MissingObject, type Location, type StorageAdapter } from "./index";
export function localStorage(root = ".data/storage"): StorageAdapter {
  const path = (l: Location) => join(root, objectPath(l));
  return {
    async put(l, data) {
      const file = path(l);
      await mkdir(dirname(file), { recursive: true, mode: 0o700 });
      await writeFile(file, data, { mode: 0o600, flag: "wx" }).catch((error: unknown) => {
        if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new ExistingObject();
        throw error;
      });
    },
    read(l) {
      return readFile(path(l)).catch((err: unknown) => {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") throw new MissingObject();
        throw err;
      });
    },
    delete: (l) => rm(path(l), { force: true }),
  };
}
