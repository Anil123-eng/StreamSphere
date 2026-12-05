import { promises as fs } from 'fs';
import path from 'path';
import { config } from '../config';

// Storage abstraction. `local` driver writes to disk (sandbox). A production S3
// driver would implement the same interface. All keys are opaque strings.
export interface StorageDriver {
  put(key: string, body: Buffer, contentType: string): Promise<string>;
  get(key: string): Promise<Buffer>;
  url(key: string): string;
}

class LocalStorage implements StorageDriver {
  constructor(private root: string) {}
  private full(key: string) {
    return path.join(this.root, key);
  }
  async put(key: string, body: Buffer): Promise<string> {
    const dest = this.full(key);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, body);
    return key;
  }
  async get(key: string): Promise<Buffer> {
    return fs.readFile(this.full(key));
  }
  url(key: string): string {
    return `${config.integrations.cdnBaseUrl}/${key}`;
  }
}

export function createStorage(): StorageDriver {
  if (config.integrations.storageDriver === 'local') {
    return new LocalStorage(config.integrations.storageLocalDir);
  }
  // Fallback to local for the sandbox build; document S3 swap in README.
  return new LocalStorage(config.integrations.storageLocalDir);
}

export const storage = createStorage();