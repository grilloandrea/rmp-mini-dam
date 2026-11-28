import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { compare, hash } from 'bcryptjs';
import { PrismaService } from './prisma.service.js';

/**
 * Crea o aggiorna l'utente demo a ogni avvio, leggendo le credenziali
 * esclusivamente dalle variabili d'ambiente. La password non viene mai loggata.
 */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const email = this.configService
      .getOrThrow<string>('DEMO_EMAIL')
      .trim()
      .toLowerCase();
    const password = this.configService.getOrThrow<string>('DEMO_PASSWORD');

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!existingUser) {
      await this.prisma.user.create({
        data: {
          email,
          passwordHash: await hash(password, 12),
        },
      });
      this.logger.log(`Utente demo creato: ${email}`);
      return;
    }

    // Riallinea la password solo se l'ambiente è cambiato.
    if (!(await compare(password, existingUser.passwordHash))) {
      await this.prisma.user.update({
        where: { id: existingUser.id },
        data: { passwordHash: await hash(password, 12) },
      });
      this.logger.log(`Credenziali dell'utente demo aggiornate: ${email}`);
      return;
    }

    this.logger.log(`Utente demo già allineato: ${email}`);
  }
}
