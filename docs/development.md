# 开发与部署

[返回项目首页](../README.md) · [报告使用指南](guide.md)

使用 Node.js 22.13 或更高版本和 npm。以下命令均在仓库根目录运行。

## 项目结构

```text
frontend/       Vue 3 报告叙事页、手机号登录、同步、广场
backend/        NestJS Fastify API
backend/prisma/ PostgreSQL 数据模型
docker-compose.yml
tools/          合成数据测试、社区集成测试与账单字段覆盖率检查
```

## 本地启动

1. 安装依赖

```bash
npm ci
```

2. 启动 PostgreSQL

```bash
docker compose up -d postgres
```

3. 配置后端环境变量

将 `backend/.env.example` 复制为 `backend/.env`，配置 PostgreSQL 地址和随机的 `JWT_SECRET`。短信登录需服务端设置接入方提供的 `QZXY_SMS_SUFFIX`，未设置时仍可用密码登录。测试使用模拟服务，无需真实账号。

```bash
npm run db:generate
npm run db:push
npx prisma db execute --schema backend/prisma/schema.prisma --file backend/prisma/one-public-report.sql
```

以上 `db:push` 适用于空库。升级已有数据库前先备份。按现有表结构依次执行缺少的步骤，已应用的脚本不要重复运行。

- 还没有留言表时，运行 `npx prisma db execute --schema backend/prisma/schema.prisma --file backend/prisma/community.sql`。
- 已有留言表、尚未增加学校归属和签名字段时，运行 `npx prisma db execute --schema backend/prisma/schema.prisma --file backend/prisma/schools.sql`。未能确认学校的历史内容不会进入任何学校的社区。
- 运行 `npx prisma db execute --schema backend/prisma/schema.prisma --file backend/prisma/links.sql`，添加私享链接的可见范围。
- 运行 `npx prisma db execute --schema backend/prisma/schema.prisma --file backend/prisma/one-public-report.sql`。每个账号保留最新一份公开报告，较早的公开报告转为私密，旧链接失效。脚本同时创建 PostgreSQL 部分唯一索引，限制每个账号最多一份公开报告。
- 运行 `npm run db:generate`，重新构建并启动服务。

4. 启动前后端

```bash
npm run dev
```

前端地址是 `http://localhost:5173`，API 地址是 `http://localhost:4173/api`。

## 登录

