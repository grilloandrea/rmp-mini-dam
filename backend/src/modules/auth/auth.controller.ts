import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { Request } from 'express';
import { Public } from '../../common/decorators/public.decorator.js';
import { AuthService } from './auth.service.js';
import { JwtPayload } from './auth.types.js';
import { loginSchema } from './dto/login.dto.js';

type AuthenticatedRequest = Request & { user: JwtPayload };

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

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

  @Get('me')
  me(@Req() request: AuthenticatedRequest) {
    return { id: request.user.sub, email: request.user.email };
  }
}
