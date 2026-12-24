import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IsOptional, IsString, MaxLength, Matches } from 'class-validator';
import { Prisma } from '@prisma/client';
import { auditTime, filter, interval, map, merge, Subject } from 'rxjs';
import { reportScope } from '../report-year';
import { accountNickname, publicNickname, type Report } from '../reports/annual';
import { classifyBuddy } from '../reports/buddy';
import { PrismaService } from '../prisma/prisma.service';

export class NewMessage {
  @IsString()
  @MaxLength(160, { message: '留言限 160 字。' })
  text!: string;

  @IsOptional()
  @Matches(/^[\w-]{1,64}$/)
  reportId?: string;
}

const published = { ...reportScope, visibility: 'PUBLIC', source: 'qzxy' } as const;
const publishedAt = (school: string) => ({ ...published, school, user: { campusSchool: school } });
const visibleAt = (school: string): Prisma.MessageWhereInput => ({
  school,
  user: { campusSchool: school },
  OR: [{ reportId: null }, { report: publishedAt(school) }],
});
const take = (limit: number) => Math.max(1, Math.min(100, Math.floor(limit) || 20));
const moderator = (id?: string) =>
  !!id &&
  (process.env.COMMUNITY_MODERATORS || '')
    .split(',')
    .map((s) => s.trim())
    .includes(id);

@Injectable()
export class CommunityService {
  constructor(private readonly prisma: PrismaService) {}

