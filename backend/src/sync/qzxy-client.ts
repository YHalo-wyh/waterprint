import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { REPORT_YEAR } from '../report-year';
import { createHash } from 'node:crypto';

type Row = Record<string, unknown>;
export const isRow = (item: unknown): item is Row =>
  !!item && typeof item === 'object' && !Array.isArray(item);

export const billPath = '/order/query/account/bill/list';
const server = 'https://v3-api.china-qzxy.cn';
const invalidSession = () =>
  new UnprocessableEntityException('趣智校园授权无效或已过期，请重新登录。');
const incomplete = () => new BadGatewayException('账单分页不完整，本次没有保存，请稍后重试。');

function endpoint(path: string) {
  const origin = new URL(process.env.QZXY_API_BASE || server);
  // Login credentials must never be sent to an arbitrary host or follow a redirect.
  const local =
    ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname) && process.env.NODE_ENV !== 'production';
  const url = new URL(path, origin);
  if (
    url.origin !== origin.origin ||
    (origin.origin !== server && !local) ||
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  ) {
    throw new BadGatewayException('请核对趣智校园接口地址。');
  }
  return url;
}

function phone(value: unknown) {
  if (typeof value !== 'string' || !/^1[3-9]\d{9}$/.test(value.trim())) {
    throw new BadRequestException('需要有效的趣智校园手机号。');
  }
  return value.trim();
}

function identifier(value: unknown) {
  if (
    (typeof value !== 'string' && typeof value !== 'number') ||
    !/^[1-9]\d*$/.test(String(value)) ||
    !Number.isSafeInteger(Number(value))
  ) {
    throw new BadRequestException('未获得有效的项目、用户或账户编号。');
  }
  return String(value);
}

export function accountConfig(raw: unknown) {
  if (
    !isRow(raw) ||
    typeof raw.loginCode !== 'string' ||
    !raw.loginCode.trim() ||
    raw.loginCode.length > 2048
  ) {
    throw new BadRequestException('请重新验证趣智校园账户。');
  }
  return {
    projectId: identifier(raw.projectId),
    userId: identifier(raw.userId),
    accountId: identifier(raw.accountId),
    telephone: phone(raw.telephone),
    loginCode: raw.loginCode.trim(),
    phoneSystem:
      typeof raw.phoneSystem === 'string' && raw.phoneSystem.trim() ? raw.phoneSystem.trim() : 'android',
    version: typeof raw.version === 'string' && raw.version.trim() ? raw.version.trim() : '1.1.11',
  };
}

// All upstream errors use fixed local messages. Never include a request URL, body or login code.
async function request(
  url: URL,
  signal: AbortSignal,
  form?: URLSearchParams,
  headers?: Record<string, string>,
) {
  let payload: unknown;
  try {
    const response = await fetch(url, {
      method: form ? 'POST' : 'GET',
      body: form,
      redirect: 'error',
      signal,
      cache: 'no-store',
      headers: { accept: 'application/json, text/plain, */*', 'user-agent': 'Waterprint/2.0', ...headers },
    });
    if (response.status === 401 || response.status === 403) {
      if (form?.has('password'))
        throw new UnprocessableEntityException('趣智校园登录失败，请核对手机号和密码。');
      throw invalidSession();
    }
    if (!response.ok)
      throw new BadGatewayException('趣智校园接口返回 HTTP ' + response.status + '，请稍后再试。');
    payload = await response.json();
  } catch (err) {
    if (err instanceof BadGatewayException || err instanceof UnprocessableEntityException) throw err;
    if (signal.aborted) throw new GatewayTimeoutException('趣智校园查询超时，请稍后重试。');
    if (err instanceof SyntaxError) throw new BadGatewayException('趣智校园未返回 JSON，请检查接口地址。');
    throw new BadGatewayException('暂时无法连接趣智校园，请稍后再试。');
  }
  if (!isRow(payload)) throw new BadGatewayException('无法识别趣智校园的响应。');
  const code = String(payload.errorCode ?? '');
  const message = String(payload.errorMessage ?? payload.message ?? '');
  if ((payload.success !== true && payload.success !== 'true') || (code && code !== '0')) {
    if (form?.has('password'))
      throw new UnprocessableEntityException('趣智校园登录失败，请核对手机号和密码。');
    if (['8', '401', '403'].includes(code) || /重新登[录陆]|授权过期|登录失效/.test(message))
      throw invalidSession();
    const suffix = /^\d{1,8}$/.test(code) ? '（错误码 ' + code + '）' : '';
    if (form) throw new UnprocessableEntityException('趣智校园登录失败，请核对短信验证码。' + suffix);
    throw new BadGatewayException('趣智校园未能完成请求' + suffix + '，请稍后再试。');
  }
  return payload;
}

export async function sendCampusCode(value: string) {
  const telephone = phone(value);
  const url = endpoint('/user/verification/code/get');
  const suffix = process.env.QZXY_SMS_SUFFIX;
  if (!suffix) throw new BadGatewayException('此服务暂未配置短信验证，请选择密码登录。');
  const secret = createHash('md5')
    .update(telephone.slice(0, 3) + telephone.slice(-4) + suffix)
    .digest('hex');
  url.search = new URLSearchParams({ telephone, secret, typeId: '3', platform: '1' }).toString();
  await request(url, AbortSignal.timeout(10000));
}

export async function campusLogin(value: string, smsCode: string) {
  const telephone = phone(value);
  if (!/^\d{6}$/.test(smsCode)) throw new BadRequestException('请输入六位趣智校园短信验证码。');
  const form = new URLSearchParams({
    telephone,
    smsCode,
    type: '5',
    phoneSystem: 'android',
    version: '6.5.24',
  });
  return loginAccount('/user/registerAndLogin', telephone, form);
}

