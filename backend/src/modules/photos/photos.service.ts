import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../database/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import {
  PhotoFilterQuery,
  PhotoListQuery,
  updatePhotoStatusSchema,
} from './dto/photo-query.dto.js';
import { PhotoResponse, toPhotoResponse } from './photo-response.js';

export interface PhotoListResult {
  items: PhotoResponse[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class PhotosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async list(query: PhotoListQuery): Promise<PhotoListResult> {
    const where = this.buildWhere(query);
    const skip = (query.page - 1) * query.limit;

    const [photos, total] = await this.prisma.$transaction([
      this.prisma.photo.findMany({
        where,
        include: { lineListItem: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.photo.count({ where }),
    ]);

    return {
      items: photos.map(toPhotoResponse),
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(total / query.limit),
    };
  }

  async findForExport(query: PhotoFilterQuery) {
    return this.prisma.photo.findMany({
      where: this.buildWhere(query),
      include: { lineListItem: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string): Promise<PhotoResponse> {
    const photo = await this.prisma.photo.findUnique({
      where: { id },
      include: { lineListItem: true },
    });

    if (!photo) {
      throw new NotFoundException('Foto non trovata');
    }

    return toPhotoResponse(photo);
  }

  async updateStatus(id: string, body: unknown): Promise<PhotoResponse> {
    const parsed = updatePhotoStatusSchema.safeParse(body);

    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Stato non valido',
      );
    }

    const existing = await this.prisma.photo.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Foto non trovata');
    }

    const photo = await this.prisma.photo.update({
      where: { id },
      data: { status: parsed.data.status },
      include: { lineListItem: true },
    });

    return toPhotoResponse(photo);
  }

  async getFile(
    id: string,
    variant: string,
  ): Promise<{
    buffer: Buffer;
    contentType: string;
    filename: string;
  }> {
    if (variant !== 'thumbnail' && variant !== 'original') {
      throw new BadRequestException(
        'Variante non valida: usare thumbnail oppure original',
      );
    }

    const photo = await this.prisma.photo.findUnique({ where: { id } });

    if (!photo) {
      throw new NotFoundException('Foto non trovata');
    }

    const isThumbnail = variant === 'thumbnail';
    const key = isThumbnail ? photo.thumbnailKey : photo.storageKey;

    let buffer: Buffer;
    try {
      buffer = await this.storage.get(key);
    } catch {
      throw new NotFoundException('File immagine non disponibile');
    }

    return {
      buffer,
      contentType: isThumbnail ? 'image/webp' : photo.mimeType,
      filename: isThumbnail
        ? `thumb-${photo.originalFilename.replace(/\.[^.]+$/, '')}.webp`
        : photo.originalFilename,
    };
  }

  async getAvailableTags() {
    const [colors, garments, backgrounds] = await Promise.all([
      this.tagsForColumn('colorTag'),
      this.tagsForColumn('garmentTag'),
      this.tagsForColumn('backgroundTag'),
    ]);

    return { colors, garments, backgrounds };
  }

  private async tagsForColumn(
    column: 'colorTag' | 'garmentTag' | 'backgroundTag',
  ): Promise<string[]> {
    const rows = await this.prisma.photo.findMany({
      where: { [column]: { not: null } },
      select: { colorTag: true, garmentTag: true, backgroundTag: true },
      distinct: [column],
      orderBy: { [column]: 'asc' },
    });

    return rows
      .map((row) => row[column] as string | null)
      .filter(
        (value): value is string =>
          typeof value === 'string' && value.trim().length > 0,
      );
  }

  private buildWhere(
    query: PhotoFilterQuery | PhotoListQuery,
  ): Prisma.PhotoWhereInput {
    const and: Prisma.PhotoWhereInput[] = [];

    if (query.status) {
      and.push({ status: query.status });
    }

    if (query.tag) {
      and.push({
        OR: [
          { colorTag: { equals: query.tag, mode: 'insensitive' } },
          { garmentTag: { equals: query.tag, mode: 'insensitive' } },
          { backgroundTag: { equals: query.tag, mode: 'insensitive' } },
        ],
      });
    }

    if (query.search) {
      and.push({
        OR: [
          {
            originalFilename: {
              contains: query.search,
              mode: 'insensitive',
            },
          },
          { description: { contains: query.search, mode: 'insensitive' } },
          { colorTag: { contains: query.search, mode: 'insensitive' } },
          { garmentTag: { contains: query.search, mode: 'insensitive' } },
          { backgroundTag: { contains: query.search, mode: 'insensitive' } },
          { styleCode: { contains: query.search, mode: 'insensitive' } },
          { colorCode: { contains: query.search, mode: 'insensitive' } },
          {
            lineListItem: {
              is: {
                OR: [
                  {
                    styleName: {
                      contains: query.search,
                      mode: 'insensitive',
                    },
                  },
                  {
                    season: { contains: query.search, mode: 'insensitive' },
                  },
                ],
              },
            },
          },
        ],
      });
    }

    return and.length > 0 ? { AND: and } : {};
  }
}
