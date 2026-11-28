import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import Busboy from 'busboy';
import { Request } from 'express';
import { basename } from 'node:path';

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const MAX_FILES_PER_REQUEST = 20;

export interface IncomingFile {
  originalFilename: string;
  mimeType: string;
  buffer: Buffer;
  sizeBytes: number;
  truncated: boolean;
}

export interface MultipartIssue {
  filename: string;
  code: string;
  message: string;
}

export interface ParsedMultipart {
  files: IncomingFile[];
  issues: MultipartIssue[];
}

/**
 * Parser multipart dedicato agli upload di immagini.
 *
 * A differenza di un normale FilesInterceptor, un file oltre il limite viene
 * marcato come troncato e scartato, ma la lettura del batch continua: gli altri
 * file validi arrivano comunque al service e possono essere importati.
 */
@Injectable()
export class MultipartParserService {
  private readonly logger = new Logger(MultipartParserService.name);

  async parseFiles(request: Request): Promise<ParsedMultipart> {
    const contentType = request.headers['content-type'] ?? '';

    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      throw new BadRequestException(
        'Richiesta non valida: usare multipart/form-data',
      );
    }

    return new Promise<ParsedMultipart>((resolve, reject) => {
      const files: IncomingFile[] = [];
      const issues: MultipartIssue[] = [];
      let parser: ReturnType<typeof Busboy>;

      try {
        parser = Busboy({
          headers: request.headers,
          limits: {
            // Il limite applicativo è 25 MiB. Busboy riceve un byte in più per
            // distinguere un file esattamente da 25 MiB da uno oltre soglia.
            fileSize: MAX_UPLOAD_BYTES + 1,
            files: MAX_FILES_PER_REQUEST,
            fields: 10,
            parts: MAX_FILES_PER_REQUEST + 10,
          },
        });
      } catch {
        reject(new BadRequestException('Headers multipart non validi'));
        return;
      }

      parser.on('file', (_fieldName, stream, info) => {
        const chunks: Buffer[] = [];
        let sizeBytes = 0;
        let truncated = false;
        const originalFilename =
          this.safeFilename(info.filename) || 'file-senza-nome';

        stream.on('limit', () => {
          truncated = true;
        });

        stream.on('data', (chunk: Buffer) => {
          if (!truncated) {
            chunks.push(chunk);
            sizeBytes += chunk.length;
          }
        });

        stream.on('error', (error) => {
          this.logger.warn(
            `Errore nella lettura di ${originalFilename}: ${error.message}`,
          );
          issues.push({
            filename: originalFilename,
            code: 'UPLOAD_STREAM_ERROR',
            message: 'Errore durante la ricezione del file',
          });
        });

        stream.on('end', () => {
          files.push({
            originalFilename,
            mimeType: info.mimeType || 'application/octet-stream',
            buffer: Buffer.concat(chunks),
            sizeBytes,
            truncated,
          });
        });
      });

      parser.on('filesLimit', () => {
        issues.push({
          filename: '-',
          code: 'TOO_MANY_FILES',
          message: `Massimo ${MAX_FILES_PER_REQUEST} file per caricamento`,
        });
      });

      parser.on('partsLimit', () => {
        issues.push({
          filename: '-',
          code: 'TOO_MANY_PARTS',
          message: 'Numero di parti multipart oltre il limite consentito',
        });
      });

      parser.on('error', (error: Error) => {
        this.logger.warn(`Multipart non valido: ${error.message}`);
        reject(new BadRequestException('Richiesta multipart non valida'));
      });

      request.on('aborted', () => {
        reject(new BadRequestException('Upload interrotto dal client'));
      });

      // `close` scatta dopo la fine di tutti gli stream dei file.
      parser.on('close', () => {
        resolve({ files, issues });
      });

      request.pipe(parser);
    });
  }

  private safeFilename(filename: string | undefined): string {
    if (!filename) {
      return '';
    }

    return basename(filename.replaceAll('\\', '/'))
      .replaceAll('\u0000', '')
      .trim();
  }
}
