import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { campusLogin, campusPasswordLogin, sendCampusCode } from '../sync/qzxy-client';

interface Challenge {
  sent: number;
  ready: boolean;
  purpose: string;
  attempts: number;
}
type Account = Awaited<ReturnType<typeof campusLogin>>;
const ttl = 300_000;

@Injectable()
export class CampusSmsService {
  private readonly challenges = new Map<string, Challenge>();
  private readonly grants = new Map<string, { account: Account; until: number }>();

  private readonly passwordAttempts = new Map<string, number>();

  async verifyPassword(phone: string, password: string) {
    const count = this.passwordAttempts.get(phone) ?? 0;
    if (count >= 5)
      throw new HttpException('尝试次数过多，请稍后再试或改用短信。', HttpStatus.TOO_MANY_REQUESTS);
    if (!count) setTimeout(() => this.passwordAttempts.delete(phone), ttl).unref();
    this.passwordAttempts.set(phone, count + 1);
    return campusPasswordLogin(phone, password);
  }

  async send(phone: string, purpose: string) {
    const now = Date.now();
    const previous = this.challenges.get(phone);
    if (previous && now - previous.sent < 60_000) {
      throw new HttpException('请间隔 60 秒再申请趣智校园短信。', HttpStatus.TOO_MANY_REQUESTS);
    }
    const entry = { sent: now, ready: false, purpose, attempts: 0 };
    this.challenges.set(phone, entry);
    setTimeout(() => {
      if (this.challenges.get(phone) === entry) this.challenges.delete(phone);
    }, ttl).unref();
    await sendCampusCode(phone);
    entry.ready = true;
    return { cooldown: 60, expiresIn: ttl / 1000 };
  }

  async verify(phone: string, code: string, purpose: string) {
    const entry = this.challenges.get(phone);
    if (!entry?.ready || entry.purpose !== purpose || Date.now() - entry.sent >= ttl || entry.attempts >= 5) {
      throw new BadRequestException('请先获取新的趣智校园短信验证码。');
    }
    entry.ready = false;
    entry.attempts++;
    try {
      const account = await campusLogin(phone, code);
      if (this.challenges.get(phone) !== entry) throw new BadRequestException('请使用最新短信。');
      return account;
    } catch (err) {
      entry.ready = entry.attempts < 5;
      throw err;
    }
  }

  // One consented import can use this login. The upstream credential never enters the JWT.
  allowImport(jti: string, account: Account) {
    this.grants.set(jti, { account, until: Date.now() + ttl });
    setTimeout(() => this.grants.delete(jti), ttl).unref();
    return ttl / 1000;
  }

  remainingImport(user: { phone: string; jti?: string }) {
    const grant = user.jti && this.grants.get(user.jti);
    if (!grant || grant.account.telephone !== user.phone) return 0;
    return Math.max(0, Math.floor((grant.until - Date.now()) / 1000));
  }

  consumeImport(user: { phone: string; jti?: string }) {
    const grant = user.jti && this.grants.get(user.jti);
    if (!user.jti || !grant || grant.until <= Date.now() || grant.account.telephone !== user.phone) {
      throw new BadRequestException('登录授权已失效，请重新验证。');
    }
    this.grants.delete(user.jti);
    return grant.account;
  }
}
