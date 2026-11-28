import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { StorageService } from './storage.service.js';

/**
 * Driver di sviluppo: salva i file sotto la directory configurata.
 * Il path finale viene verificato per impedire directory traversal.
 */
export class LocalStorageService extends StorageService {
  private readonly rootPath: string;

  constructor(rootPath: string) {
    super();
    this.rootPath = resolve(rootPath);
  }

  private resolveKey(key: string): string {
    const target = resolve(this.rootPath, key);

    if (
      target !== this.rootPath &&
      !target.startsWith(`${this.rootPath}${sep}`)
    ) {
      throw new Error('Chiave storage non valida');
    }

    return target;
  }

  async put(key: string, data: Buffer): Promise<void> {
    const target = this.resolveKey(key);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data, { flag: 'wx' });
  }

  async get(key: string): Promise<Buffer> {
    return readFile(this.resolveKey(key));
  }

  async delete(key: string): Promise<void> {
    await rm(this.resolveKey(key), { force: true });
  }
}
