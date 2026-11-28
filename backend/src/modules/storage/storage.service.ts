/**
 * Contratto minimo dello storage media.
 * Le chiavi sono generate dal backend e non derivano mai direttamente dal
 * filename caricato dall'utente.
 */
export abstract class StorageService {
  abstract put(key: string, data: Buffer, contentType: string): Promise<void>;

  abstract get(key: string): Promise<Buffer>;

  abstract delete(key: string): Promise<void>;
}
