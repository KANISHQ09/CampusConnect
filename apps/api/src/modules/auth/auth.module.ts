import { Body, Controller, Get, Ip, Module, Post, Query, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { JwtModule } from '@nestjs/jwt';
import { Request, Response } from 'express';
import { LoginSchema, RegisterSchema } from '@campus-connect/validation';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthenticatedUser, CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { AuthService } from './auth.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  register(@Body(new ZodValidationPipe(RegisterSchema)) body: any) {
    return this.authService.register(body);
  }

  @Public()
  @Get('verify-email')
  verifyEmail(@Query('token') token: string) {
    return this.authService.verifyEmail(token);
  }

  @Public()
  @Post('login')
  async login(
    @Body(new ZodValidationPipe(LoginSchema)) body: any,
    @Ip() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(body, ip);
    if (!result.mfaRequired && result.accessToken && result.refreshToken) {
      const secure = process.env.COOKIE_SECURE === 'true';
      res.cookie('cc_access_token', result.accessToken, {
        httpOnly: true,
        secure,
        sameSite: 'lax',
        maxAge: 15 * 60 * 1000,
      });
      res.cookie('cc_refresh_token', result.refreshToken, {
        httpOnly: true,
        secure,
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    return result;
  }

  @Public()
  @Post('refresh')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawRefresh = req.cookies?.['cc_refresh_token'] || req.body?.refreshToken;
    const result = await this.authService.refresh(rawRefresh);
    const secure = process.env.COOKIE_SECURE === 'true';
    res.cookie('cc_access_token', result.accessToken, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      maxAge: 15 * 60 * 1000,
    });
    res.cookie('cc_refresh_token', result.refreshToken, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    return { refreshed: true, accessToken: result.accessToken };
  }

  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawRefresh = req.cookies?.['cc_refresh_token'];
    await this.authService.logout(rawRefresh);
    res.clearCookie('cc_access_token');
    res.clearCookie('cc_refresh_token');
    return { loggedOut: true };
  }

  @Post('mfa/setup')
  setupMfa(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.setupMfa(user.userId);
  }

  @Post('mfa/verify')
  enableMfa(@CurrentUser() user: AuthenticatedUser, @Body('totpCode') totpCode: string) {
    return this.authService.enableMfa(user.userId, totpCode);
  }

  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user.userId);
  }
}

@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
