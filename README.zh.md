# 用量统计 0.2.12（简短说明）

[English](README.md) · [中文](README.zh.md)

**DSH Web 端的模型用量统计插件。** 侧栏「用量统计」打开独立统计页：**总计 / 月 / 周 / 日**
四档窗口、多模型 Token 趋势折线图（每页 24 个时间桶、悬停与点击固定、分组精确值、K/M/B/T
简写）、图表底部的日/周历史行，以及一个**唯一动作是显式「检查」**、只走用户手动添加来源的
更新弹窗。插件只统计启用之后的调用，**不记录对话内容、不记录凭据**。

## 快速开始 —— 下载哪个文件、怎么校验、怎么装

**发布状态：暂无预编译包（no prebuilt package yet）。** `v0.2.12` 尚未打 tag、也还没有
GitHub Release，**Releases 里现在没有任何文件可下**；请先用下面的源码构建出同一个 tarball。
`v0.2.12` 发布后要看的是这三个名字：

| 文件 | 是什么 |
|---|---|
| `local-dsh-model-usage-0.2.12.tgz` | **DSH 可安装包**，附在 `v0.2.12` **Release** 上 |
| `SHA256SUMS.txt` | 同一个 Release 里的校验清单 |
| Source code（tar.gz / zip） | **不是安装包**，只是 GitHub 对 tag 自动生成的源码归档 |

> **只有 Release 附带的 `.tgz` 是 DSH 可安装包；GitHub 自动生成的 Source code 压缩包不是。**
> 它们没有 `files` 白名单核对、不附 `SHA256SUMS.txt`、也没有构建好的 `dist/`，DSH 无法把它当
> bundle 加载。

**1. 从源码构建安装包** —— 需要 Node.js 22.18 及以上（本次构建与验证用的是 node
`v24.22.3` + npm `11.19.1`），以及能列出/解压 gzip tar 的 `tar`。**不需要** `npm install`，
没有 lockfile，也不需要批准任何构建脚本：

```sh
npm run build        # 门禁校验源码，产出 dist/
npm run test:all     # host 单测 + client 检查 + 集成测试
npm run pack:local   # -> ./artifacts/v0.2.12/local-dsh-model-usage-0.2.12.tgz + SHA256SUMS.txt
```

**2. 校验** —— 在同时放着这两个文件的目录里执行。清单里是「64 位摘要 + 两个空格 + 纯文件名」，
所以把这一对文件一起搬走也仍然校验得通：

```sh
sha256sum -c SHA256SUMS.txt
# 期望输出：local-dsh-model-usage-0.2.12.tgz: OK
```

**3. 安装** —— 只走官方路径：GUI 的 **Plugins → Add plugin**（选 tarball / 本地路径），或命令行：

```sh
dsh plugin --profile <名称> add ./artifacts/v0.2.12/local-dsh-model-usage-0.2.12.tgz
```

升级的官方口径是**先 remove 旧版、再 add 新 tarball**；对已选中的 bundle 重复安装会以
`already-installed` 失败且不改任何东西。回滚就是同一条官方路径换回上一个 tarball。
**不要从 `main` 分支或 `github:` 源码安装**：那样装到什么取决于当天的提交。本仓库里没有任何
东西会安装、启用、停用、重启或替换正在运行的服务。

- **适用 DSH：** `>=0.2.2-0 <0.3.0`（`engines.dsh`，安装与启动都会校验）。本机对照的是
  DSH `0.2.2-rc.3`，且只做了静态与离线检查。
- **验证了什么 / 没验证什么：** 构建门禁与离线测试套件在干净 clone 上可复现；**真实浏览器渲染、
  真装进真实 profile、更新弹窗在 DSH 里的实际行为都未验证** —— 见「验证了什么，没验证什么」与
  「兼容性」。
- **源码仓库：** `https://github.com/Kliog/dsh-model-usage`（公开，`main` =
  `3f3e6d4612ac6964c8e96fcfd74feb91e266719d`）。尚未打 tag，也没有任何 Release。
- **许可：** MIT，见 [LICENSE](LICENSE)。第三方与运行时归属事项（含两项仍待确认）见
  [docs/THIRD-PARTY.md](docs/THIRD-PARTY.md)。

## 这一版是什么

**0.2.12 是打包发布，装的代码就是 0.2.11 的契约。** host 与 client 相对 0.2.11 一字未改：
下文每一条路由、拒绝码、信任闸门与弹窗都是 0.2.12 的实际行为。发这一版只为让这份公开源码有
一个自己的可安装产物、双语下载入口和 CI。**`0.2.11` 这个号被刻意跳过** —— 它是在维护者的
私有树里构建的、从未公开发布，而且与这份公开源码内容不同，因此绝不重建、不再发布、也不替换。
见 [docs/HISTORY.md](docs/HISTORY.md) 与 [docs/UPGRADE.md](docs/UPGRADE.md)。



DSH Web 原生「用量统计」插件 0.2.11：保留侧栏入口「用量统计」、主列统计页的**总计 / 月 / 周 / 日**四档、多模型 Token 趋势折线图（每页 24 个时间桶、默认最新页）、K/M/B/T 简写、0.2.1 的图表交互（悬停/聚焦高亮、三位逗号分组精确值、点击固定、Esc 取消、透明热区）、0.2.2 的「更新（本地）」、0.2.4 的图表底部日/周历史行，以及 0.2.5 的居中铺满与纵向滚动。**0.2.10 把更新弹窗的来源区客户端化**：单个折叠地址输入框升级为独立的「更新来源与自定义路径」来源管理弹窗（source-manager modal，多条持久地址行、每行右端各自一个「删除」），较新归档的确认与较早归档的回滚各自成为独立子弹窗，主列表保持挂载并保住滚动位置。**0.2.11 在这个基础上把「检查」变成唯一动作、把所有来源变成显式**：主弹窗页脚只有两个按钮（来源按钮 + 最右的单个「检查」），0.2.10 的「检查最新本地版本」与「重新读取版本列表」连同 DOM 标记与词条一并删除；弹窗打开时列表为空、无来源时「检查」禁用，检查只走用户手动添加的行——**连本已存在的本机归档目录也必须自己添加进去**，`metadata` 返回的允许根目录只作为「添加此目录」建议按钮出现。Host 随之内收三条发现接口（见下一节），统计接口与远程边界一字未动；预览的 body 与身份校验不变，但它愿意打开的路径在这份公开源码里被收窄（见「预览路径边界」），远程源仍然默认关闭。**0.2.8 只改图表时间粒度**：「总计」窗口新增可选的月/周/日粒度开关（默认仍是自然月，周＝周一起始的周一至周日 7 个自然日），「月」窗口自己的折线从逐日改为月内四段 **1–7、8–14、15–21、22 至月末**（新单位 `timeline.unit: 'month-segment'`），第四段按当月长度收尾于月末、止于次月 1 日本地零点，因此**不会把同一天算进相邻两段、末尾也不会重叠**；每页仍固定 24 个时间桶，图表下方表格始终按**完整周期**汇总，与粒度、图表页码无关。**0.2.7 只做一件事**（0.2.9 全量保留）：把「更新（本地）」升级成本地更新源弹窗——再加一条需登录的只读接口 `GET /api/dsh-model-usage/local-update/versions`，列出本机目录里**全部**已通过校验的归档，弹窗逐行给出「可更新 / 当前 / 较旧」状态标签，把自定义路径控件折叠起来，默认来源就是本机目录；原有预览校验与显式确认一步不少，**打开版本列表本身从不安装任何东西**。

