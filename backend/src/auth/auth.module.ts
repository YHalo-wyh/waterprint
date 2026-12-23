import { randomBytes } from 'node:crypto';
import { AvatarController } from './avatar.controller';
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { CampusSmsService } from './campus-sms.service';
import { AuthService } from './auth.service';
import { AuthGuard } from './auth.guard';

if (process.env.NODE_ENV === 'production' && (process.env.JWT_SECRET?.length ?? 0) < 32) {
  throw new Error('生产环境需要设置至少 32 字符的随机 JWT_SECRET');
}

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET || randomBytes(32),
      signOptions: { expiresIn: '30d' },
    }),
  ],
  controllers: [AuthController, AvatarController],
  providers: [AuthService, AuthGuard, CampusSmsService],
  exports: [AuthGuard, JwtModule, CampusSmsService],
})
export class AuthModule {}
