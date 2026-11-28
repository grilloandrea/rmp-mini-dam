import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpRequest, type HttpEvent } from '@angular/common/http';
import type { Observable } from 'rxjs';
import { API_BASE_URL } from './api.config';
import type {
  Photo,
  PhotoListResponse,
  PhotoQuery,
  PhotoStatus,
  TagsResponse,
  UploadBatchResult,
} from './models';

export type ImageVariant = 'thumbnail' | 'original';

@Injectable({ providedIn: 'root' })
export class PhotoService {
  private readonly http = inject(HttpClient);

  list(query: PhotoQuery = {}): Observable<PhotoListResponse> {
    return this.http.get<PhotoListResponse>(`${API_BASE_URL}/photos`, {
      params: this.params(query),
    });
  }

  get(id: string): Observable<Photo> {
    return this.http.get<Photo>(`${API_BASE_URL}/photos/${id}`);
  }

  tags(): Observable<TagsResponse> {
    return this.http.get<TagsResponse>(`${API_BASE_URL}/photos/tags`);
  }

  updateStatus(id: string, status: PhotoStatus): Observable<Photo> {
    return this.http.patch<Photo>(`${API_BASE_URL}/photos/${id}/status`, {
      status,
    });
  }

  analyze(id: string): Observable<Photo> {
    return this.http.post<Photo>(`${API_BASE_URL}/photos/${id}/analyze`, {});
  }

  /**
   * Upload con progress reale: `HttpEventType.UploadProgress` misura i byte
   * inviati, mentre l'elaborazione Sharp/DB avviene dopo il 100%.
   */
  upload(files: File[]): Observable<HttpEvent<UploadBatchResult>> {
    const form = new FormData();

    for (const file of files) {
      form.append('files', file, file.name);
    }

    const request = new HttpRequest('POST', `${API_BASE_URL}/photos/upload`, form, {
      reportProgress: true,
    });

    return this.http.request<UploadBatchResult>(request);
  }

  loadImage(id: string, variant: ImageVariant): Observable<Blob> {
    return this.http.get(`${API_BASE_URL}/photos/${id}/file/${variant}`, { responseType: 'blob' });
  }

  exportCsv(query: Omit<PhotoQuery, 'page' | 'limit'>): Observable<Blob> {
    return this.http.get(`${API_BASE_URL}/photos/export.csv`, {
      params: this.params(query),
      responseType: 'blob',
    });
  }

  private params(query: PhotoQuery): HttpParams {
    let params = new HttpParams();

    if (query.status) {
      params = params.set('status', query.status);
    }

    if (query.tag) {
      params = params.set('tag', query.tag);
    }

    if (query.search) {
      params = params.set('search', query.search);
    }

    if (query.page) {
      params = params.set('page', query.page);
    }

    if (query.limit) {
      params = params.set('limit', query.limit);
    }

    return params;
  }
}
