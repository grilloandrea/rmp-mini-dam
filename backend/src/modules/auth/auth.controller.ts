import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Post,
  Req,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { Public } from '../../common/decorators/public.decorator.js';
import { AuthService } from './auth.service.js';
import { JwtPayload } from './auth.types.js';
import { loginSchema } from './dto/login.dto.js';

type AuthenticatedRequest = Request & { user: JwtPayload };

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: unknown) {
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Dati di accesso non validi',
      );
    }

    return this.authService.login(parsed.data.email, parsed.data.password);
  }

  /**
   * Configurazione pubblica minima della login: permette alla UI di nascondere
   * il pulsante demo in produzione senza esporre alcuna credenziale.
   */
  @Public()
  @Get('config')
  config() {
    return {
      demoEnabled: this.configService.get<string>('NODE_ENV') !== 'production',
    };
  }

  /**
   * Compilazione rapida della login demo. Disabilitata in produzione: la
   * password non deve essere esposta su un ambiente pubblico.
   */
  @Public()
  @Get('demo')
  demoCredentials() {
    if (this.configService.get<string>('NODE_ENV') === 'production') {
      throw new NotFoundException(
        'Credenziali demo disponibili solo in ambiente di sviluppo',
      );
    }

    return {
      email: this.configService.getOrThrow<string>('DEMO_EMAIL'),
      password: this.configService.getOrThrow<string>('DEMO_PASSWORD'),
    };
  }

  @Get('me')
  me(@Req() request: AuthenticatedRequest) {
    return { id: request.user.sub, email: request.user.email };
  }
}