## 0.2.11：一个页脚「检查」+ 全部来源显式 + Host 的 `dir` 必填

**0.2.11 不是纯客户端发布。** 统计接口与两条远程接口保持 0.2.10 的原样，`local-update/preview` 的 body 与归档身份校验也保持不变（但在这份公开源码里它**愿意打开的路径**被收窄，见下面「预览路径边界」），三条发现接口改为只接受显式输入：

- `GET /api/dsh-model-usage/local-update/versions` 的 **`dir` 变为必填**：不带参数一律 `400 dir-required`，**在读文件系统之前**就拒绝；不在允许列表内的目录 `403 dir-not-allowed`，**在 stat 之前**就判掉。目录只能在 Host 已配置的根里选（`localUpdateArtifactRoot` → `DSH_MODEL_USAGE_ARTIFACT_ROOT` → 派生工作区根），**不能被请求扩大**，因此这条路由不会被用来浏览主机文件系统。扫描仍是一层深度、只读、限行数、零网络，回答保留 0.2.7 的键并新增 `latest` 与 `reason`。
- 新增**只读不扫描**的 `GET /api/dsh-model-usage/local-update/metadata`，回答 `{package, currentVersion, discovery:"explicit", localUpdateCheck, allowedRoots:[{path, origin}]}`，**不读任何目录、不列任何文件**；其 `allowedRoots` 只作为来源管理弹窗里显式的「添加此目录」建议按钮存在，只有用户点了才写入列表。
- `GET /api/dsh-model-usage/local-update/latest` **退役**，任意方法一律 `410`；客户端源码里连路由字符串与 `LATEST_ENDPOINT` 都不再存在——它正是最后一个隐式本机来源。

客户端方面：

- **只有一个「检查」。** 页脚只有两个按钮：「更新来源与自定义路径」与最右的「检查」；来源管理弹窗内没有检查按钮。0.2.10 的「检查最新本地版本」与「重新读取版本列表」连同 `data-dshmu-latest-action`、`data-dshmu-versions-action`、`.dshmu-update-latest*`、`.dshmu-update-versions-reload` 标记与词条一并删除，说明段落一并删除（主弹窗改为声明 `data-dshmu-dialog-explanatory="false"`，且不再挂 `aria-describedby`）。
- **绝不隐式。** 弹窗打开时列表为空，显示 `p.dshmu-update-empty[data-dshmu-update-empty="no-sources"]` 与添加来源提示，唯一的「检查」带 `data-dshmu-check-enabled="false"` 并禁用。检查**只**走用户手动添加的行；**本已存在的本机归档目录也必须用户自己加成一行**。没有默认路径、没有自动播种，打开/刷新/storage 事件/翻阅页面都不发版本或预览请求。
- **三种显式来源。** `dir`（本机绝对目录 → `versions?dir=`）、`archive`（本机绝对 `.tgz` 路径 → 不变的预览路由，且只限 `v<semver>/local-dsh-model-usage-<同 semver>.tgz` 这一严格布局；`.tar.gz` 拼写不在其中）、`remote`（`https` 归档地址 → 不变的远程预览路由）。地址仍存在同一个有界键 `dshmu.update.sources.v1`（≤20 条、读出再校验、凭据 / `?query` / `#fragment` 拒绝且永不落盘）；编辑或删除某行只丢弃该来源合并进来的结果行（`data-dshmu-source-value`）。
- **安全边界不变且可被证明。** 无新增模块导入、无子进程、无新增出站调用点、无未鉴权路由；远程预览仍默认关闭（`remoteUpdateEnabled`）；versions / preview / metadata 三条本机接口零网络、零安装；较早归档绝不直接安装，只指向官方先卸载再安装的回滚；安装仍需独立「确认本地更新」弹窗与显式「确认更新」。

## 0.2.10：独立来源管理弹窗 + 手动「检查」+ 分层子弹窗（当时是纯客户端）

0.2.10 是同一个包、同一行，而且是**纯客户端**发布：当时的 host 源就是 0.2.9 的 host 换个版本戳，路由、鉴权围栏、校验顺序、大小/超时/重定向上限、暂存与 SHA256 比对、「读取不安装」全部一字未动；0.2.10 的 `scripts/build.mjs` 会把两份 host 源剥掉注释后逐行比对，真改动就拒绝构建（0.2.11 换成上文的 HOST 面形状闸门）。

- **地址从输入框变成被管理的一行行。** 主弹窗页脚第一个按钮「更新来源与自定义路径」打开独立的**来源管理弹窗**（`role=dialog`、`aria-modal`），里面**每条已保存地址占一行**，每行右端**各有一个「删除」按钮**，下方是一个紧凑输入框加「添加」；「完成」关闭它，Esc 回到更新弹窗。
- **一个有界的浏览器键，且不放机密。** 地址持久化在 `localStorage` 的 `dshmu.update.sources.v1`（`{version:1, items:[…]}`，**最多 20 条**；宿主机归档路径 ≤4096 字符、`https` 归档 URL ≤2048 字符）。写入前校验、读出后再校验一次：含 `user:pass@` 凭据、`?query`、`#fragment`、空白或控制字符、非 `https`，或既不是宿主机绝对目录、也不是以 `.tgz` 结尾的宿主机归档路径、也不是 `https` 归档链接的，一律拒绝并计数、**绝不落盘**；这份清单也从不写进插件目录、profile、账本或 `$DSH_HOME`。
- **添加、打开、删除零网络请求。** 这三个动作只动内存与 `localStorage`（0.2.11 同样保证新增、编辑、删除、关闭四个动作零网络）。
- **「检查」是主弹窗页脚的最后一个（最右）按钮，紧挨来源按钮，而且只可能由人手点。** 一次检查先走当前默认路径（0.2.11 已取消该隐式候选），再按行序走已保存且可识别的地址：**最多 20 个候选、同时只有一笔在途、关窗或开启新一次检查会丢弃迟到结果、不自动重试、绝不自动安装**，并且只用**既有**路由与**既有**响应字段（`GET local-update/versions`、`POST local-update/preview`、`POST remote-update/preview`；只读 `GET remote-update/status` 仍留在 Host 上，客户端不调用、也不轮询）。
- **只有校验通过的结果才合并，失败绝不掩盖成功。** 一行进入列表必须靠 Host 权威的 `name`/`version`/`spec`；按这三元组去重，显示上限 **200 行**，非法条目只计数不进 DOM；来源以属性与该行的说明句呈现（`data-dshmu-origin` / `data-dshmu-install-channel`＝`listing|local|remote`），没有额外的「暂存徽标」。逐条报告受限失败码，末尾给出 `检查完成：成功 N 条，失败 M 条，忽略 K 条`。
- **确认与回滚各自成子弹窗，列表不再跳。** *较新*行打开「确认本地更新」（「确认更新」/「返回」），只有显式「确认更新」才把经校验的暂存或本机 spec 交给官方 `pluginManager.installBundle`；*较早*行打开独立的回滚指引弹窗（「知道了」），绝不直接安装。主版本列表保持挂载、不重建、**滚动位置原样保住**，子弹窗期间背景 `inert`，Esc 只关最上层并把焦点还给那一行的安装按钮。

