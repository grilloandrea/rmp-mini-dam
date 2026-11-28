import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import type { Observable } from 'rxjs';
import { API_BASE_URL } from './api.config';
import type { LineListImportResult } from './models';

@Injectable({ providedIn: 'root' })
export class LineListService {
  private readonly http = inject(HttpClient);

  import(file: File): Observable<LineListImportResult> {
    const form = new FormData();
    form.append('file', file, file.name);

    return this.http.post<LineListImportResult>(`${API_BASE_URL}/line-list/import`, form);
  }
}
