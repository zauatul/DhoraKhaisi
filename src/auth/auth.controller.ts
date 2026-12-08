import { Body, Controller, Patch, Post, Req, Res } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthCookieService } from './auth-cookie.service';
import { RegisterDto } from './dtos/register.dto';
import { LoginDto } from './dtos/login.dto';
import { Request, Response } from 'express';
import { VerifyEmailDto } from './dtos/verify-email.dto';
import { ForgotPasswordDto } from './dtos/forgot-password.dto';
import { ResetPasswordDto } from './dtos/reset-password.dto';
import { ChangePasswordDto } from './dtos/change-password.dto';

@Controller('auth')
export class AuthController {

  constructor(
    private readonly authService: AuthService,
    private readonly authCookieService: AuthCookieService
  ) {}

  @Post("register")
  async register(
    @Body() registerDto: RegisterDto
  ){
    return this.authService.register(registerDto);
  }


  @Post('login')
  async login(
        @Body() loginDto: LoginDto,
        @Res({ passthrough: true }) response: any,
    ) {

        const result = await this.authService.login(
            loginDto,
        );

        this.authCookieService.setAuthCookies(
            response,
            result.accessToken,
            result.refreshToken,
            result.refreshExpirationAt,
        );

        return {
            message: 'Login successful',
            user: result.user,
        };
    }

  @Post('logout')
    async logout(
        @Req() request: any,
        @Res({ passthrough: true }) response: any,
    ) {

        const refreshToken =
            request.cookies?.refresh_token;

        const result = await this.authService.logout(
            refreshToken,
        );

        this.authCookieService.clearAuthCookies(
            response,
        );

        return result;
    }

  @Post('verify-email')
  async verifyEmail(
    @Body() verifyEmailDto: VerifyEmailDto
  ) {
    return this.authService.verifyEmail(verifyEmailDto.token);
  }  

  @Post('resend-verification')
  async resendVerification(
      @Body() dto: ForgotPasswordDto,
  ) {
      return this.authService.resendVerificationEmail( dto.email, );
  }

  @Post('forgot-password')
  async forgotPassword(
      @Body() forgotPasswordDto: ForgotPasswordDto,
  ) {
      return this.authService.forgotPassword( forgotPasswordDto.email, );
  }

  @Post('reset-password')
  async resetPassword(
    @Body() resetPasswordDto: ResetPasswordDto,
    @Res({ passthrough: true }) response: any,
  ) {
      const result = await this.authService.resetPassword( resetPasswordDto, );

      this.authCookieService.clearAuthCookies( response, );

      return result;
  }


  @Patch('change-password')
  async changePassword(
      @Req() req: any,
      @Body() changePasswordDto: ChangePasswordDto,
      @Res({ passthrough: true }) response: any,
  ) {

      const result =
          await this.authService.changePassword(
              req.user.id,
              changePasswordDto,
          );

      this.authCookieService.clearAuthCookies(
          response,
      );

      return result;
  }


}