## 0.2.9：更新弹窗只剩一个地址输入（远程归档默认关闭）——0.2.10 保留其判定与边界

0.2.9 仍是同一个包、同一行，只改更新弹窗里折叠的来源区：当时换成一个**地址输入框**、一行随识别结果切换的短提示和一个**检查**按钮；0.2.7/0.2.8 的来源单选、重复说明、只读归档目录行与禁用的 GitHub 占位都删掉了。输入框里的回车等同点「检查」，识别只用字符串判断——不发请求、不排定时器、不读文件。**0.2.10 把这个单输入框下线，改用上文的持久地址行管理同一批地址；判定规则本身不变：**

- 绝对 DSH 宿主机路径且以 `.tgz` 结尾 → 走**不变**的 `POST /api/dsh-model-usage/local-update/preview`（候选路径受下面那条严格布局约束）与显式原生确认。`.tar.gz` 拼写既不会被保存，也不会被预览；远程 `https` 地址仍接受两种拼写。
- `https://` 归档地址（或裸 `github.com/owner/repo`，只在发请求前补成 `https://`）→ 走新的 `POST /api/dsh-model-usage/remote-update/preview`，返回的已暂存 `file:` spec 同样要经显式确认才交给 `installBundle`。
- 其它任何值 → 「检查」按钮禁用，什么都不发。

**只接受归档链接。** 远程地址必须以 `.tgz`/`.tar.gz` 结尾；`github.com` 只认精确的 `/owner/repo/releases/download/<tag>/<asset>.tgz` 发布资产形态，仓库主页、Releases 页、tag 页或源码归档一律 `unsupported-form`，绝不猜测。其它允许的主机接受任意以该后缀结尾的 `https` 归档路径。

**远程源默认关闭，且由 Host 强制执行。** 只有原始行配置里是布尔值 `remoteUpdateEnabled: true` 才开启；缺省、字符串 `"true"`、`1` 等都算关闭。关闭时预览路由在读请求体之前就答 `503 remote-disabled`，只读状态路由 `GET /api/dsh-model-usage/remote-update/status` 答 `enabled: false`，页面加载、打开弹窗、输入、自动刷新都**不会发出任何出站请求**，只有用户显式点「检查」才会。`localUpdateCheck` 仍然只管两条本地扫描；本地 preview/latest/versions 三条路由依旧零网络。

- **允许列表（实际生效口径）。** `remoteUpdateAllowedHosts` 默认 `github.com` + `objects.githubusercontent.com`；配置了数组时会去掉空白、统一小写、过滤非法项（含 `*`、`@` 的丢弃），只要还有有效项，就**整体替换**默认值而不是追加，匹配是精确主机名（不支持通配符或子域）。只允许 `https:` 与默认端口，不允许 URL 凭据、IP 字面量或本地专用域名后缀；DNS 只使用公网地址，重定向最多 **3** 次且每一跳都重新校验；配置了代理就明确拒绝（`proxy-unsupported`），绝不绕过。
- **上限与 pin。** `remoteUpdateMaxBytes` 限制压缩包，默认且上限均为 **16 MiB**（配置值夹到 1 KiB…16 MiB）；`remoteUpdateTimeoutMs` 默认 15,000 ms（每次请求夹到 3,000…60,000）；同一时间只跑一个预览。可选 `remoteUpdatePins` 把 SemVer 版本映射到 64 位十六进制 SHA256，不匹配答 `422 digest-mismatch`；pin 是**比对摘要，不是签名，也不代表发布者可信**。
- **只暂存，不安装。** 校验通过的字节写到 `$DSH_HOME/model-usage/remote`（目录 700、文件 600），不解压、不执行；预览本身不安装，只有用户显式确认后才把 Host 给出的暂存 `spec` 交给官方 `pluginManager.installBundle`，并带上不变的 `expected` 身份。浏览器绝不直连远程主机；远程 URL 永远不会进本机预览路由，本机路径也不会进远程预览路由。
- **不是 registry，也不是 Git 客户端。** 没有包名查询、仓库克隆、源码归档处理或构建脚本。

## 0.2.8：图表时间粒度（总计可切月/周/日；月窗改月内四段）

0.2.8 只动图表分桶，四个窗口、表格、底层接口与 0.2.7 的所有控件一律照旧。

- **总计窗口可切粒度。** `GET /api/dsh-model-usage/summary?period=total&granularity=month|week|day` 决定总计折线的时间桶：`month`＝自然月（默认，即 0.2.7 的行为）、`week`＝周一起始的周一至周日 7 个自然日、`day`＝自然日。开关在图表底部那一行（与保留的 0.2.4 日/周历史行同族），是三个带 `aria-pressed` 的按钮；选中的粒度只存在页面会话内存里，**不写 `localStorage`、不进 URL、不碰 profile/服务/账本**。
- **非法组合在读账本之前就 400。** `granularity` 只与 `period=total` 搭配有效：未知值、空值，或把它跟 `day`/`week`/`month` 一起提交，都在参数校验阶段（**读账本之前**）返回 `400`，绝不会被静默忽略；被接受时响应体顶层回显 `granularity`。**不传 `granularity` 就逐字节复现 0.2.7 的总计响应**，字段顺序也保持 `period, tz, enabledAt, generatedAt, totals, rows`。
- **月窗折线改为固定四段。** `period=month` 的时间桶变成 `timeline.unit: 'month-segment'`：每日起点固定为 1、8、15、22，第四段覆盖 22 日到**当月最后一天**（28–31 天，长度驱动，永远不会多出第五段）。区间是半开的本地日历边界，第四段正好在次月 1 日本地零点交接，所以四段连续无空隙、**互不重叠**，末尾那一天也不会被算两次（11 月第四段的悬浮提示是 `2026-11-22 ~ 2026-11-30`，不会出现 12 月的日期）。一个月最多 4 个点，必然一页装得下。
- **每页 24 桶这条规则在每个粒度都不变。** `pageSize` 仍为 24，`pageCount = ceil(实际桶数 / 24)`，省略 `page` 即最新页，越界页码只夹取不报错。
- **图表下方的表格永远是完整周期汇总。** `totals` 与 `rows` 覆盖所选窗口的整个周期，切粒度、翻页只移动 `timeline`，表格不动；因此同一请求下各桶之和等于表格合计（分桶是对合计的划分，多算或漏算末尾那天只会朝一个方向破坏它）。
- **横轴不再叠字。** 刻度间隔按本页实际出现的最宽文案计算（24 小时轴不会再让 `22:00` 与 `23:00` 挤在一起），最后一个刻度必定保留、与它冲突的那一个让位；首条文案锚点在左、末条在右，各自向图内吃掉一整格文案宽，所以最外侧那一对再多让一次——满页 24 桶上的 11 字 `week` 文案与邻居之间留出的是净空，不是重叠。数据点、折线、光环、热区与悬浮提示一个不减。
- **其余全部保留**：0.2.7 的本地更新源弹窗与只读 `GET /api/dsh-model-usage/local-update/versions` 扫描（**零网络请求**，GitHub 只是扩展点、未实现）、0.2.6 的「检查最新本地版本」+ 刷新 + 默认路径、预览 POST 与显式原生确认、可选 `date=YYYY-MM-DD` 的日/周窗口、0.2.5 的居中铺满与纵向滚动、以及用量账本。

