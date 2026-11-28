import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import {
  LineListExcelParser,
  LineListRowError,
} from './line-list-excel.parser.js';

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

@Injectable()
export class LineListService {
  private readonly logger = new Logger(LineListService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly parser: LineListExcelParser,
  ) {}

  async importFromExcel(
    buffer: Buffer,
    fileName: string,
  ): Promise<LineListImportResult> {
    const parsed = await this.parser.parse(buffer);
    const errors: LineListRowError[] = [...parsed.errors];
    let created = 0;
    let updated = 0;
    let photosLinked = 0;

    for (const row of parsed.rows) {
      try {
        const existing = await this.prisma.lineListItem.findUnique({
          where: {
            styleCode_colorCode: {
              styleCode: row.styleCode,
              colorCode: row.colorCode,
            },
          },
        });

        const item = existing
          ? await this.prisma.lineListItem.update({
              where: { id: existing.id },
              data: {
                season: row.season,
                divisionDescription: row.divisionDescription,
                gender: row.gender,
                emea: row.emea,
                styleName: row.styleName,
              },
            })
          : await this.prisma.lineListItem.create({
              data: {
                season: row.season,
                divisionDescription: row.divisionDescription,
                styleCode: row.styleCode,
                colorCode: row.colorCode,
                gender: row.gender,
                emea: row.emea,
                styleName: row.styleName,
              },
            });

        // Collega anche le foto caricate prima dell'Excel. L'OR esplicito
        // include le righe con FK NULL, che `not` da solo escluderebbe in SQL.
        const linked = await this.prisma.photo.updateMany({
          where: {
            styleCode: row.styleCode,
            colorCode: row.colorCode,
            OR: [
              { lineListItemId: null },
              { lineListItemId: { not: item.id } },
            ],
          },
          data: { lineListItemId: item.id },
        });

        photosLinked += linked.count;

        if (existing) {
          updated++;
        } else {
          created++;
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'errore sconosciuto';
        this.logger.error(
          `Import Line List fallito alla riga ${row.rowNumber}: ${message}`,
        );
        errors.push({
          rowNumber: row.rowNumber,
          message: 'Impossibile importare questa riga',
        });
      }
    }

    const imported = created + updated;

    return {
      fileName,
      totalRows: parsed.totalRows,
      imported,
      created,
      updated,
      skipped: parsed.totalRows - imported,
      photosLinked,
      errors,
    };
  }
}
