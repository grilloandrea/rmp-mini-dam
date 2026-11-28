import { isDevMode } from '@angular/core';

/**
 * In sviluppo Angular gira su :4200 e l'API NestJS su :3000.
 * In produzione NestJS serve sia l'app sia `/api` dalla stessa origine.
 */
export const API_BASE_URL = isDevMode() ? 'http://localhost:3000/api' : '/api';
