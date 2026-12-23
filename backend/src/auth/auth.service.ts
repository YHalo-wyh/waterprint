import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CampusSmsService } from './campus-sms.service';
import { accountNickname, maskedNickname } from '../reports/annual';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly campus: CampusSmsService,
  ) {}

  requestCode(phone: string) {
    return this.campus.send(phone, 'login');
  }

  async verifyCode(phone: string, code: string) {
    const account = await this.campus.verify(phone, code, 'login');
    return this.issueLogin(account);
  }

  async loginWithPassword(phone: string, password: string) {
    const account = await this.campus.verifyPassword(phone, password);
    return this.issueLogin(account);
  }

  private async issueLogin(account: Awaited<ReturnType<CampusSmsService['verify']>>) {
    const phone = account.telephone;
    const user = await this.prisma.user.upsert({
      where: { phone },
      update: {},
      create: { phone, nickname: maskedNickname(phone) },
      select: { id: true, phone: true, nickname: true, signature: true, avatarKey: true },
    });
    const jti = randomUUID();
    const accessToken = await this.jwt.signAsync({ sub: user.id, phone: user.phone, jti });
    const importWindow = this.campus.allowImport(jti, account);
    return { accessToken, importWindow, user: { ...user, nickname: accountNickname(user.nickname, user.phone) } };
  }

  async profile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, phone: true, nickname: true, signature: true, avatarKey: true },
    });
    if (!user) throw new UnauthorizedException('用户不存在');
    return { ...user, nickname: accountNickname(user.nickname, user.phone) };
  }

  async updateProfile(userId: string, nicknameInput: string, signatureInput?: string) {
    const nickname = String(nicknameInput || '')
      .replace(/[<>\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu, '')
      .trim()
      .slice(0, 24);
    if (!nickname) throw new BadRequestException('昵称不能为空');
    if (/1[3-9]\d{9}/.test(nickname.normalize('NFKC').replace(/[\s-]/g, '')))
      throw new BadRequestException('请勿在公开昵称中使用手机号。');
    const signature = signatureInput?.normalize('NFC')
      .replace(/[<>\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu, '')
      .replace(/\s+/gu,' ').trim();
    if (signature && /1[3-9]\d{9}/.test(signature.normalize('NFKC').replace(/[\s-]/g, '')))
      throw new BadRequestException('请勿在签名中填写手机号。');
    return this.prisma.user.update({
      where: { id: userId },
      data: { nickname, signature: signature === undefined ? undefined : signature || null },
      select: { id: true, phone: true, nickname: true, signature: true, avatarKey: true },
    });
  }
}
