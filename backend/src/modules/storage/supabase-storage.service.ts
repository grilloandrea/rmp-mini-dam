import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { StorageService } from './storage.service.js';

/**
 * Driver di produzione. Il bucket deve essere privato: le immagini vengono
 * lette dal backend, che applica il guard JWT prima di restituirle.
 */
export class SupabaseStorageService extends StorageService {
  private readonly client: SupabaseClient;

  constructor(
    supabaseUrl: string,
    serviceRoleKey: string,
    private readonly bucket: string,
  ) {
    super();
    this.client = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async put(key: string, data: Buffer, contentType: string): Promise<void> {
    const { error } = await this.client.storage
      .from(this.bucket)
      .upload(key, data, { contentType, upsert: false });

    if (error) {
      throw new Error(`Upload Supabase fallito: ${error.message}`);
    }
  }

  async get(key: string): Promise<Buffer> {
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .download(key);

    if (error || !data) {
      throw new Error(
        `Download Supabase fallito: ${error?.message ?? 'file non trovato'}`,
      );
    }

    return Buffer.from(await data.arrayBuffer());
  }

  async delete(key: string): Promise<void> {
    const { error } = await this.client.storage.from(this.bucket).remove([key]);

    if (error) {
      throw new Error(`Eliminazione Supabase fallita: ${error.message}`);
    }
  }
}