## 0.2.7：本地更新源（版本列表弹窗，默认本机目录，0.2.10 保留）

0.2.6 只回答「有没有更新的包」。真要回滚时，问题其实是「这台机器上到底有哪些版本、哪些能装」。0.2.7 在原接口旁边再加一条需登录的**只读**接口：

```
GET /api/dsh-model-usage/local-update/versions
-> 200 { "source": { "kind": "local", "path": "…/default-workspace/artifacts" },
         "currentVersion": "0.2.7",
         "versions": [ { "path": "…/v0.2.7/local-dsh-model-usage-0.2.7.tgz",
                         "spec": "file:…/v0.2.7/local-dsh-model-usage-0.2.7.tgz",
                         "name": "@local/dsh-model-usage", "version": "0.2.7" },
                       { "path": "…/v0.2.6/local-dsh-model-usage-0.2.6.tgz", "…": "…" } ],
         "truncated": false }
-> 200 { "source": { "kind": "local", "path": null },
         "currentVersion": "0.2.7", "versions": [], "truncated": false }
```

- **列出全部有效版本，从新到旧排序（newest-first）。** `versions` 是唯一可信 Host 侧根目录下**每一个**通过与「检查最新」完全相同校验（同包名、合法 SemVer 且与文件名/目录名一致、声明 `dsh.bundle.patch`、与该版本自带 `SHA256SUMS.txt` 的 SHA256 一致）的归档——更早（older）、当前、更新都算，按 SemVer 优先级降序排列。`source.kind` 恒为 `'local'`；`source.path` 是 `string | null`（没有可用根目录、或扫描被关掉时为 `null`）。`truncated: true` 表示扫描触到了上限、列表可能不完整——页面会把这句话原样说出来，而不是假装列全了。没有可用根目录或没有任何归档通过校验，都是正常的 200 空列表（不是 404）；`500 {"error":"versions-failed"}` 只留给真正的内部故障（读不到运行版本，或存在但无法列举的根目录）。
- **真弹窗。**「更新（本地）」不再是页内 region，而是挂在 DSH 官方 `shell.overlay` 槽里的对话框：`role="dialog"`、`aria-modal`、`aria-labelledby`、遮罩、焦点进入与归还、Tab 圈定、**Esc** 关闭（安装或取消进行中不响应关闭，避免把进行中的更新误关掉）。标题是「本机可用版本」（en "Local builds on this host"），同时显示「正在运行的版本」，并提供明确的「重新读取版本列表」按钮。列表有自己的节流与合流，同样不排定时器、不轮询。
- **本机列表仍是默认面，地址改由独立弹窗按行管理（0.2.9 的单输入框在 0.2.10 下线）。** 弹窗默认读本机目录扫描到的版本，常规路径就是「打开 → 选一行」；0.2.7/0.2.8 的来源单选、重复说明、只读目录行与 GitHub 占位全部删除，默认**折叠**的「路径或远程地址」`<details>` 里只有一个输入框、一行随来源切换的短提示、一个「检查」按钮，以及 0.2.6 的「检查最新本地版本」区。绝对宿主机路径走本机预览，`https://` 归档链接走远程预览，其它值禁用「检查」；点之前不发请求。0.2.6 的 `local-update/latest` 检查、刷新动作与它填的默认路径原样保留、照常可用。
- **标签与每一行被允许做的事。** 状态由客户端按 SemVer 优先级算出（不信任文件名）：*可更新*（Newer）→ 该行的安装按钮走**完全不变**的 `POST /api/dsh-model-usage/local-update/preview`，再经显式原生确认，才调用一次 `installBundle`；*当前*（Current）→ 安装按钮禁用（正在运行，无需安装）；*较旧*（Older）→ **绝不直接安装（no live install）**，只说明官方回滚步骤（在插件页先移除当前版本，再安装归档的旧 tarball，也就是 remove → install 的官方顺序），既不预览也不发起任何 RPC。列表不新增降级通道：预览路由仍旧拒绝一切不高于运行版本的归档。
- **打开列表不装任何东西，也不联网。** 读取版本列表零写入、不起子进程、**零网络请求**；`source.kind` 恒为 `'local'`，0.2.9 起、0.2.10 原样保留的远程预览是另一条默认关闭的可选通道，永远不会喂给这个列表，也不会改变这里的 kind。字段校验不合格的**单行**会被丢弃并计数，绝不进入 DOM。
- **开关共用。** `localUpdateCheck: false` 同时关掉两条扫描：检查回答 `{ "update": null }`，列表回答 `source.path: null` 且 `versions` 为空，并且完全不碰文件系统。
- 只做了离线验证：`test/integration/b10-local-update-versions.test.mjs`（答复形状、栅栏与方法顺序、跳过语义、排序与 `truncated`、根目录优先级、共用开关、零写入零网络、列表不产生降级路径）与 client harness（`npm run test:client`）。没有加载真实页面、没有安装、没有重启。

## 0.2.6：本机新版发现（刷新 + 默认路径）

此前「更新（本地）」要求用户自己知道并手写主机侧 `.tgz` 的绝对路径。0.2.6 新增一个需登录的**只读**接口，让页面直接问 Host：

```
GET /api/dsh-model-usage/local-update/latest
-> 200 { "update": null }
-> 200 { "update": { "path": "…/artifacts/v0.2.7/local-dsh-model-usage-0.2.7.tgz",
                     "spec": "file:…/v0.2.7/local-dsh-model-usage-0.2.7.tgz",
                     "name": "@local/dsh-model-usage", "version": "0.2.7" } }
```

