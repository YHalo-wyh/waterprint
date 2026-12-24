import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { REPORT_YEAR } from '../report-year';
import { accountNickname, fixedWaterPrice } from '../reports/annual';
import { normalizeHistory } from './qzxy';
import { CampusSmsService } from '../auth/campus-sms.service';
import { billMonths, fetchCampusSchool, fetchHistory, isRow } from './qzxy-client';
import type { ImportConsentDto, QzxySyncDto } from './sync.dto';

type User = { sub: string; phone: string; jti?: string };

@Injectable()
export class SyncService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly campus: CampusSmsService,
  ) {}

  private checkImport(body: ImportConsentDto) {
    if (body?.consent !== true) throw new BadRequestException('请先阅读并同意《数据授权与隐私保护协议》。');
    return billMonths(body.year);
  }

  async requestSms(user: User, body: ImportConsentDto) {
    this.checkImport(body);
    return this.campus.send(user.phone, 'sync:' + user.sub);
  }

  // This read never calls the campus service or consumes a pending login grant.
  async saved(user: User) {
    const owner = await this.prisma.user.findUnique({
      where: { id: user.sub, phone: user.phone },
      select: {
        id: true,
        phone: true,
        nickname: true,
        signature: true,
        avatarKey: true,
        campusSchool: true,
        campusProjectId: true,
        campusSyncedAt: true,
        campusPrice: true,
        usageRecords: {
          where: {
            source: 'qzxy',
            usedAt: {
              gte: new Date(REPORT_YEAR + '-01-01T00:00:00+08:00'),
              lt: new Date(REPORT_YEAR + 1 + '-01-01T00:00:00+08:00'),
            },
          },
          orderBy: [{ usedAt: 'asc' }, { id: 'asc' }],
          select: {
            usedAt: true,
            durationMinutes: true,
            amount: true,
            location: true,
            device: true,
            raw: true,
          },
        },
      },
    });
    if (!owner) throw new UnauthorizedException('请重新登录。');
    return {
      user: {
        id: owner.id,
        phone: owner.phone,
        nickname: accountNickname(owner.nickname, owner.phone),
        signature: owner.signature,
        avatarKey: owner.avatarKey,
      },
      campus: {
        school: owner.campusSchool,
        syncedAt: owner.campusSyncedAt,
        price: fixedWaterPrice(owner.campusSchool) ? null : owner.campusPrice,
      },
      importWindow: this.campus.remainingImport(user),
      records: owner.usageRecords
        .filter(
          ({ raw }) =>
            // Pre-upgrade rows are still readable until the first successful sync assigns a project.
            !isRow(raw) || raw.projectId == null || raw.projectId === owner.campusProjectId,
        )
        .map(({ usedAt, durationMinutes, amount, location, device, raw }) => {
          const meta = isRow(raw) ? raw : {};
          return {
            usedAt:
              meta.dateOnly === true
                ? new Date(+usedAt + 8 * 3600000).toISOString().slice(0, 10)
                : usedAt.toISOString(),
            durationMinutes,
            amount,
            location: location ?? '',
            device: device || undefined,
            liters: typeof meta.liters === 'number' ? meta.liters : undefined,
            missingAmount: meta.missingAmount === true,
            missingDuration: meta.missingDuration === true,
          };
        }),
    };
  }

  async setPrice(user: User, price: number | null) {
    const owner = await this.prisma.user.findUnique({
      where: { id: user.sub, phone: user.phone },
      select: { campusSchool: true },
    });
    if (!owner) throw new UnauthorizedException('请重新登录。');
    if (fixedWaterPrice(owner.campusSchool))
      throw new BadRequestException('云南大学按 0.027 元/升估算热水量。');
    const updated = await this.prisma.user.updateMany({
      where: { id: user.sub, phone: user.phone, campusSchool: owner.campusSchool, campusSyncedAt: { not: null } },
      data: { campusPrice: price },
    });
    if (!updated.count) throw new BadRequestException('请先同步账单。');
    return { price };
  }

  async sync(user: User, body: QzxySyncDto) {
    const months = this.checkImport(body);
    const { smsCode, year, password, useLogin } = body;
    if (
      'records' in body ||
      'config' in body ||
      [smsCode, useLogin, password].filter((x) => x != null).length !== 1
    ) {
      throw new BadRequestException('请选择一种登录方式同步趣智校园账单。');
    }
    const config = smsCode
      ? await this.campus.verify(user.phone, smsCode, 'sync:' + user.sub)
      : password != null
        ? await this.campus.verifyPassword(user.phone, password)
        : this.campus.consumeImport(user);
    if (config.telephone !== user.phone) throw new BadRequestException('手机号与当前账户不一致。');
    const rows = await fetchHistory(config, year);
    const { records, ...stats } = normalizeHistory(rows, year);
    const campusSchool = await fetchCampusSchool(config);
    const count = await this.prisma.$transaction(async (tx) => {
      const previous = await tx.user.findUnique({
        where: { id: user.sub, phone: user.phone },
        select: { campusProjectId: true, campusSchool: true, campusSyncedAt: true },
      });
      const sameProject = previous?.campusProjectId === config.projectId;
      const school = campusSchool ?? (sameProject ? previous?.campusSchool : null);
      const changed = previous?.campusProjectId
        ? !sameProject
        : previous?.campusSchool && previous.campusSchool !== school;
      await tx.user.update({
        where: { id: user.sub, phone: user.phone },
        data: {
          campusSchool: school,
          campusProjectId: config.projectId,
          campusSyncedAt: new Date(),
          campusPrice: fixedWaterPrice(school) ? null : body.price ?? (changed ? null : undefined),
        },
        select: { id: true },
      });
      // Scope legacy orders once, retaining the original project even when switching schools.
      // Unattributed orders stay private in storage until a fresh upstream copy is received.
      if (previous?.campusSyncedAt) {
        const legacyProject =
          previous.campusProjectId ??
          (school && school === previous.campusSchool ? config.projectId : 'unverified');
        await tx.$executeRaw`
          UPDATE "UsageRecord"
          SET "externalId" = concat(${legacyProject}::text, ':', "externalId"),
              "raw" = jsonb_set("raw", '{projectId}', to_jsonb(${legacyProject}::text))
          WHERE "userId" = ${user.sub} AND source = 'qzxy' AND "raw"->>'projectId' IS NULL
        `;
      }
      if (!records.length) return 0;
      const result = await tx.usageRecord.createMany({
        data: records.map(
          ({
            externalId,
            usedAt,
            durationMinutes,
            amount,
            location,
            device,
            liters,
            missingDuration,
            missingAmount,
            dateOnly,
          }) => ({
            userId: user.sub,
            source: 'qzxy',
            externalId: config.projectId + ':' + externalId,
            usedAt,
            durationMinutes,
            amount,
            location,
            device,
            raw: {
              projectId: config.projectId,
              liters: liters ?? null,
              missingDuration,
              missingAmount,
              dateOnly,
            },
          }),
        ),
        skipDuplicates: true,
      });
      // Repeated syncs can fill missing times without rewriting prices or existing durations.
      const timed = records
        .filter((r) => !r.missingDuration)
        .map((r) => ({
          key: config.projectId + ':' + r.externalId,
          minutes: r.durationMinutes,
        }));
      if (timed.length && result.count < records.length) {
        await tx.$executeRaw`
          UPDATE "UsageRecord" AS u
          SET "durationMinutes" = t.minutes, raw = jsonb_set(u.raw, '{missingDuration}', 'false'::jsonb)
          FROM jsonb_to_recordset(${JSON.stringify(timed)}::jsonb) AS t(key text, minutes double precision)
          WHERE u."userId" = ${user.sub} AND u.source = 'qzxy' AND u."externalId" = t.key
            AND u.raw->>'missingDuration' = 'true'
        `;
      }
      return result.count;
    });
    const saved = await this.saved(user);
    return {
      source: 'qzxy',
      ...stats,
      months: months.length,
      imported: count,
      campus: saved.campus,
      records: saved.records,
      message: !records.length ? '趣智校园在 2026 年没有消费记录。' : undefined,
    };
  }
}
