# 接口说明

[项目首页](../README.md) · [使用指南](guide.md) · [系统设计](architecture.md) · [开发部署](development.md)

本地服务地址为 `http://localhost:4173/api`。下表路径都相对于 `/api`，请求体使用 JSON。除三个登录接口、按地址读取头像、按 ID 读取可分享摘要外，请求需携带 `Authorization: Bearer <token>`。令牌由密码登录或短信验证成功后返回。

## 登录与资料

三个登录接口都要求 `phone`、`provider: "qzxy"` 和 `consent: true`。服务端在调用趣智校园前检查授权。

| 方法 | 路径 | 参数与结果 |
| --- | --- | --- |
| POST | `/auth/request-code` | 发送登录短信，返回有效期和冷却时间 |
| POST | `/auth/verify-code` | 增加六位字符串 `code`，验证成功返回用户和 JWT |
| POST | `/auth/password` | 增加 `password`，验证成功返回用户和 JWT |
| GET | `/auth/me` | 读取当前用户 |
| PATCH | `/auth/profile` | 提交 `nickname` 和可选 `signature`。昵称最多 24 字，签名最多 60 字。省略签名保留原值，空字符串清除签名 |
| PUT | `/auth/avatar` | 提交经浏览器裁剪后的 Base64 字段 `image`，服务端重新编码为 WebP |
| DELETE | `/auth/avatar` | 恢复默认头像 |
| GET | `/auth/avatar/:key` | 通过有效地址读取头像。更换后旧地址失效，浏览器缓存最长 5 分钟 |

## 账单同步

| 方法 | 路径 | 参数与结果 |
| --- | --- | --- |
| GET | `/sync/qzxy/saved` | 返回当前用户资料、学校、水价、已保存的 2026 年账单和登录授权剩余秒数，无需访问上游 |
| POST | `/sync/qzxy/code` | 向当前账号申请同步短信，提交 `year: 2026` 和 `consent: true` |
| POST | `/sync/qzxy` | 提交 `year: 2026` 和 `consent: true`，并从 `useLogin: true`、`smsCode`、`password` 中选择一种验证方式 |
| PATCH | `/sync/qzxy/price` | 适用学校用 `{"price":0.03}` 设置每升单价，或用 `{"price":null}` 恢复参考价，无需重新同步 |

## 报告与分享

创建报告时提交 `year: 2026` 和可选的 `flow`。服务端按本人已同步的账单计算摘要，拒绝客户端提交的 `summary`。

| 方法 | 路径 | 参数与结果 |
| --- | --- | --- |
| POST | `/reports` | 创建私密草稿，返回 `id` |
| POST | `/reports/:id/publish` | 以本人的草稿发布或更新本校卡片。返回最终公开报告的 `id` 和是否沿用原卡片的 `updated` |
| POST | `/reports/:id/withdraw` | 撤回本人的公开报告 |
| POST | `/reports/links` | 创建一份私享摘要，返回链接使用的 `id` |
| POST | `/reports/links/revoke` | 将本账号本年度的私享摘要转为私密。该接口只允许本人调用 |
| GET | `/reports/:id` | 按 ID 读取私享或公开摘要。私密草稿不可读 |

创建和更新公开报告时，前端先调用 `POST /reports`，再用草稿 ID 请求发布。更新成功后应使用发布响应里的 ID 构建 `/report/:id`，因为原卡片 ID 可能与新草稿 ID 不同。

## 校园广场

服务端从当前账号读取学校。评论需要传入可见的本校报告 ID，独立新年期许省略 `reportId`。

| 方法 | 路径 | 参数与结果 |
| --- | --- | --- |
| GET | `/community` | 默认按发布时间倒序。支持 `mine=1`、`sort=popular`、`cursor`、`limit`，默认 12 条 |
| GET | `/community/rankings` | 获取本校排名数据和签名 |
| POST / DELETE | `/community/:id/like` | 点赞报告或取消点赞 |
| GET | `/community/events` | 通过 SSE 接收本校留言更新通知 |
| GET | `/community/messages` | 支持 `reportId`、`cursor`、`limit` 和 `scope`。范围可选 `all`、`mine`、`review`，默认 20 条 |
| POST | `/community/messages` | 提交 1 至 160 字的 `text` 和可选 `reportId` |
| DELETE | `/community/messages/:id` | 删除本人留言或由管理员处理 |
| POST / DELETE | `/community/messages/:id/like` | 点赞留言或取消点赞 |
| POST / DELETE | `/community/messages/:id/flag` | 举报留言或由管理员清除举报 |

报告和留言的单次查询上限均为 100 条。管理员配置和 SSE 反向代理要求见[部署](development.md#部署)。