打开[趣智校园登录](http://localhost:5173/#login)，可选择密码或短信登录。密码登录由后端通过 HTTPS 调用趣智校园验证。密码不写入本地存储、数据库、日志或令牌。每个手机号 5 分钟最多发起 5 次密码登录或密码同步验证。短信登录输入六位后自动提交，验证新号码可能注册账号。协议框默认未勾选。登录后优先恢复已保存的账单。

同一手机号两次发送需间隔 60 秒，登录和同步共用冷却时间。服务端最多接受 5 次校验，超过 5 分钟需重新获取。验证码不会显示在页面提示或控制台里。部署时请设置独立的随机 `JWT_SECRET` 并使用 HTTPS。

## 趣智校园同步

点击报告左下角的「更新数据」或打开[同步入口](http://localhost:5173/#sync)。已登录的用户无需退出。个人资料显示脱敏手机号和已识别的学校，逐笔记录可在报告的「全年账单」中查看。

在「个人资料」中编辑昵称和签名，点击「保存资料」。昵称留空时使用手机号前三位、四个星号和后四位组成的默认昵称。再次同步保留自定义资料。公开昵称、分享摘要和海报不会显示完整手机号。

同步时识别明确的毫秒、秒、分钟、时分秒文本和同一订单内成对的开关水时间。仅有扣款时间时，保留消费时刻，时长标为缺失。再次同步按账号、项目和订单编号补齐缺失时长，保留已有时长和实付金额。

- **本次登录**　验证通过后，水迹服务器在内存中保留趣智授权，最多 5 分钟。经你同意后，本次登录可直接用于一次账单查询。超过时限、服务器重启或授权已用过时，使用密码或短信重新验证。

如需重新验证，可选密码，或点击「发送趣智短信」，输入六位验证码后自动同步。同步接口每次只接受登录授权、密码、短信验证中的一种。

后端按北京时间请求 `GET https://v3-api.china-qzxy.cn/order/query/account/bill/list`，月份格式为 `YYYY-MM`，`billRequestType=2`。只查询 2026 年已开始的月份。短信申请和同步请求均需提交 `year: 2026` 和 `consent: true`，缺少确认时不会请求上游。旧配置里的单笔订单结算路径会自动切换到月账单接口。

账单支持 `data` 数组、`data.list` 和 `data.records`，读取嵌套的 `consumeBillDTO`。金额 `consumeMoney` 以元为单位，支持三位小数。水量支持升、毫升、立方米。时长 `usageDurationMillis` 按毫秒换算。`errorCode=8` 表示需要重新授权。查询中途失败时，本次记录不会写入数据库。

账单查询成功后，服务端从 `GET /project/info/triple` 读取 `projectName`，不请求姓名。校名查询失败时，仅在项目编号相同的情况下沿用此前校名。账单按账号和校园项目去重、读取，切换项目会清除原单价。旧版订单在升级后首次成功同步时补充项目归属，无法确认归属的旧订单留在数据库中，报告以重新取得的账单为准。

同步结果按订单去重后保存到后端连接的 PostgreSQL。短信验证码和趣智校园登录凭据不写入数据库或报告。授权参数由后端通过 HTTPS 发给趣智校园，请避免在代理和监控中记录上游查询字符串。公开报告需单独确认。分享链接和校园广场只展示 2026 年的报告，原有历史数据保留在数据库中。

## API

前 3 个登录接口均需提交 `phone`、`provider: "qzxy"` 和 `consent: true`。服务端在调用趣智校园之前校验授权。

- `POST /api/auth/request-code` 发送手机号验证码
- `POST /api/auth/password` 使用趣智校园手机号和密码登录
- `POST /api/auth/verify-code` 验证验证码并返回 JWT
- `GET /api/auth/me` 获取当前用户
- `PATCH /api/auth/profile` 提交 `nickname` 和可选的 `signature`。省略签名会保留原值，传空字符串可清除
- `POST /api/sync/qzxy/code` 向当前水迹账户的手机号申请趣智校园短信
- `POST /api/sync/qzxy` 同步本人 2026 年趣智校园月账单和学校
- `PATCH /api/sync/qzxy/price` 以 `{"price":0.03}` 设置每升单价，或以 `{"price":null}` 恢复参考价，无需再次同步
- `GET /api/sync/qzxy/saved` 恢复当前用户已保存的资料、水价和 2026 年账单，返回可用的登录授权剩余秒数，不请求趣智校园
- `PUT /api/auth/avatar` 接收 JSON 中的 Base64 字段 `image`，`DELETE` 恢复默认头像，`GET /api/auth/avatar/:key` 返回 WebP
- `POST /api/reports` 提交 `year` 和可选 `flow`，以服务端账单生成私密报告
- `POST /api/reports/:id/publish` 发布或更新本校公开报告，响应中的 `id` 指向最终公开的卡片，`updated` 表示是否沿用原卡片
- `POST /api/reports/links` 生成一份仅持链接可读的摘要
- `POST /api/reports/links/revoke` 撤回本账号本年度全部私享链接
- `GET /api/reports/:id` 按分享链接读取私享或已公开的摘要
- `GET /api/community/rankings` 获取本校排名数据和签名
- `GET /api/community` 读取本校公开报告列表
- `POST /api/reports/:id/withdraw` 撤回本人的公开报告
- `POST / DELETE /api/community/:id/like` 点赞或取消点赞
- `GET /api/community/events` 订阅留言更新通知
- `GET /api/community/messages` 按 `reportId`、`cursor`、`limit` 和 `scope` 查询，范围可选 `all`、`mine`、`review`
- `POST /api/community/messages` 提交 `text` 和可选 `reportId`
- `DELETE /api/community/messages/:id` 删除本人留言或由管理员处理
- `POST / DELETE /api/community/messages/:id/like` 点赞留言或取消
- `POST / DELETE /api/community/messages/:id/flag` 举报留言或由管理员清除举报

## 构建检查

`npm test` 使用合成数据，覆盖报告、隐私、人格、排名和同步。执行 `npm run build` 完成前后端构建。为 `npm run test:community` 提供测试用 PostgreSQL 的 `DATABASE_URL`，账户需要创建 schema 的权限。脚本使用随机隔离 schema 和本机模拟校园服务，验证同校互动、跨校隔离、换校重号、校名缺失、水价调整、签名、头像、举报、点赞和报告撤回，结束后清理测试 schema。

## 部署

- 在 `backend/.env` 设置 PostgreSQL 连接、随机 `JWT_SECRET`，以及用英文逗号分隔的 `COMMUNITY_MODERATORS` 水迹用户 ID。登录后可从 `GET /api/auth/me` 获取自己的 ID。未设置管理员时，举报会入库等待处理。开发时密钥留空会在每次启动时随机生成，旧登录会过期。生产环境设置 `NODE_ENV=production`，要求密钥至少 32 个字符。
- 在 `frontend/.env.local` 设置 `VITE_GITHUB_URL` 为完整的 GitHub 仓库地址，重新构建后从右上角 GitHub 卡片进入。地址留空时指向本仓库。前端环境变量会进入公开构建产物。
- 使用 HTTPS，只对外提供 `frontend/dist` 与反向代理后的 `/api`。单独为 `/api/community/events` 关闭代理缓冲，读取超时大于 22 秒。默认同源，跨域时在后端设置精确的 `WEB_ORIGIN`。登录授权、短信限频、实时通知保存在单个服务进程中，多实例运行需要共享这些状态。
- 上线前确认校园数据接入和公开范围，配置管理员、备份与恢复、访问限流，按预计并发压测。数据库、环境文件、测试截图、抓包和本机工具输出不应随源码发布。

本地开发时从 localhost 打开，二维码优先使用 Vite 的无线局域网地址。手机需要能访问电脑的 5173 端口。部署时默认使用当前站点，可通过前端环境变量 `VITE_PUBLIC_URL` 指定公开站点的根地址。服务器需将 `/report/:id` 回退至前端入口，并将 `/api` 转给后端。

## 视觉设计与字体

首页、登录窗口、同步协议和海报使用同一枚[水纹标志](../frontend/public/art/waterprint.svg)。页面和海报的中文标题与正文使用[资源圆体](https://github.com/CyanoHao/Resource-Han-Rounded/releases/tag/v0.990)，标题用粗体，正文用中等字重。数字和西文使用 Manrope。页面所需的 WOFF2 子集及 OFL 许可保存在 [frontend/public/fonts](../frontend/public/fonts)，昵称和签名输入框、热水榜签名使用系统中文字体，避免用户输入的汉字混用不同字重。

蓝白界面参考 [Dala](https://styles.refero.design/style/e5f5f8cf-e68d-4ed1-bbf5-6b67569af648) 的粒子动效和 [Hallmark](https://www.usehallmark.com/) 的分屏交互。流动背景参考 [Monopo Saigon](https://styles.refero.design/style/3e52dd36-6ab1-48c6-bc40-47ef6d33abc2) 的折射光影。粒子、水波和流动背景由 Canvas 和 WebGL 渲染。浏览器不支持 WebGL 时，首页使用水面贴图和 CSS 动画。
