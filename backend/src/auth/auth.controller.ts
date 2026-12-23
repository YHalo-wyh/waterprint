import { Body, Controller, Get, Header, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthGuard } from './auth.guard';
import { PasswordLoginDto, RequestCodeDto, UpdateProfileDto, VerifyCodeDto } from './auth.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('request-code') @Header('Cache-Control', 'no-store') requestCode(@Body() body: RequestCodeDto) {
    return this.auth.requestCode(body.phone);
  }
  @Post('verify-code') @Header('Cache-Control', 'no-store') verifyCode(@Body() body: VerifyCodeDto) {
    return this.auth.verifyCode(body.phone, body.code);
  }

  @Post('password')
  @Header('Cache-Control', 'no-store')
  password(@Body() body: PasswordLoginDto) {
    return this.auth.loginWithPassword(body.phone, body.password);
  }

  @UseGuards(AuthGuard)
  @Get('me')
  me(@Req() request: any) {
    return this.auth.profile(request.user.sub);
  }

  @UseGuards(AuthGuard)
  @Patch('profile')
  updateProfile(@Req() request: any, @Body() body: UpdateProfileDto) {
    return this.auth.updateProfile(request.user.sub, body.nickname, body.signature);
  }
}
