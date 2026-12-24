import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { reportScope } from '../report-year';
import { PrismaService } from '../prisma/prisma.service';
import { SyncService } from '../sync/sync.service';
import { CreateReportDto } from './reports.dto';
import { buildReport, record, REPORT_YEAR, publicNickname } from './annual';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sync: SyncService,
  ) {}

  async create(user: { sub: string; phone: string }, body: CreateReportDto, linkOnly = false) {
    if (body.year !== REPORT_YEAR || 'summary' in body)
      throw new BadRequestException('仅支持从已同步的 2026 年账单生成报告。');
    const saved = await this.sync.saved(user);
    const rows = saved.records.flatMap((r) => {
      const line = record(r.usedAt, r.durationMinutes, r.amount, r.location, undefined, r.liters);
      return line ? [{ ...line, missingDuration: r.missingDuration, missingAmount: r.missingAmount }] : [];
    });
    if (!rows.length) throw new BadRequestException('请先同步 2026 年账单。');
    const summary = buildReport(rows, 'qzxy', saved.user.nickname, saved.campus.price ?? undefined);
    if (summary.water && body.flow != null) summary.water.flow = body.flow;
    return this.prisma.report.create({
      data: {
        userId: user.sub,
        school: saved.campus.school,
        nickname: summary.nickname,
        year: REPORT_YEAR,
        summary: summary as unknown as Prisma.InputJsonValue,
        source: 'qzxy',
        id: linkOnly ? randomUUID() : undefined,
        visibility: linkOnly ? 'LINK' : 'PRIVATE',
      },
      select: { id: true },
    });
  }

  async revokeLinks(userId: string) {
    return this.prisma.report.updateMany({
      where: { userId, visibility: 'LINK', year: REPORT_YEAR, source: 'qzxy' },
      data: { visibility: 'PRIVATE' },
    });
  }

  async get(id: string) {
    const report = await this.prisma.report.findFirst({
      where: { id, ...reportScope, visibility: { in: ['PUBLIC', 'LINK'] }, source: 'qzxy' },
      select: {
        id: true,
        nickname: true,
        summary: true,
        visibility: true,
        year: true,
        publishedAt: true,
        _count: { select: { likes: true } },
      },
    });
    if (!report) throw new NotFoundException('报告不存在或尚未公开');
    const { _count, summary, ...meta } = report;
    const nickname = publicNickname(meta.nickname);
    return {
      ...meta,
      nickname,
      summary: { ...(summary as Prisma.JsonObject), nickname },
      likes: _count.likes,
    };
  }

  async publish(id: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      // Serialize publishing across tabs, including the first post when there is no report to lock.
      const [owner] = await tx.$queryRaw<{ campusSchool: string | null }[]>`
        SELECT "campusSchool" FROM "User" WHERE id = ${userId} FOR UPDATE
      `;
      if (!owner?.campusSchool) throw new BadRequestException('请重新同步账单，确认学校后再公开。');
      const scope = { userId, school: owner.campusSchool, ...reportScope, source: 'qzxy' };
      const draft = await tx.report.findFirst({
        where: { ...scope, id, visibility: 'PRIVATE' },
        select: { nickname: true, summary: true },
      });
      if (!draft) throw new NotFoundException('找不到本人的报告');
      const current = await tx.report.findFirst({
        where: { ...scope, visibility: 'PUBLIC' },
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        select: { id: true },
      });
      // Never transfer a link or its discussion to another school.
      await tx.report.updateMany({
        where: { userId, visibility: 'PUBLIC', ...(current && { id: { not: current.id } }) },
        data: { visibility: 'PRIVATE', publishedAt: null },
      });
      const publishedAt = new Date();
      if (current) {
        const result = await tx.report.updateMany({
          where: { id: current.id, userId, visibility: 'PUBLIC' },
          data: { nickname: draft.nickname, summary: draft.summary as Prisma.InputJsonObject, publishedAt },
        });
        if (result.count) return { id: current.id, updated: true };
      }
      await tx.report.update({ where: { id }, data: { visibility: 'PUBLIC', publishedAt } });
      return { id, updated: false };
    });
  }

  async withdraw(id: string, userId: string) {
    const result = await this.prisma.report.updateMany({
      where: { id, userId, visibility: 'PUBLIC' },
      data: { visibility: 'PRIVATE', publishedAt: null },
    });
    if (!result.count) throw new NotFoundException('找不到本人的公开报告');
    return { id };
  }
}
