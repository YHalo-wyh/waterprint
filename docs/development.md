# 开发与部署

[项目首页](../README.md) · [使用指南](guide.md) · [系统设计](architecture.md) · [接口说明](api.md)

使用 Node.js 22.13 或更高版本和 npm。以下命令都在仓库根目录运行。前端和后端共用根目录的 npm workspaces 与锁文件。

## 只运行示例

```bash
npm ci
npm run dev:web
```

打开 [http://localhost:5173/?demo=1](http://localhost:5173/?demo=1)。浏览示例无需数据库、短信配置或校园账号。

## 本地启动

### 安装依赖与启动数据库

```bash
npm ci
docker compose up -d postgres
```

已有 PostgreSQL 实例时可以直接配置连接。复制 [backend/.env.example](../backend/.env.example) 为 `backend/.env`，设置 `DATABASE_URL` 和随机的 `JWT_SECRET`。启用短信登录还需在后端配置接入方提供的 `QZXY_SMS_SUFFIX`。缺少该配置时仍可使用密码登录。

### 初始化空库

```bash
npm run db:generate
npm run db:push
npx prisma db execute --schema backend/prisma/schema.prisma --file backend/prisma/one-public-report.sql
```

最后一条命令创建限制公开报告数量的部分唯一索引。已有业务数据时请按[升级已有数据库](#升级已有数据库)操作。

### 启动服务

```bash
npm run dev
```

前端运行在 [http://localhost:5173](http://localhost:5173)，Vite 将 `/api` 转发给 `http://localhost:4173`。可用 `npm run dev:web` 与 `npm run dev:api` 分别启动。接口参数见[接口说明](api.md)。

## 升级已有数据库

升级已有数据库前先备份。按现有表结构依次执行缺少的步骤，已应用的脚本不要重复运行。

- 还没有留言表时，运行 `npx prisma db execute --schema backend/prisma/schema.prisma --file backend/prisma/community.sql`。
- 已有留言表、尚未增加学校归属和签名字段时，运行 `npx prisma db execute --schema backend/prisma/schema.prisma --file backend/prisma/schools.sql`。未能确认学校的历史内容不会进入任何学校的社区。
- 运行 `npx prisma db execute --schema backend/prisma/schema.prisma --file backend/prisma/links.sql`，添加私享链接的可见范围。
- 运行 `npx prisma db execute --schema backend/prisma/schema.prisma --file backend/prisma/one-public-report.sql`。每个账号保留最新一份公开报告，较早的公开报告转为私密，旧链接失效。脚本同时创建 PostgreSQL 部分唯一索引，限制每个账号最多一份公开报告。
- 运行 `npm run db:generate`，重新构建并启动服务。

## 构建检查

| 命令 | 用途 | 需要的环境 |
| --- | --- | --- |
| `npm test` | 验证统计、隐私、人格、排名和同步 | 使用合成数据 |
| `npm run build` | 执行前端类型检查、Vite 和 NestJS 构建 | 输出到 `frontend/dist` 和 `backend/dist` |
| `npm run test:community` | 验证同校互动、跨校隔离、换校重号、校名缺失、水价、签名、头像、举报、点赞和报告撤回 | 测试用 PostgreSQL，连接账号需有创建 schema 的权限 |
| `npm run test:qzxy` | 手动检查真实接口返回字段的覆盖率 | 会访问校园服务，需要本机已授权的配置，日常测试无需运行 |

[自动化测试](../tests/)和[手动检查脚本](../scripts/)分开存放。社区测试会构建后端、创建随机隔离的 schema，并启动本机模拟校园服务，结束后清理测试 schema。数据库地址来自 `DATABASE_URL`，也可由 `backend/.env` 提供。

## 登录

打开[趣智校园登录](http://localhost:5173/#login)，可选择密码或短信登录。密码登录由后端通过 HTTPS 调用趣智校园验证。密码不写入本地存储、数据库、日志或令牌。每个手机号 5 分钟最多发起 5 次密码登录或密码同步验证。短信登录输入六位后自动提交，验证新号码可能注册账号。协议框默认未勾选。登录后优先恢复已保存的账单。

同一手机号两次发送需间隔 60 秒，登录和同步共用冷却时间。服务端最多接受 5 次校验，超过 5 分钟需重新获取。验证码不会显示在页面提示或控制台里。部署时请设置独立的随机 `JWT_SECRET` 并使用 HTTPS。

## 趣智校园同步

点击报告左下角的「更新数据」或打开[同步入口](http://localhost:5173/#sync)。已登录的用户无需退出。个人资料显示脱敏手机号和已识别的学校，逐笔记录可在报告的「全年账单」中查看。

在「个人资料」中编辑昵称和签名，点击「保存资料」。昵称留空时使用手机号前三位、四个星号和后四位组成的默认昵称。再次同步保留自定义资料。公开昵称、分享摘要和海报不会显示完整手机号。

同步时识别明确的毫秒、秒、分钟、时分秒文本和同一订单内成对的开关水时间。仅有扣款时间时，保留消费时刻，时长标为缺失。再次同步按账号、项目和订单编号补齐缺失时长，保留已有时长和实付金额。

登录后，服务端在内存中保留一次性授权，最长 5 分钟。授权超时、已用过或服务已重启时，需用密码或短信重新验证。同步请求每次只接受一种验证方式。

后端按北京时间请求 `GET https://v3-api.china-qzxy.cn/order/query/account/bill/list`，月份格式为 `YYYY-MM`，`billRequestType=2`。只查询 2026 年已开始的月份。短信申请和同步请求均需提交 `year: 2026` 和 `consent: true`，缺少确认时不会请求上游。旧配置里的单笔订单结算路径会自动切换到月账单接口。

账单支持 `data` 数组、`data.list` 和 `data.records`，读取嵌套的 `consumeBillDTO`。金额 `consumeMoney` 以元为单位，支持三位小数。水量支持升、毫升、立方米。时长 `usageDurationMillis` 按毫秒换算。`errorCode=8` 表示需要重新授权。查询中途失败时，本次记录不会写入数据库。

账单查询成功后，服务端从 `GET /project/info/triple` 读取 `projectName`，不请求姓名。校名查询失败时，仅在项目编号相同的情况下沿用此前校名。账单按账号和校园项目去重、读取，切换项目会清除原单价。旧版订单在升级后首次成功同步时补充项目归属，无法确认归属的旧订单留在数据库中，报告以重新取得的账单为准。

同步结果按订单去重后保存到后端连接的 PostgreSQL。短信验证码和趣智校园登录凭据不写入数据库或报告。授权参数由后端通过 HTTPS 发给趣智校园，请避免在代理和监控中记录上游查询字符串。公开报告需单独确认。分享链接和校园广场只展示 2026 年的报告，原有历史数据保留在数据库中。

## 部署

- 在 `backend/.env` 设置 PostgreSQL 连接、随机 `JWT_SECRET`，以及用英文逗号分隔的 `COMMUNITY_MODERATORS` 水迹用户 ID。登录后可从 `GET /api/auth/me` 获取自己的 ID。未设置管理员时，举报会入库等待处理。开发时密钥留空会在每次启动时随机生成，旧登录会过期。生产环境设置 `NODE_ENV=production`，要求密钥至少 32 个字符。
- 在 `frontend/.env.local` 设置 `VITE_GITHUB_URL` 为完整的 GitHub 仓库地址，重新构建后从右上角 GitHub 卡片进入。地址留空时指向本仓库。前端环境变量会进入公开构建产物。
- 使用 HTTPS，只对外提供 `frontend/dist` 与反向代理后的 `/api`。单独为 `/api/community/events` 关闭代理缓冲，读取超时大于 22 秒。默认同源，跨域时在后端设置精确的 `WEB_ORIGIN`。登录授权、短信限频、实时通知保存在单个服务进程中，多实例运行需要共享这些状态。
- 上线前确认校园数据接入和公开范围，配置管理员、备份与恢复、访问限流，按预计并发压测。数据库、环境文件、测试截图、抓包和本机工具输出不应随源码发布。

本地开发时从 localhost 打开，二维码优先使用 Vite 的无线局域网地址。手机需要能访问电脑的 5173 端口。部署时默认使用当前站点，可通过前端环境变量 `VITE_PUBLIC_URL` 指定公开站点的根地址。服务器需将 `/report/:id` 回退至前端入口，并将 `/api` 转给后端。

完成生产构建并配置环境变量后，用 `npm start` 启动后端。前端由静态服务器提供，部署后分别检查示例直达、分享页刷新与广场留言通知。
