import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import { hash } from 'bcryptjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../database/prisma.service.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  const findUnique = vi.fn();
  const signAsync = vi.fn();

  const prisma = {
    user: { findUnique },
  } as unknown as PrismaService;
  const jwtService = { signAsync } as unknown as JwtService;

  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AuthService(prisma, jwtService);
  });

  it('restituisce token e utente con credenziali valide', async () => {
    findUnique.mockResolvedValue({
      id: 'user-id',
      email: 'demo@example.com',
      passwordHash: await hash('password-demo', 4),
    });
    signAsync.mockResolvedValue('signed-token');

    await expect(
      service.login('  DEMO@example.com ', 'password-demo'),
    ).resolves.toEqual({
      accessToken: 'signed-token',
      user: { id: 'user-id', email: 'demo@example.com' },
    });

    expect(findUnique).toHaveBeenCalledWith({
      where: { email: 'demo@example.com' },
    });
    expect(signAsync).toHaveBeenCalledWith({
      sub: 'user-id',
      email: 'demo@example.com',
    });
  });

  it('non distingue utente assente e password errata', async () => {
    findUnique.mockResolvedValue(null);

    await expect(
      service.login('assente@example.com', 'password-qualsiasi'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