export async function campusPasswordLogin(value: string, password: string) {
  const telephone = phone(value);
  if (typeof password !== 'string' || !password.trim() || password.length > 128)
    throw new BadRequestException('请输入趣智校园密码。');
  // Wire format required by the upstream login form. Never persist this value.
  const form = new URLSearchParams({
    version: '1.1.11',
    phoneSystem: 'android',
    telephone,
    password: createHash('md5').update(password, 'utf8').digest('hex').toUpperCase().slice(-10),
    type: '0',
  });
  return loginAccount('/user/login', telephone, form);
}

async function loginAccount(
  path: '/user/login' | '/user/registerAndLogin',
  telephone: string,
  form: URLSearchParams,
) {
  const { data } = await request(endpoint(path), AbortSignal.timeout(10000), form);
  if (!isRow(data) || !isRow(data.userAccount) || (data.telephone && data.telephone !== telephone)) {
    throw new BadGatewayException('趣智校园登录结果缺少匹配的账户信息。');
  }
  return accountConfig({
    projectId: data.userAccount.projectId,
    accountId: data.userAccount.accountId,
    userId: data.userId,
    loginCode: data.loginCode,
    telephone,
    phoneSystem: data.phoneSystem || 'android',
    version: data.version || form.get('version'),
  });
}

// School is optional. Waterprint manages nicknames separately from campus accounts.
export async function fetchCampusSchool(config: ReturnType<typeof accountConfig>) {
  const url = endpoint('/project/info/triple');
  url.search = new URLSearchParams({
    ...config,
    telPhone: config.telephone,
    phoneSystem: 'android',
    version: '6.5.28',
  }).toString();
  try {
    const { data } = await request(url, AbortSignal.timeout(6000), undefined, {
      'Config-Project': config.projectId,
      'Config-Keys':
        'module_list,advertise_type,question_list,service_phone_list,banner_list_app,activity_list_app,aliCard_popup_config',
    });
    if (!isRow(data) || typeof data.projectName !== 'string') return undefined;
    const school = data.projectName.normalize('NFKC').replace(/\s+/gu, ' ').trim();
    if (!school || school.length > 80 || /^(null|undefined|1\d{10})$/i.test(school) || school === config.loginCode)
      return undefined;
    return school;
  } catch {
    // Only the same project can reuse its previously verified name.
    return undefined;
  }
}

export function billMonths(year: number, now = new Date()) {
  const beijing = new Date(now.getTime() + 8 * 3600000);
  const current = beijing.getUTCFullYear();
  if (year !== REPORT_YEAR || year > current) {
    throw new BadRequestException('仅支持同步 2026 年的账单。');
  }
  return Array.from(
    { length: year === current ? beijing.getUTCMonth() + 1 : 12 },
    (_, i) => year + '-' + String(i + 1).padStart(2, '0'),
  );
}

async function readMonth(config: ReturnType<typeof accountConfig>, month: string, signal: AbortSignal) {
  const configured = process.env.QZXY_HISTORY_PATH;
  // An older .env.example pointed to a single-order settlement query.
  const path = !configured || configured === '/order/consumeOrder/result/query' ? billPath : configured;
  const url = endpoint(path);
  url.search = new URLSearchParams({
    ...config,
    month,
    billRequestType: '2',
    telPhone: config.telephone,
  }).toString();
  const rows: unknown[] = [];
  const seen = new Set<string>();
  for (let page = 1; page <= 100; page++) {
    const result = await request(url, signal);
    const data = result.data;
    const meta = isRow(data) ? data : result;
    const batch = Array.isArray(data)
      ? data
      : isRow(data)
        ? (data.list ?? data.records)
        : data === null
          ? []
          : null;
    if (!Array.isArray(batch)) throw new BadGatewayException('无法识别 ' + month + ' 的趣智校园账单格式。');
    const fingerprint = createHash('sha256').update(JSON.stringify(batch)).digest('hex');
    if (seen.has(fingerprint)) throw incomplete();
    seen.add(fingerprint);
    rows.push(...batch);
    const pages = Number(meta.pages ?? meta.totalPages);
    const total = Number(meta.total ?? meta.totalCount ?? meta.totalElements);
    const key = ['pageNum', 'pageNo', 'pageIndex', 'current', 'page', 'number'].find(
      (k) => meta[k] != null && Number.isInteger(Number(meta[k])),
    );
    if (key && url.searchParams.has(key) && Number(meta[key]) !== Number(url.searchParams.get(key)))
      throw incomplete();
    if (
      !(
        pages > page ||
        total > rows.length ||
        meta.hasNext === true ||
        meta.hasMore === true ||
        meta.last === false
      )
    ) {
      return rows;
    }
    if (!batch.length || !key) throw incomplete();
    url.searchParams.set(key, String(Number(meta[key]) + 1));
    const size = meta.pageSize != null ? 'pageSize' : 'size';
    if (Number(meta[size]) > 0) url.searchParams.set(size, String(meta[size]));
  }
  throw incomplete();
}

export async function fetchHistory(input: unknown, year: number) {
  const config = accountConfig(input);
  const months = billMonths(year);
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]);
  const load = (month: string) => readMonth(config, month, signal);
  try {
    // Check one month before scheduling more requests with the same session.
    const rows = await load(months[0]);
    for (let i = 1; i < months.length; i += 3) {
      const group = await Promise.all(months.slice(i, i + 3).map(load));
      rows.push(...group.flat());
    }
    return rows;
  } finally {
    controller.abort();
  }
}