- **刷新/检查最新，以及它填的默认路径**：面板里新增的明确按钮「检查最新本地版本」（en "Check the newest local build"）会调用该接口，页面原有的「刷新」按钮现在也会顺带触发一次（与统计请求并行，彼此不等待；**没有第二个刷新控件**），打开面板时同样检查一次。Host 报告 `update` 时，其 `path` 成为路径框的**默认值**（提示「路径已按本机最新的包填好，你也可以自己改。」）；用户已自己写过路径时另给一个「改用本机最新路径」按钮。**用户手写的路径绝不被覆盖，已有的预览结果也不被重置**；「刷新」会重新读取答复——打开与刷新共用 5 秒冷却，只有明确按钮能绕过，因此不新增定时器、也不轮询，自动的换桶/可见性刷新不会重新检查；请求在途时用户改的路径优先于晚到的答复。
- **检查与填路径都不会安装**，也不会自动预览：没有更新的已校验归档是正常 200 `{ "update": null }`（不是 404），什么都不填，只在面板里显示一行弱提示——「本机没有比当前运行版本更新的包；规则是「比正在跑的版本更新」，不是「最新的包」。」（en "No local build is newer than the running version: the rule is \"newer than what runs\", not \"the newest build around\"."），免得很正常地被当成出错。也就是说 0.2.6 装好之后，在归档根下出现**严格更新**的包之前，这条检查都会保持安静。之后仍须按原流程明确点击「检查」（需登录的 `POST /api/dsh-model-usage/local-update/preview`）并再点「确认更新」，才会调用一次原生 `pluginManager.installBundle`（用预览返回的 spec 与预期身份）。「发现本机可用的 {version}」是被动的 `role="status"` 温和提示；检查失败只在页眉显示一小段虚线弱提示，点它就重新检查（真实 `<button type="button">`，因此不覆盖按钮语义、绝不是 alert）。两者都绝不触碰统计视图状态与 `.dshmu-error` 错误区，反之亦然。
- **Host 权威且只读**：归档根目录只在 Host 侧解析（行配置 `localUpdateArtifactRoot` → 环境变量 `DSH_MODEL_USAGE_ARTIFACT_ROOT` → 推导出的工作区 `artifacts` 目录），任何查询参数都无法指向别处。**显式配置就是全部决定**：该值若是相对路径、不存在、是符号链接或不是目录，检查就直接回答 `{ "update": null }`，**绝不回退**到环境变量或派生目录——写错只会收窄扫描范围，不会被悄悄改指到别的目录。只有通过与预览完全相同的校验（同包名、合法 SemVer、声明 `dsh.bundle.patch`、严格高于运行版本）**且**与该版本自带 `SHA256SUMS.txt` 里的 SHA256 一致，归档才会被报告；候选从高到低尝试，损坏、外来、未绑定校验和、超限或符号链接的候选一律跳过，不上报也不报错。认证栅栏与其余路由相同（401/403 空体），其他方法返回 405 且 `Allow: GET`，成功响应 `Cache-Control: no-store`。行配置 `localUpdateCheck: false` 可在 Host 侧关掉该功能，此时直接回答 `{ "update": null }` 且不碰文件系统。
- **0.2.6 确实改了 host 文件**——与只调布局、host 半部分与 0.2.4 逐字节相同的 0.2.5 不同。改动是纯增量：只多这一条路由。统计 `summary` 接口（含可选的 `date=YYYY-MM-DD` 窗口）、账本、预览路由与页面其他控件都不变，因此缓存的 0.2.5 页面在过渡期仍可对接 0.2.6 host；反过来，旧 host 上的新页面只会把检查显示为失败提示，页面本身照常工作。
- 只做了离线验证：`test/integration/b9-latest-local-update.test.mjs`（两种答复、零写入、拒绝其他方法）与 client harness（`npm run test:client`）。没有加载真实页面、没有安装、没有重启。

## 0.2.5：居中铺满与纵向滚动（0.2.6 保留）

包裹层的 DOM 事实取自已安装的 DSH 0.2.2-rc.3 源码：`dsh-client-ui-layout/src/client/AppFrame.module.css`（`.frame` 1–9、`.centerCol` 68–75、`.mainPanel` 77–83）与 `dsh-client-ui-renderer/src/client/scoped-slots.tsx`（`ANCHOR_STYLE` 1319、`data-slot` 锚点 1348：`display:contents` 不生成盒子）。因此插件根元素就是 `.mainPanel` 里唯一的 flex item，而 `.centerCol` 会裁掉超出部分。

- **铺满并居中**：根元素改为 `div.dshmu-shell`（`flex:1 1 auto; width:100%`），内容列 `div.dshmu-page` 保持 `width:100%`，并带 `max-width:960px; margin:0 auto`。960px 与 DSH 同槽位页面（插件页、任务页 `.pageContent`）的阅读宽度一致；居中对象是**主面板**而不是整个视口（侧栏与右侧面板先分走宽度）。0.2.4 只给了 `max-width:980px`（content-box，实测外框 1028px）而没有 auto 外边距，在 column flex 容器里贴着 cross-start，宽面板下整页偏左。
- **纵向滚动**：`.dshmu-shell` 是页面唯一的竖向滚动容器（`min-height:0; overflow-y:auto; overflow-x:hidden; scrollbar-gutter:stable; overscroll-behavior:contain`），头部/标签/图表/表格/脚注作为一个整体上下滚动，窗口较矮时底部历史行与表格最后一行仍可达。0.2.4 的内容列按内容撑高、自身不滚动，超出部分被面板的 `overflow:hidden` 裁掉。
- **表格横向滚动保留**：`.dshmu-scroll` 仍是 `overflow-x:auto`，宽表在自己的圆角框内左右滚动。该容器没有自身高度限制，始终完整包住表格（无头验证里 `scrollHeight == clientHeight`），因此竖向滚动只发生在壳元素上。
- **窄面板按面板宽度判定**：`.dshmu-shell` 声明 `container-type:inline-size; container-name:dshmu`，压缩规则改用 `@container dshmu (max-width: 640px)`，同时保留原 `@media (max-width: 640px)`（两条声明逐字相同）作为不支持容器查询时的兜底。
- **其他一切不变**（就 0.2.5 而言）：没有新增查询参数、文案 key 或控件，不写账本，不改 host。`test/integration/b8-layout.test.mjs` 锁定壳/列契约、全页只有一个竖向滚动容器、以及被保留控件仍在居中列内；0.2.6 一字不改地保留这套布局，新的检查提示也渲染在同一个居中列之内。

## 0.2.4：图表底部的日/周历史（保留）

日、周两档的历史导航改到趋势图已有的底部导航行（`.dshmu-chart-pager`），不再另起工具栏，也不再占用顶部标签行：

- **移除 0.2.3 的整条顶部历史条**：标签行不再有实时/历史徽标、范围文字或「今天/当前」按钮。
- **上一天 / 上一周（周档）与下一天 / 下一周**：按自然日或整周（周一至周日）前后移动。上一步只在目标整段早于启用日/周这一真实下界时禁用；下一步只在已是实时窗口或再往前会越过今天时禁用，最后一步回到实时窗口而不是明天。缺少 `enabledAt` 时上一步保持可用，空历史窗口仍可浏览。
- **日期**：唯一的其他历史控件，位于同一底部行右端。输入 `YYYY-MM-DD`，按浏览器 IANA 时区选中该自然日，或包含该日期的自然周；未来日期收敛到今天；选中今天或清空输入都回到实时窗口。
- **周一至周日**：周窗口始终以周一为起点，周日属于它前面那个周一开启的周；请求发送锚点 `date`，不在页面上自行换算 epoch 范围。
- 表格与图表用同一个 `date` 与同一时区查询：表格始终汇总整个所选窗口，图表也只显示同一窗口的时间桶。已结束窗口完整返回；包含「现在」的窗口在请求参考时刻截断并标记 `clipped`，不会出现未来时间桶。
- **真正的图表分页是独立的内联控件，仅当日/周窗口超过一页时显示**（例如 DST 回拨日 25 小时为 24+1 两页）；普通日/周只有一页，不渲染分页节点；总计/月保持 0.2.3 的分页行不变。所有可见文案都来自 locale 词典，绝不显示原始翻译 key。

