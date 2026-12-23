import { BadGatewayException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { isRow } from './qzxy-client';

type Row = Record<string, unknown>;

function numeric(...options: unknown[]) {
  for (const value of options) {
    if (typeof value !== 'string' && typeof value !== 'number') continue;
    const s = String(value)
      .trim()
      .replace(/^[¥￥]\s*|(?:元|分钟|毫秒|升|L)$/gi, '')
      .replace(/[,，]/g, '');
    if (s.trim() && Number.isFinite(Number(s))) return Number(s);
  }
}
const text = (...options: unknown[]) =>
  options
    .map((v) => (typeof v === 'number' || typeof v === 'string' ? String(v).trim() : ''))
    .find(Boolean) || '';

function dateOf(raw: Row) {
  const input = text(
    raw.usageStartedAtMillis,
    raw.usageStartedAt,
    raw.openedAtMillis,
    raw.openedAt,
    raw.usedAt,
    raw.consumeDate,
    raw.date,
    raw.time,
  );
  const timestamp = /^\d{10}(\d{3})?$/.test(input);
  const local = input
    .replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, '$1-$2-$3T$4:$5:$6')
    .replace(/\//g, '-')
    .replace(' ', 'T');
  const dateOnly = /^\d{4}-\d\d-\d\d$/.test(local);
  if (!timestamp) {
    if (
      !dateOnly &&
      !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?$/.test(local)
    )
      return;
    const day = new Date(local.slice(0, 10) + 'T00:00:00Z');
    if (!Number.isFinite(+day) || day.toISOString().slice(0, 10) !== local.slice(0, 10)) return;
  }
  const usedAt = timestamp
    ? new Date(Number(input) * (input.length === 10 ? 1000 : 1))
    : new Date(
        dateOnly ? local + 'T00:00:00+08:00' : /Z$|[+-]\d\d:\d\d$/.test(local) ? local : local + '+08:00',
      );
  if (!Number.isFinite(+usedAt)) return;
  const day = new Date(+usedAt + 8 * 3600000).toISOString().slice(0, 10);
  return { usedAt, day, dateOnly };
}

const volumeFields = [
  'liters',
  'waterLiters',
  'usageLiters',
  'consumeWaterStr',
  'waterConsumptionStr',
  'waterVolumeStr',
  'waterStr',
  'consumeWater',
  'consumeWaterNum',
  'consumeWaterCount',
  'waterConsumption',
  'waterVolume',
  'consumeVolumeStr',
  'consumeVolume',
  'waterAmount',
  'waterNum',
  'waterUsed',
  'water',
  'useWater',
];

function readLiters(raw: Row) {
  for (const key of volumeFields) {
    const value = text(raw[key]).replace(/\s+/g, '');
    const match = value.match(/^(\d+(?:\.\d+)?|\.\d+)(ml|毫升|L|升|m³|m3|立方米)?$/i);
    if (!match) continue;
    const unit = match[2] ?? 'L';
    const n =
      Number(match[1]) * (/^(ml|毫升)$/i.test(unit) ? 0.001 : /^(m³|m3|立方米)$/i.test(unit) ? 1000 : 1);
    if (Number.isSafeInteger(Math.round(n * 1000))) return Math.round(n * 1000) / 1000;
  }
}

function normalize(item: unknown) {
  if (!isRow(item)) return;
  const bill = isRow(item.consumeBillDTO) ? item.consumeBillDTO : item;
  const raw = bill === item ? item : { ...item, ...bill };
  const when = dateOf(raw);
  if (!when) return;
  const ms = numeric(raw.usageDurationMillis, raw.durationMillis);
  let minutes = ms == null ? numeric(raw.durationMinutes, raw.duration, raw.minutes) : ms / 60000;
  // A debit time alone gives no information about how long a valve was open.
  if (minutes == null) {
    const start = dateOf({
      usedAt: text(raw.usageStartedAtMillis, raw.usageStartedAt, raw.openedAtMillis, raw.openedAt),
    });
    const end = dateOf({
      usedAt: text(raw.usageEndedAtMillis, raw.usageEndedAt, raw.closedAtMillis, raw.closedAt),
    });
    if (start && end && !start.dateOnly && !end.dateOnly && end.usedAt >= start.usedAt)
      minutes = (+end.usedAt - +start.usedAt) / 60000;
  }
  const charge = numeric(raw.consumeMoney, raw.consumeMoneyStr, raw.amount, raw.money);
  const amount = charge != null && charge >= 0 ? Math.round(charge * 1000) / 1000 : undefined;
  const liters = readLiters(bill) ?? (item === bill ? undefined : readLiters(item));
  const hardware = [raw.device, raw.deviceDTO, raw.deviceInfo].filter(isRow);
  const building = [raw.building, raw.buildingDTO, raw.buildingInfo].filter(isRow);
  const location = text(
    raw.buildingName,
    ...building.flatMap((b) => [b.buildingName, b.name]),
    ...hardware.map((d) => d.buildingName),
    raw.location,
    raw.place,
  );
  const device = text(
    raw.deviceName,
    ...hardware.flatMap((d) => [d.deviceName, d.name]),
    typeof raw.device === 'string' ? raw.device : '',
  );
  const order = text(raw.orderNo, raw.orderId, raw.consumeOrderId, raw.id);
  const externalId =
    order ||
    createHash('sha256')
      // Keep fallback keys stable when more descriptive fields become available.
      .update(
        JSON.stringify([
          when.usedAt,
          amount,
          minutes,
          liters,
          text(raw.buildingName, raw.location, raw.place),
          text(raw.deviceName, raw.device),
          text(raw.description),
        ]),
      )
      .digest('hex');
  return {
    externalId,
    location,
    device,
    ...when,
    liters,
    durationMinutes: minutes != null && minutes >= 0 ? minutes : 0,
    missingDuration: minutes == null || minutes < 0,
    amount: amount ?? 0,
    missingAmount: amount == null,
  };
}

export function normalizeHistory(rows: unknown[], year?: number) {
  const parsed = rows.map(normalize).filter((r): r is NonNullable<typeof r> => !!r);
  if (rows.length && !parsed.length) {
    throw new BadGatewayException('未能识别趣智校园记录的日期，未保存任何记录。');
  }
  const selected = parsed.filter((r) => !year || Number(r.day.slice(0, 4)) === year);
  const unique = new Map(selected.map((row) => [row.externalId, row]));
  return {
    records: [...unique.values()],
    invalid: rows.length - parsed.length,
    otherYears: parsed.length - selected.length,
    duplicates: selected.length - unique.size,
  };
}