  private async schoolOf(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { campusSchool: true, campusSyncedAt: true },
    });
    if (!user?.campusSchool || !user.campusSyncedAt)
      throw new ForbiddenException('请先同步账单，确认学校后进入社区。');
    return user.campusSchool;
  }

  private changes = new Subject<string>();
  async events(viewer: string) {
    const school = await this.schoolOf(viewer);
    return merge(
      this.changes.pipe(
        filter((name) => name === school),
        auditTime(500),
        map(() => ({ data: 'refresh' })),
      ),
      interval(22000).pipe(map(() => ({ data: 'ping' }))),
    );
  }

  async feed(limit: number, viewer: string, popular = false, mine = false, cursor?: string) {
    const school = await this.schoolOf(viewer);
    const rows = await this.prisma.report.findMany({
      where: { ...publishedAt(school), ...(mine ? { userId: viewer } : {}) },
      orderBy: popular
        ? [{ likes: { _count: 'desc' } }, { publishedAt: 'desc' }, { id: 'desc' }]
        : [{ publishedAt: 'desc' }, { id: 'desc' }],
      take: take(limit),
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        year: true,
        nickname: true,
        userId: true,
        publishedAt: true,
        summary: true,
        user: { select: { avatarKey: true, signature: true } },
        likes: { where: { userId: viewer ?? '' }, select: { reportId: true } },
        _count: { select: { likes: true, messages: { where: visibleAt(school) } } },
      },
    });
    return rows.map(({ _count, user, likes, userId, summary, ...r }) => {
      const value = summary as unknown as Report;
      return {
        ...r,
        nickname: publicNickname(r.nickname),
        avatarKey: user?.avatarKey,
        signature: user?.signature,
        summary: {
          year: value.year,
          totalUsageCount: value.totalUsageCount,
          personality: value.personality,
          buddyIndex: classifyBuddy(value).index,
        },
        likes: _count.likes,
        messages: _count.messages,
        liked: likes.length > 0,
        mine: userId === viewer,
      };
    });
  }

  // Rankings use the latest eligible public report per account, independent of feed pagination.
  async rankings(viewer: string) {
    const school = await this.schoolOf(viewer);
    const rows = await this.prisma.report.findMany({
      where: { ...publishedAt(school), userId: { not: null } },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        userId: true,
        nickname: true,
        summary: true,
        source: true,
        user: { select: { avatarKey: true, signature: true } },
        likes: { where: { userId: viewer }, select: { reportId: true } },
        _count: { select: { likes: true } },
      },
    });
    const seen = new Set<string>();
    const number = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null);
    return rows.flatMap(({ userId, id, nickname, summary, source, user, likes, _count }) => {
      if (!userId || seen.has(userId) || !summary || typeof summary !== 'object' || Array.isArray(summary))
        return [];
      if (summary.source !== source || summary.year !== reportScope.year || !number(summary.totalUsageCount))
        return [];
      seen.add(userId);
      const nested = (key: string) => {
        const v = summary[key];
        return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
      };
      const water = nested('water');
      const highest = (field: string) => {
        const items = summary[field];
        if (!Array.isArray(items)) return null;
        const totals = items.map((v) =>
          v && typeof v === 'object' && !Array.isArray(v) ? number(v.count) : null,
        );
        if (!totals.length || totals.some((n) => n == null)) return null;
        const counts = totals as number[];
        return counts.reduce((sum, count) => sum + count, 0) === summary.totalUsageCount
          ? Math.max(...counts)
          : null;
      };
      return [
        {
          id,
          nickname: publicNickname(nickname),
          avatarKey: user?.avatarKey,
          signature: user?.signature,
          liked: likes.length > 0,
          likes: _count.likes,
          mine: userId === viewer,
          count: number(summary.totalUsageCount),
          days: number(summary.activeDays),
          amount: summary.amountCount === summary.totalUsageCount ? number(summary.totalAmount) : null,
          duration: summary.durationCount === summary.totalUsageCount ? number(summary.totalDuration) : null,
          longest:
            summary.durationCount === summary.totalUsageCount ? number(nested('longest').duration) : null,
          peak: number(nested('peakDay').count),
          busiestHour: highest('hourStats'),
          busiestMonth: highest('monthStats'),
          placeVisits: highest('locationStats'),
          water:
            water.missing === 0 &&
            number(water.measured) != null &&
            number(water.minutes) != null &&
            number(water.flow) != null &&
            number(water.priced ?? 0) != null
              ? {
                  measured: number(water.measured),
                  minutes: number(water.minutes),
                  flow: number(water.flow),
                  priced: water.priced == null ? undefined : number(water.priced),
                }
              : null,
        },
      ];
    });
  }

  private async checkReport(id: string, school: string) {
    if (
      !(await this.prisma.report.findFirst({ where: { id, ...publishedAt(school) }, select: { id: true } }))
    )
      throw new NotFoundException('这份报告已撤回或不存在。');
  }

  async like(reportId: string, userId: string, liked: boolean) {
    await this.checkReport(reportId, await this.schoolOf(userId));
    const data = { reportId, userId };
    if (liked) await this.prisma.reportLike.createMany({ data: [data], skipDuplicates: true });
    else await this.prisma.reportLike.deleteMany({ where: data });
    return { id: reportId, liked, likes: await this.prisma.reportLike.count({ where: { reportId } }) };
  }

  async messages(viewer: string, reportId?: string, scope?: string, limit = 20, cursor?: string) {
    const school = await this.schoolOf(viewer);
    const admin = moderator(viewer);
    if (scope === 'review' && !admin) throw new ForbiddenException();
    if (reportId) await this.checkReport(reportId, school);
    const where: Prisma.MessageWhereInput = {
      ...visibleAt(school),
      ...(scope === 'review'
        ? { flags: { some: {} } }
        : scope === 'mine'
          ? { userId: viewer }
          : { reportId: reportId || null }),
    };
    const rows = await this.prisma.message.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take(limit) + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        text: true,
        reportId: true,
        createdAt: true,
        userId: true,
        user: { select: { nickname: true, phone: true, avatarKey: true } },
        likes: { where: { userId: viewer ?? '' }, select: { messageId: true } },
        flags: { where: { userId: viewer ?? '' }, select: { messageId: true } },
        _count: { select: { likes: true } },
      },
    });
    return {
      admin,
      more: rows.length > take(limit),
      items: rows.slice(0, take(limit)).map(({ user, userId, _count, likes, flags, ...item }) => ({
        ...item,
        nickname: accountNickname(user.nickname, user.phone),
        avatarKey: user.avatarKey,
        mine: userId === viewer,
        liked: !!likes.length,
        flagged: !!flags.length,
        likes: _count.likes,
      })),
    };
  }

  async send(userId: string, body: NewMessage) {
    const text = body.text
      .normalize('NFC')
      .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu, ' ')
      .replace(/\s+/gu, ' ')
      .trim();
    if (!text || Array.from(text).length > 160) throw new BadRequestException('留言请写 1 到 160 个字。');
    if (/1[3-9]\d{9}/.test(text.normalize('NFKC').replace(/[\s-]/g, '')))
      throw new BadRequestException('请勿在公开留言中填写手机号。');
    const school = await this.schoolOf(userId);
    if (body.reportId) await this.checkReport(body.reportId, school);
    const result = await this.prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      const recent = await db.message.findMany({
        where: { userId, createdAt: { gt: new Date(Date.now() - 60000) } },
        select: { text: true, createdAt: true },
        take: 8,
        orderBy: { createdAt: 'desc' },
      });
      if (
        recent.length >= 8 ||
        recent.some((r) => r.text === text || Date.now() - r.createdAt.getTime() < 1500)
      )
        throw new HttpException('发得有点快，稍后再试。相同内容一分钟内只能发送一次。', 429);
      return db.message.create({
        data: { userId, school, text, reportId: body.reportId },
        select: { id: true },
      });
    });
    this.changes.next(school);
    return result;
  }

  async remove(id: string, userId: string) {
    const school = await this.schoolOf(userId);
    const result = await this.prisma.message.deleteMany({
      where: { id, school, ...(moderator(userId) ? {} : { userId }) },
    });
    if (!result.count) throw new NotFoundException('没有可删除的留言。');
    this.changes.next(school);
    return { id };
  }

  private async checkMessage(id: string, userId: string) {
    if (
      !(await this.prisma.message.findFirst({
        where: { id, ...visibleAt(await this.schoolOf(userId)) },
        select: { id: true },
      }))
    )
      throw new NotFoundException('留言已不可见。');
  }

  async flag(messageId: string, userId: string) {
    await this.checkMessage(messageId, userId);
    await this.prisma.messageFlag.createMany({ data: [{ userId, messageId }], skipDuplicates: true });
    return { id: messageId };
  }

  async clearFlags(messageId: string, userId: string) {
    if (!moderator(userId)) throw new ForbiddenException();
    await this.checkMessage(messageId, userId);
    await this.prisma.messageFlag.deleteMany({ where: { messageId } });
    return { id: messageId };
  }

  async messageLike(messageId: string, userId: string, liked: boolean) {
    await this.checkMessage(messageId, userId);
    const data = { messageId, userId };
    if (liked) await this.prisma.messageLike.createMany({ data: [data], skipDuplicates: true });
    else await this.prisma.messageLike.deleteMany({ where: data });
    return { id: messageId, liked, likes: await this.prisma.messageLike.count({ where: { messageId } }) };
  }
}