接口（相对 0.2.2 为增量）：

```
GET /api/dsh-model-usage/summary?period=day|week&tz=<IANA>
    [&date=YYYY-MM-DD][&at=<ISO 时刻>][&chart=1]
```

- `date` 可选，只允许 `period=day|week`；格式错误、非法日期（如 `2026-02-30`）、未来日期、或在 total/month 上使用，都在读取账本前返回 `400`。
- 带 `date` 的 200 响应额外包含 `{ date, windowStart, windowEnd, clipped }`；起止是所选自然窗口的半开区间（UTC ISO），`clipped=true` 表示窗口包含参考时刻。
- 日档按小时分桶，周档按天分桶；DST 的 23/25 小时日保留 23/25 个真实小时桶。
- 带 `date` 只改变窗口锚点；图表仍使用标准 24 点分页：`pageSize` 恒为 24，`pageCount = ceil(真实桶数/24)`，省略 `page` 返回最新页，越界页码 clamp。因此 DST 回拨日 25 小时会分两页（24+1），与实时日一致；普通日 24 桶/1 页，已完成周 7 桶/1 页，此时不显示图表分页器。表格始终汇总整个窗口，与图表页码无关。
- 不带 `date` 时与 0.2.2 的同一请求逐字节兼容：同样的字段、实时日/周窗口、24 桶分页。

## 0.2.2：本地更新（保留）

「更新（本地）」按钮让用户填写 DSH 主机侧 **.tgz 的绝对路径**（不是浏览器上传，也不是 multipart），先调需登录的 `POST /api/dsh-model-usage/local-update/preview`（body `{ path }`），Host 返回 `{ spec, name, version }`，用户明确确认后再调原生：

```js
pluginManager.installBundle(spec, {
  enabled: true,
  requestId,
  expected: { name, version },
})
```

只有官方 `RemoteResult<ChangeResult>` 决定成功/失败；`usage.jsonl` 与 `enabledAt` 必须保持不变。0.2.4 与 0.2.5 都未改动此流程（预览路由与处理函数是同一份字节）；0.2.6 同样保留预览 + 明确确认的原样流程，只是在旁边新增一条只读的本机新版发现路由——面板填好默认路径也仍需用户亲自「检查」并确认才会安装。

边界与非承诺（不变）：

- 预览只接受已登录的 POST，GUI 登录/Host-Origin 栅栏绝不放宽；
- 归档版本必须严格高于当前运行版本；同一路径的 spec 会被原生安装器以 `already-installed` 预先拒绝（换新的/带版本的文件路径，不做自定义卸载/重装绕过）；
- 不乐观显示成功、不承诺原子回滚、不承诺即时 HMR：`expected` 在包管理器运行后才检查，恢复是尽力而为；
- 预览→安装之间存在文件被替换的 TOCTOU 窗口，且不绑定归档哈希。

精确状态码、结果映射与测试证据见 [docs/LOCAL-UPDATE.md](docs/LOCAL-UPDATE.md)。

## 从 0.2.7 / 0.2.6 / 0.2.5 / 0.2.4 / 0.2.3 / 0.2.2 / 0.2.1 / 0.2.0 / 0.1 升级（同包替换）

- **同一个包**：包名仍是 `@local/dsh-model-usage`，bundle 行 id 仍是 `dsh-model-usage`，侧栏入口、顺序与页面 key 不变。
- **同包替换**：0.2.10 替换 0.2.9（0.2.9 替换 0.2.8，0.2.8 替换 0.2.7，0.2.7 替换 0.2.6，0.2.6 替换 0.2.5，0.2.5 又替换 0.2.4/0.2.3/0.2.2/0.2.1/0.2.0/0.1.0），不是并列插件。**绝不要同时启用两个版本**，包括 0.2.9 与 0.2.10：两份同时生效会重复计数，并在同一路径重复注册路由。
- **账本路径与格式不变**：`$DSH_HOME/model-usage/usage.jsonl`、`state.json`（默认 `~/.dsh/model-usage/`）。已有账本行（含 unknown 行）原样读取，`enabledAt` 保留，不做迁移或重置。
- 不带 `date` 的请求保持 0.2.2 的响应形状与行为。0.2.6 只在 host 侧**新增**一条只读的 `local-update/latest` 路由、没有改动任何统计处理函数，因此缓存的 0.2.5 页面在过渡期仍可对接 0.2.6 host；旧 host 上新页面只会把本机检查显示为失败提示，不影响统计页本身。0.2.8 确实改了统计 host 处理函数，但只改图表分桶：`timeline.unit` 新增 `week` 与 `month-segment`、月窗折线改用四段、`period=total` 接受可选 `granularity`；`totals`/`rows` 合计、表格、分页规则与账本是同一套计算，**不传 `granularity` 时总计响应与 0.2.7 逐字节相同**，所以缓存的 0.2.7 页面在 0.2.8 host 上照常渲染。
- 发现路由只读已发布的归档目录：升级过程不会移动、重命名、改写或删除任何 tarball，0.1.0 … 0.2.10 的工件保持逐字节不变；它们的 SHA-256 由单独显式调用的 `npm run check:history` 校验（普通构建与打包都不读这些归档，见 [docs/HISTORY.md](docs/HISTORY.md)）。

安全替换顺序见 [docs/UPGRADE.md](docs/UPGRADE.md)。

## 这个仓库是什么

本仓库是这个插件的**公开源码**：host/client 源码、各自单测、集成测试、构建/打包/检查脚本、语言文件、文档与图标。它是源码发布，不是试装包：这里没有任何东西被安装到真实 DSH profile，没有修改真实 Web profile，没有启停服务，没有启动第二个 server，也没有加载真实 DSH Web 页面或使用用户浏览器 profile。要用起来，得由你在自己机器上从这份源码打包，再走 DSH 官方安装路径安装那个包——安装是用户决定的独立步骤，本仓库的任何脚本都不会自动安装。

所有生成物都在仓库内部且已被 git 忽略：

```
dist/                  `npm run build` 产出（host 副本 + 包装后的 client bundle）
artifacts/v0.2.12/     `npm run pack:local` 产出（tarball + SHA256SUMS.txt）
.cache/assembly/       npm 缓存、临时目录与隔离探测
```

构建、测试、打包都不读取仓库之外的任何东西：没有相邻的旧 checkout，没有上级目录，没有绝对机器路径。在这里打的包只是 `files` 白名单的预演。**目前还没有任何已发布的 Release 产物**：0.2.11 只在维护者的私有树里构建过、从未公开发布；一旦某个版本真正发布，它的产物就绝不被静默替换或原地重建 —— 内容变了就发新版本、打新 tag。

更早的版本（0.1.0 与 0.2.0 … 0.2.10）是只读的外部对照夹具，已发布的 SHA-256 记录在 `scripts/history-check.mjs` 里。它们只被一个显式调用的入口读取，且必须显式给出夹具根目录：`DSH_MODEL_USAGE_FIXTURE_ROOT=<dir> npm run check:history`；普通构建与测试完全不依赖它们，详见 [docs/HISTORY.md](docs/HISTORY.md)。需要与旧版归档对照的集成测试在缺少夹具根时报告**带原因的 SKIP**，因此「没跑过的检查」永远不会被当成通过。

