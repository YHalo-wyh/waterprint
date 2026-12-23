import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) throw new UnauthorizedException('请先登录');
    try {
      const identity = this.jwt.verify<{ sub: string; phone: string; jti: string }>(token);
      if (!identity.sub || !identity.phone || !identity.jti) throw new UnauthorizedException();
      request.user = identity;
      return true;
    } catch {
      throw new UnauthorizedException('登录状态已失效');
    }
  }
}
