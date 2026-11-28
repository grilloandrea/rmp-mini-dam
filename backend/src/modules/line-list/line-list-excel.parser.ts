import { BadRequestException, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { normalizeSkuCode } from '../../common/sku/sku.utils.js';

const EXPECTED_HEADERS = [
  'season',
  'division description',
  'style code',
  'color code',
  'gender',
  'emea',
  'style name',
] as const;

export interface ParsedLineListItem {
  rowNumber: number;
  season: string | null;
  divisionDescription: string | null;
  styleCode: string;
  colorCode: string;
  gender: string | null;
  emea: string | null;
  styleName: string | null;
}

export interface LineListRowError {
  rowNumber: number;
  message: string;
}

export interface ParsedLineList {
  rows: ParsedLineListItem[];
  errors: LineListRowError[];
  totalRows: number;
}

@Injectable()
export class LineListExcelParser {
  /**
   * Legge esclusivamente il primo foglio e le colonne A-G.
   * Le eventuali colonne successive vengono ignorate per contratto.
   */
  async parse(buffer: Buffer): Promise<ParsedLineList> {
    const workbook = new ExcelJS.Workbook();

    try {
      // I tipi di ExcelJS dichiarano un Buffer incompatibile con @types/node 24;
      // a runtime viene accettato direttamente il Buffer Node.
      await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    } catch {
      throw new BadRequestException('File Excel non valido o corrotto');
    }

    const worksheet = workbook.worksheets[0];

    if (!worksheet) {
      throw new BadRequestException('Il file Excel non contiene alcun foglio');
    }

    const actualHeaders = EXPECTED_HEADERS.map((_, index) =>
      this.cellText(worksheet.getRow(1).getCell(index + 1))
        .toLowerCase()
        .replaceAll(/\s+/g, ' '),
    );

    const invalidHeader = EXPECTED_HEADERS.findIndex(
      (expected, index) => actualHeaders[index] !== expected,
    );

    if (invalidHeader !== -1) {
      throw new BadRequestException(
        `Intestazioni non valide in colonna ${String.fromCharCode(65 + invalidHeader)}: attesa "${EXPECTED_HEADERS[invalidHeader]}", trovata "${actualHeaders[invalidHeader] || '(vuota)'}"`,
      );
    }

    const rows: ParsedLineListItem[] = [];
    const errors: LineListRowError[] = [];
    let totalRows = 0;

    for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
      const row = worksheet.getRow(rowNumber);
      const values = EXPECTED_HEADERS.map((_, index) =>
        this.cellText(row.getCell(index + 1)),
      );

      if (values.every((value) => value.length === 0)) {
        continue;
      }

      totalRows++;
      const styleCode = normalizeSkuCode(values[2] ?? '');
      const colorCode = normalizeSkuCode(values[3] ?? '');

      if (!styleCode || !colorCode) {
        errors.push({
          rowNumber,
          message: 'Le colonne "style code" e "color code" sono obbligatorie',
        });
        continue;
      }

      rows.push({
        rowNumber,
        season: this.optionalText(values[0]),
        divisionDescription: this.optionalText(values[1]),
        styleCode,
        colorCode,
        gender: this.optionalText(values[4]),
        emea: this.optionalText(values[5]),
        styleName: this.optionalText(values[6]),
      });
    }

    return { rows, errors, totalRows };
  }

  private cellText(cell: ExcelJS.Cell): string {
    return cell.text?.trim() ?? '';
  }

  private optionalText(value: string | undefined): string | null {
    const trimmed = value?.trim() ?? '';
    return trimmed.length > 0 ? trimmed : null;
  }
}