## 预览路径边界（本公开源码）

`POST /api/dsh-model-usage/local-update/preview` 的 body 仍是 `{ "path": … }`，仍在同一登录栅栏之后，
仍执行同一套归档身份校验（同包名、合法 SemVer、声明 `dsh.bundle.patch`、严格高于运行版本）。这里收窄的是
**它愿意打开哪条路径**：

| 归档必须满足 | 否则 |
|---|---|
| 位于 Host 自己的允许根目录之一（行配置 `localUpdateArtifactRoot` → 环境变量 `DSH_MODEL_USAGE_ARTIFACT_ROOT` → 推导出的工作区 `artifacts` 目录） | `403 path-not-allowed` |
| 路径正好是 `<root>/v<semver>/local-dsh-model-usage-<同一 semver>.tgz`（只下探一层，目录名是严格 SemVer，文件名版本与目录一致） | `403 path-not-allowed` |
| 该版本目录自带的 `SHA256SUMS.txt` 里有这个文件名的条目，且记录的 SHA-256 与当前字节一致 | `422 sums-missing` / `422 digest-mismatch` |

也就是说：预览只接受 `GET …/local-update/versions?dir=` 本来就可能列出的那些归档，这条路由不再是「打开任意宿主机路径」的原语。
`400`/`403`/`404` 这一层拒绝既不读归档也不列目录——判定只是路径算术，外加对路径自己点名的目录最多两次 `lstat`。
两条 `422`（`sums-missing`、`digest-mismatch`）则如实相反：它们只在归档字节已经被读进来之后才给出，因为比对摘要就是要哈希这个文件。
两条路径都不解压、不写入、不安装。其余一切不变：统计路由、
versions 扫描与答复形状、`metadata` 路由、两条远程接口连同其暂存目录/上限/pins、显式原生确认步骤，以及官方
「先移除再安装」的回滚方式；没有新路由、没有新模块导入、没有新增出站请求。详见
[docs/DETAIL.md](docs/DETAIL.md)（"The preview boundary" 一节）。

## 统计口径

- **从启用后开始**：只统计插件启用之后发生的模型调用，不读取任何 DSH 历史会话。
- **只存用量元数据**：时间戳、provider、模型名、Token 计数（含缓存读写与未缓存输入）。不记录对话内容、提示词、会话 ID、凭据。
- **丢失不计零**：provider 未回传 usage 的调用计入 `unknownRequests`，不会把缺失的 Token 补成 0。
- **只数 Token，不算钱**：页面只统计 token，从不换算成金额，也不带任何价格来源。
  `uncachedInputTokens`、`cacheReadTokens`、`cacheWriteTokens`、`outputTokens` 分项单价不同，
  跟账单对齐要**分项**比；再叠加上一条起点（启用之前根本没记）、浏览器时区与自然月/周/日的
  切法、缓存计费与免费额度、以及币种与税。页面和账单对不上，不等于计费出错。
- **本地存储**：数据在 `~/.dsh/model-usage/`（或 `$DSH_HOME/model-usage/`）下，不写入 profile 目录，不外发。
- **历史导航只换窗口**：不改写、不回填、不删除账本。
- **本地更新只读主机侧文件**：不上传、不拉取远程归档，也不新增运行时依赖。0.2.6 的发现路由方向相反：由 Host 列出自己归档根下已发布的包，绝不接受浏览器给的路径，读取过程不写任何东西、更不会安装。0.2.9 的远程预览是**默认关闭**的独立通道：即便开启，也只做上文那条有上限、有允许列表的 HTTPS 读取，只在用户显式点「检查」后发生，且在确认之前绝不安装。0.2.10 把这条规则原样保住，并再加一条：保存的地址行只是浏览器 `localStorage` 状态——绝不写进插件目录、profile、账本或 `$DSH_HOME`——其中绝不落盘任何凭据或 query token，添加、打开、删除一行都不发请求。

## 时间窗与图表

月/周/日按浏览器时区（IANA）的日历窗计算：月=自然月、周=周一至周日、日=自然日；「总计」= 启用以来全部。时间桶按请求时区对齐，`timeline.unit` 给出桶粒度。每页固定 `pageSize=24`，`page` 从 1 开始，省略即最新页；`pageCount` 是整个窗口的页数，表格 `totals`/`rows` 始终是整个窗口的汇总、与图表页码无关。`date` 只改变窗口锚点，分页规则不变。

API：

```
GET /api/dsh-model-usage/summary?period=total|month|week|day&tz=<IANA>
GET /api/dsh-model-usage/summary?period=…&tz=…&chart=1[&page=N]
GET /api/dsh-model-usage/summary?period=day|week&tz=…&date=YYYY-MM-DD[&chart=1]
```

无 `date` 且无 `chart`（或 `chart=0`）：`{ period, tz, enabledAt, generatedAt, totals, rows }`（与 0.1 相同）。带 `date` 时追加 `{ date, windowStart, windowEnd, clipped }`；不带 `date` 的 `chart=1` 追加：

```json
"timeline": { "unit": "day", "page": 2, "pageCount": 3, "pageSize": 24,
  "points": [{ "start": "…", "values": [
    { "provider": "deepseek", "model": "deepseek-chat",
      "totalTokens": 1234, "requests": 5, "unknownRequests": 0 } ] }] }
```

带 `date` 时仍按标准分页：`pageSize=24`，`pageCount=ceil(真实桶数/24)`，省略 page 为最新页，越界 clamp；表格始终汇总整个窗口。

未经 Web 认证（登录 cookie / Host-Origin 栅栏）一律 403/401，非 GET 405，非法 period/tz/date/at 400。

本地更新——发现（0.2.6 新增）与预览（0.2.2，保留）：

```
GET  /api/dsh-model-usage/local-update/latest
-> 200 { "update": null }
-> 200 { "update": { "path", "spec", "name", "version" } }   Cache-Control: no-store

POST /api/dsh-model-usage/local-update/preview
Content-Type: application/json
{ "path": "<DSH 主机侧绝对路径，指向严格布局里的 .tgz>" }
-> 200 { spec, name, version }
```

发现路由无查询参数、无请求体，仅 GET（其他方法 405 且 `Allow: GET`），需登录（同一栅栏，401/403 返回空体）；没有更新的已校验归档时回答 `{ "update": null }` 而不是 404，且整个请求不写任何文件。预览仅 POST、需登录（同一 Host/Origin 栅栏），body ≤ 4096 B；预览阶段不安装、不解包、不跑 pnpm。失败为 `{ error, message }`，状态码 400/403/404/405/413/415/422/500（401/403 由栅栏返回空体；403 就是边界拒绝）。详见 [docs/LOCAL-UPDATE.md](docs/LOCAL-UPDATE.md)。

## 兼容性

- **DSH 版本：** `engines.dsh` 声明 `>=0.2.2-0 <0.3.0`（含 `0.2.2-rc.x` 预发布版），安装与
  启动都会校验这个范围；越界的 bundle 不会被激活。本机对照版本是 DSH `0.2.2-rc.3`。
