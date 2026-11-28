import type {
  LineListItem,
  Photo,
  PhotoStatus,
} from '../../generated/prisma/client.js';

export type PhotoWithLineListItem = Photo & {
  lineListItem: LineListItem | null;
};

export const PHOTO_STATUS_LABELS: Record<PhotoStatus, string> = {
  TO_REVIEW: 'Da rivedere',
  APPROVED: 'Approvata',
  REJECTED: 'Scartata',
};

export interface PhotoResponse {
  id: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  takenAt: Date | null;
  cameraModel: string | null;
  status: PhotoStatus;
  statusLabel: string;
  tags: {
    color: string | null;
    garment: string | null;
    background: string | null;
  };
  description: string | null;
  aiStatus: Photo['aiStatus'];
  aiError: string | null;
  styleCode: string | null;
  colorCode: string | null;
  lineListItem: LineListItem | null;
  thumbnailUrl: string;
  originalUrl: string;
  createdAt: Date;
  updatedAt: Date;
}

/** Espone solo i campi utili al client, mai le chiavi interne dello storage. */
export function toPhotoResponse(photo: PhotoWithLineListItem): PhotoResponse {
  return {
    id: photo.id,
    originalFilename: photo.originalFilename,
    mimeType: photo.mimeType,
    sizeBytes: photo.sizeBytes,
    width: photo.width,
    height: photo.height,
    takenAt: photo.takenAt,
    cameraModel: photo.cameraModel,
    status: photo.status,
    statusLabel: PHOTO_STATUS_LABELS[photo.status],
    tags: {
      color: photo.colorTag,
      garment: photo.garmentTag,
      background: photo.backgroundTag,
    },
    description: photo.description,
    aiStatus: photo.aiStatus,
    aiError: photo.aiError,
    styleCode: photo.styleCode,
    colorCode: photo.colorCode,
    lineListItem: photo.lineListItem,
    thumbnailUrl: `/api/photos/${photo.id}/file/thumbnail`,
    originalUrl: `/api/photos/${photo.id}/file/original`,
    createdAt: photo.createdAt,
    updatedAt: photo.updatedAt,
  };
}
