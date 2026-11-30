export type PhotoUploadErrorCode =
  | 'EMPTY_FILE'
  | 'FILE_TOO_LARGE'
  | 'BATCH_TOO_LARGE'
  | 'RAW_NOT_SUPPORTED'
  | 'UNSUPPORTED_FORMAT'
  | 'INVALID_IMAGE'
  | 'STORAGE_ERROR'
  | 'DATABASE_ERROR';

/** Errore "atteso" di un singolo file: viene restituito senza bloccare il batch. */
export class PhotoUploadError extends Error {
  constructor(
    readonly code: PhotoUploadErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'PhotoUploadError';
  }
}