- **同一个包名、同一行：** 包 id 一直是 `@local/dsh-model-usage`，patch 行 id 一直是
  `dsh-model-usage`。`private: true` 保持不变 —— 这个包不发布到 npm，也不进插件市场；已装上
  旧版的用户不需要迁移包名。0.1.0 … 0.2.12 的任意两个版本**绝不同时启用**（同路由、同账本
  观察器会被挂载两次）。
- **升级与回滚：** 官方口径是先 `remove` 再 `add` 新 tarball；回滚是同一条官方路径换回上一个
  tarball。tarball 装的包没有 GUI 的 Versions / Update 区块，**旧版本永远不会被自动推荐**。
- **数据边界：** 账本路径不变（`$DSH_HOME` 下插件自有目录），重装不清数据；用量记录、凭据与
  本机路径都不进包、不进 profile 清单。
- **本机实测范围：** node `v24.22.3` + npm `11.19.1`，DSH `0.2.2-rc.3`；pnpm 不在 agent 的
  非登录 shell `PATH` 上（与包构建无关，只与官方安装动作有关）。

## 持续集成

`.github/workflows/ci.yml` 在每次 push 与 pull request 上运行，`v*` tag 上再跑一次：
干净 checkout → `npm run check:base` → `npm run build` → `npm run test:all` →
`npm run pack:local` → 打包后的第二次 `npm test`（tarball 白名单、校验 sidecar、无多余归档）
→ 换目录 `sha256sum -c` → 把 locale 的 `meta.detail` 声明路径逐一对照**包内实际文件** → 溯源记录。

**触发方式是分级的，不是一律放行。** pull request（含来自 fork 的）、分支 push 和手工
`workflow_dispatch` **只做验证、不上传任何东西**；把产物存成 workflow artifact
（`dsh-model-usage-<版本>-tag-build`）只发生在**名字等于 manifest 版本的那个 `v*` tag 被 push 时**，
且是最后一步、前面每一道闸都通过之后。`scripts/ci-gate.mjs` 每次运行都重新推导这个判定：它读取
上传步骤自己的 `if:` 条件、在触发矩阵上求值，并在条件被放宽、某个 action 不再固定到完整 commit
SHA、或出现 `contents: read` 之外的权限时让本次运行失败。tag 构建还额外要求 tag、manifest
版本、产物目录名与 tarball 文件名四处一致，否则直接失败。CI **不持有任何 secret**、不发
Release、不装进任何 profile、也不跑那两个可选的 DSH 探针；发布历史检查
（`npm run check:history`）需要私有前置归档夹具，因此在 CI 里**属未验证**，按未验证上报，
不会把"没跑"写成通过。runner 缺 YAML 解析器时上报 `SKIPPED`，与"解析失败"分开——后者直接判失败。

## 构建 / 测试

### 运行需求

- **Node.js 22.18 或更新**（开发时用的是 24）。构建用内置的 `node:module` `stripTypeScriptTypes()`
  剥离 `src/client/index.ts` 的可擦除类型：没有转译器、没有打包器、没有安装步骤。
- **npm**（`npm pack` / `npm test`）与能列出、解出 gzip tar 的 **`tar`**。除此之外不需要别的工具，
  构建/测试/打包也不需要 `npm install`：host 只导入 `node:` 内置模块，client 工厂只 `require('react')`，
  而 react 由 DSH Web 运行时提供。
- 只有两个可选的 DSH 专用探测，以及真正使用插件时，才需要一台装好 **DeepSeek Harness** 的机器。

在本目录执行：

```
npm run check:base     # 静态元数据/文档/隔离/公开树检查（不需要源码就绪）
npm run build          # 校验源码并组装 dist/（含浏览器 bundle 包装）
npm run test:host      # host 单测（全部合成夹具，写在临时目录里）
npm run test:client    # 隔离 client harness（DOM stub，不开浏览器）
npm test               # 针对 dist/ 的集成测试（node --test test/integration/）
npm run test:all       # host + client + 集成
npm run pack:local     # 构建 + npm pack 到 ./artifacts/v0.2.12/，附 SHA256SUMS.txt
```

下面这些刻意**不**属于构建/测试/打包：

```
DSH_MODEL_USAGE_FIXTURE_ROOT=<dir> npm run check:history   # 发布历史，需要外部夹具根目录
npm run test:history                                       # 同一件事，以测试文件形式
npm run check:dsh                                          # 可选：DSH 运行时能力探测
npm run install-check                                      # 可选：DSH profile 组合校验
```

- `check:history` 校验每个前人发布归档已公布的 SHA-256，并与归档内的 0.2.10 host 对比能力增量。
  夹具根目录是**必填**：不给、或者少一个归档，它就失败并列出确切路径 —— 见
  [docs/HISTORY.md](docs/HISTORY.md)。没核验过历史就只能写成「未核验」，不能写成通过。
- `check:dsh` 与 `install-check` 需要 `PATH` 上有 `dsh` 且能读到 DSH 安装目录
  （`DSH_INSTALL_DIR`，默认 `/usr/lib/node_modules/@deepseek-ai/dsh`）。二者缺失时打印
  `SKIPPED (<原因>)`，意思是「DSH 展示元数据与 profile 组合在本机未验证」；加 `--require-dsh`
  可把这种 skip 变成失败。两者都把 `DSH_HOME`/`TMPDIR` 重定向到 `./.cache/assembly/` 下，
  引导一次性 profile，绝不触碰真实 profile，也不启动 server。

所有 npm 缓存、临时 DSH_HOME、TMPDIR、解包输出都在 `./.cache/assembly/` 下；另外只有 `dist/`
与 `./artifacts/v0.2.12/` 是产物，两者都已 git 忽略。

### 验证了什么，没验证什么

`npm run build` + `npm run test:all` 离线验证源码、组装出的 `dist/`、路由行为与弹窗 DOM 契约。
它们不验证真实浏览器里的渲染像素、真实 profile 的安装、服务重启；汇报时要如实写明。

**打包白名单是一项「打包之后」的检查**，不属于上面两步：`npm run pack:local` 先跑 `npm pack`，
再用 `tar` 列出归档内容与 `files` 白名单核对，通过后才写 `SHA256SUMS.txt`；`b4` 里那三条归档断言
（白名单、校验和 sidecar、artifacts 目录无多余归档）只在 `artifacts/v0.2.12/` 已经存在时才会执行。
干净克隆上它们会明确报 SKIP，所以 `npm run pack:local` 之后要再跑一次 `npm test`，并把两次结果分开写：
没跑过的打包检查只能算「未验证」，不能算通过。

装进真实 profile 是在你自己机器上的独立步骤：先 `npm run pack:local` 打出 tarball，核对它的
`SHA256SUMS.txt`，再走 DSH 官方路径安装 —— **Plugins → Add plugin**（tarball / 本地绝对路径），或
`dsh plugin --profile <name> add <tarball 路径>`。升级的做法是**先移除旧版本，再添加新 tarball**
（对已选中的 bundle 重复安装会在动手之前就 `already-installed` 失败）；回滚是用上一个 tarball 走同一条
官方路径。本仓库不安装、不启用、不停用、不重启、不替换任何在跑的服务。
