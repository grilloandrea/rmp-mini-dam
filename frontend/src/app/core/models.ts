/**
 * Modelli condivisi con l'API NestJS.
 * I nomi rispecchiano il contratto pubblico in `backend/src/modules/photos`.
 */
export type PhotoStatus = 'TO_REVIEW' | 'APPROVED' | 'REJECTED';
export type AiStatus = 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';
export type StatusFilter = PhotoStatus | 'ALL';

export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthResponse {
  accessToken: string;
  user: AuthUser;
}

export interface DemoCredentials {
  email: string;
  password: string;
}

export interface AuthConfig {
  demoEnabled: boolean;
}

export interface LineListItem {
  id: string;
  season: string | null;
  divisionDescription: string | null;
  styleCode: string;
  colorCode: string;
  gender: string | null;
  emea: string | null;
  styleName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Photo {
  id: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  takenAt: string | null;
  cameraModel: string | null;
  status: PhotoStatus;
  statusLabel: string;
  tags: {
    color: string | null;
    garment: string | null;
    background: string | null;
  };
  description: string | null;
  aiStatus: AiStatus;
  aiError: string | null;
  styleCode: string | null;
  colorCode: string | null;
  lineListItem: LineListItem | null;
  thumbnailUrl: string;
  originalUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface PhotoListResponse {
  items: Photo[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface TagsResponse {
  colors: string[];
  garments: string[];
  backgrounds: string[];
}

export interface PhotoQuery {
  status?: PhotoStatus;
  tag?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface UploadIssue {
  filename: string;
  code: string;
  message: string;
}

export interface UploadBatchResult {
  uploaded: Photo[];
  errors: UploadIssue[];
  total: number;
  successCount: number;
  errorCount: number;
}

export interface LineListRowError {
  rowNumber: number;
  message: string;
}

export interface LineListImportResult {
  fileName: string;
  totalRows: number;
  imported: number;
  created: number;
  updated: number;
  skipped: number;
  photosLinked: number;
  errors: LineListRowError[];
}

export const STATUS_LABELS: Record<PhotoStatus, string> = {
  TO_REVIEW: 'Da rivedere',
  APPROVED: 'Approvata',
  REJECTED: 'Scartata',
};

export const STATUS_FILTERS: ReadonlyArray<{
  value: StatusFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'Tutti' },
  { value: 'TO_REVIEW', label: 'Da rivedere' },
  { value: 'APPROVED', label: 'Approvata' },
  { value: 'REJECTED', label: 'Scartata' },
];

export const AI_STATUS_LABELS: Record<AiStatus, string> = {
  PENDING: 'AI in coda',
  PROCESSING: 'AI in corso',
  READY: 'AI pronta',
  FAILED: 'AI da rigenerare',
};
