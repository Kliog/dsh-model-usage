# 用量统计 0.2.16（开发中）

[中文](README.zh.md) · [English](README.md)

**MIT** · **[Releases 发布页](https://github.com/Kliog/dsh-model-usage/releases)** · **当前已发布：[v0.2.12](https://github.com/Kliog/dsh-model-usage/releases/tag/v0.2.12)** · **DSH Web `0.2.3-alpha.3`（精确钉定）** · **账本只在本机，无任何遥测** · **远程更新默认关闭**

DeepSeek Harness 自有实例的模型用量统计插件，跑在 DSH Web 图形界面里：四个日历窗口、一张多模型 Token
趋势折线图、一张按模型汇总表，外加一个**唯一动作就是手动「检查」**、只走用户自己添加的来源的更新弹窗。
插件只统计启用之后的调用。

**v0.2.16 现在只是源码开发工作树，暂无预编译包。** 今天真正可安装的产物是上一个已发布版本
`local-dsh-model-usage-0.2.12.tgz`。等到 `v0.2.16` 发布，它的包名会是挂在同一个 tag 上的
`local-dsh-model-usage-0.2.16.tgz`——在那条 URL 真的返回 200 之前，本页不预告任何下载地址。
`v0.2.13` 在本工作区构建过但从未发布，这个版本号就此作废（已构建的
`local-dsh-model-usage-0.2.13.tgz`，sha256 `15a106b1…0333`，原位保留，不重建、不替换）。
`v0.2.14` 是同一功能面按它所写的运行时 DSH `0.2.3-alpha.3` 重新落地，它已在自己的工作树里构建并通过
验证（`local-dsh-model-usage-0.2.14.tgz`，331 265 B，sha256 `4085e8d3…0655c`，并带该目录自己的
`SHA256SUMS.txt`），那份产物**永久保留**。`v0.2.15`——在那同一功能面上只改总量线交互的补丁，Host
一字未动——随后也在它自己的树里构建、验证并**打包**（`local-dsh-model-usage-0.2.15.tgz`，347 071 B，
sha256 `a050f3ec…84d9e`，带该目录自己的 `SHA256SUMS.txt`），同样从未发布、同样永久保留：正是这份已打包
归档让 `RELEASED_FLOOR` 抬到 `0.2.15`。0.2.16 不会用新版本号重建、重打包或替代其中任何一份，本仓库也只写
自己的 `./artifacts/v0.2.16/`。0.2.16 只是**图表画法补丁**——总量线不再被特殊对待——功能面沿用 0.2.15，
Host 一行都不动，**行为零改动**。

**下载 · 校验 · 安装（v0.2.12，当前已发布版本）：** [`local-dsh-model-usage-0.2.12.tgz`](https://github.com/Kliog/dsh-model-usage/releases/download/v0.2.12/local-dsh-model-usage-0.2.12.tgz) + [`SHA256SUMS.txt`](https://github.com/Kliog/dsh-model-usage/releases/download/v0.2.12/SHA256SUMS.txt) → `sha256sum -c SHA256SUMS.txt` → GUI 里 **Plugins → Add plugin**。完整步骤见 [快速开始](#快速开始--下载哪个文件怎么校验怎么装)。

![由 v0.2.12 已发布客户端包在离线夹具下渲染的「用量统计」页，数据全部为示例：页面最上方的琥珀色「示例数据」标注条、居中的内容列、总/月/周/日窗口标签（当前选中「总」）、24 个时间桶的多模型 Token 趋势折线（其中一个点被点击固定，并显示千分位精确值的悬浮框）、图表底部的按月/按周/按天粒度开关与「第 1 / 5 页」分页器，以及下方的按模型用量表。](assets/usage-demo.png)

*示例数据：由 v0.2.12 已发布客户端包（`local-dsh-model-usage-0.2.12.tgz` 内的 `dist/client.js`，包内构建标记
`client sha256:dd5aec2ac60f`，tarball SHA-256 `2fb55e0c…429f`，来源提交 `3dfe426`）在离线夹具下渲染，接口由假
fetch 提供 —— **非** DSH 运行实例实拍：没有装进任何 profile、没有运行 DSH 进程、没有读取任何账本、没有发出任何
网络请求。图中所有数字、模型名、版本与路径都是虚构夹具；四个窗口标签在两种界面
语言下都严格是 总/月/周/日。*

*采集 2026-11-30（Asia/Shanghai）· 1440×918 px（插件页面渲染在 1160 CSS px 宽的主面板内，DPR 1.25）· 亮色主题，
配色 token 逐字取自 DSH `0.2.3-alpha.3` 的客户端主题包 · 画面是**用量统计**页的「总」窗口、图表粒度「按天」、
一个点被点击固定 · DSH 侧栏与顶栏刻意未绘制 · 夹具种子 `20261127` · 这张图只存在于仓库里：根目录 `assets/`
不在包的 `files` 白名单内，所以它在本页能显示、在任何 tarball 里都不会出现——已发布的 `v0.2.12` 压缩包不含图片，
证据是上面这些文字，不是这张图。*

> **DSH Web `>=0.2.2-0 <0.3.0`** 是**声明**的支持区间（`engines.dsh`，安装与启动都会校验）。这里只发布
> 源码，**没有安装**进任何 profile、没有重启过服务、也没有在真实 DSH 页面里看过渲染结果。三类证据在
> [「跑在哪个 DSH Web 上」](#跑在哪个-dsh-web-上声明与实测)一节分开写清。

## 一眼看懂

| | |
|---|---|
| 📊 **四个窗口** | 总计 · 月 · 周 · 日（标签在两种界面语言下都固定是 总/月/周/日），按浏览器 IANA 时区的日历窗计算；周＝**周一**至周日的自然周 |
| 📈 **一张图，一条模型线** | 任何粒度都是**每页 24 个时间桶**；悬浮显示千分位精确值，点击可**固定**某个点，按 **Esc** 取消固定——0.2.15 起可选的**总量线**也享有完全相同的操作（0.2.16 只拿走它那份特殊**外观**：普通配色、共享半径的实心点、正常线宽） |
| 🔀 **图表粒度** | **总计**窗口可切 `月/周/日`；**月**窗口固定画四段 **1–7、8–14、15–21、22 至月末**（`timeline.unit: 'month-segment'`） |
| 🧾 **按模型汇总表** | 永远是**完整周期**的合计，与图表翻到哪一页无关：`requests`、`unknownRequests`、`uncachedInputTokens`、`cacheReadTokens`、`cacheWriteTokens`、`outputTokens` |
| 🕘 **历史翻阅** | 图表底部那一行里有「上一段 / 下一段」和一个 `date=YYYY-MM-DD` 日期字段（日、周两档） |
| 🔌 **更新（本地）** | 显式来源行 + 唯一一个手动「检查」；打开弹窗、添加一行、读取列表这些动作**不安装**任何东西，也不碰网络 |
| 🔒 **数字诚实** | 拿不到 usage 的调用照样计入 `requests` 与 `unknownRequests`，但**绝不补零**；页面只数 Token、不算钱，不能当账单用 |

## 0.2.16 改什么（只动总量线的画法——行为不变，没有包，什么都没装）

只有一块，而且是纯外观。到 0.2.15 为止，总量线是这张图上唯一一条有特殊长相的序列：一支专属的
主题中性色（`TOTAL_COLOR`，即 `var(--dsw-alias-label-primary,#1f2329)`）、比常规更粗的线宽（2.5 对 2）、
加粗的图例标签，还有一个**放大的空心环**节点（半径 4.5，盖在共享可见半径 3 之上，`fill:none` 自带
1.5 描边）——它存在的唯一理由，是让压在下面的模型圆点能透出来。
**0.2.16 把这个特例拿掉**：总量线改从普通 12 色板取色（和普通序列同一个哈希入口，并让位给本页已被占用的
颜色，所以不会撞色）、用常规线宽、节点改成共享半径上的**实心**圆点——和图上任何一条序列一样画。
除这之外，这个版本什么都不改。

| 方面 | 改动 | 原样保留 |
|---|---|---|
| 🎨 **总量线读起来就是一条序列，而不是一处高亮** | 普通色板取色、由共享的 `.dshmu-series-line` 决定的常规线宽、半径 3 的实心点且自身不带任何 `stroke`/`strokeWidth` | 0.2.15 的每一次操作与每一个数字：悬停、单击固定、Enter/空格、Esc，按桶累加**所有模型**已上报的 Token 且与图例隐藏无关，上报的 0 仍是真实 0，未知绝不画成假的 0，只为有上报的桶建点，总量节点仍排在模型节点之后，等距命中仍**先给模型点** |
| 🧷 **表层零新增** | 改动只落在「怎么画」：颜色从 inline `style` 换成与模型线相同的 `stroke` **属性**；原本三条特化总量线的图表样式规则里，两条整条删除（`.dshmu-total-point{fill:none;stroke:…;stroke-width:1.5;}` 与 `.dshmu-legend-total .dshmu-legend-label{font-weight:600;}`），第三条只留下 `.dshmu-total-line{pointer-events:none;}` | 类名链（`dshmu-total-node` / `-point` / `-halo` / `-hit` / `dshmu-legend-total` 仍挂在 DOM 上充当身份钩子——其中 `-node`/`-halo`/`-hit` 本来就没有自己的规则）、全部 `data-dshmu-*` 属性、`UI_CONTRACT` 选择器、Tab 顺序、共享命中表，以及 `TOTAL_POINT_RADIUS` / `UI_CONTRACT.radius.total` 这两个测试出口——不新增、不重命名、也不删除任何路由、存储键、行配置键、词条或 `package.json` 字段 |

**唯一被接受的副作用是几何上的。** 节点从空心环变成实心点后，总量顶点若正好压在模型顶点上，会**盖住**
那个模型点而不是框住它——但热区、悬浮框、Tab 位与「等距先给模型点」的裁决全都不动，所以总量永远
不可能吞掉一个模型点。

## 0.2.15 改了什么（图表交互——0.2.16 完整保留的功能面）

只有一块：把 0.2.13 引入的总量线**补成可操作**——它此前只是画出来，节点没有和单模型线同等的交互。
其余一切不动：账本不动、窗口不动、汇总表不动、分页不动、Host 不动、网络面不新增。

| 方面 | 改动 | 原样保留 |
|---|---|---|
| 📈 **总量线可交互** | 总量线的每个时间桶节点取得与单模型序列**完全相同**的操作：悬停显示同样的分组精确值悬浮框，单击固定它，键盘聚焦后 Enter 或空格固定，**Esc** 释放；固定时只显示该桶的**一组**值——总量本身，配它自己的无障碍名称与图例项。**节点只为「至少有一条模型上报」的桶存在**：上报为 0 的桶是真实的 0，照样有节点；一条上报都没有的空桶仍是 0，折线照旧贴底走过，但**没有节点、没有热区、没有悬浮框、不占 Tab 位**。指针与两个点等距时，命中**刻意让给模型点**，所以重叠的桶用鼠标选中的是模型线，总量靠**键盘**到达（总量节点排在模型节点之后，DOM 顺序与 Tab 顺序都在最后）| 隐藏或显示某个模型永远不改变总量（它按桶累加**所有模型**已上报的 Token，与图例无关）；颜色、纵轴必含该序列、每页 24 桶都不变 |
| ⚪ **只有一个点也要显示** | 某序列恰好只有一个**有上报**的桶时，那个桶仍然画出**可见圆点**，于是它可以被悬停、点击、聚焦，而不是一段看不见的零长度线（「有上报」= 至少一条模型为该桶回答过，值为 0 或未知都算） | 绝不凭空造点：首个数值点之前、最后一个之后、当前页之外、启用之前与未来的桶继续**缺席**，没有任何上报的桶也不给节点 |
| 🚫 **未知绝不补 0** | 显式 `null`（没有可用 Token 上报的调用）对总量**不贡献任何 Token**、被标为**不完整**，永远不会被画成一个假的 0 | 0.2.13 的序列内规则不动：同一条 provider × model 序列里两个数值点**之间**缺席的桶仍按 0 走折线；确实没有请求的桶才是真实的 0；一个桶里既有上报又有未知时，悬浮框沿用既有的**下界**提示（`data-dshmu-total-partial`），不假装总量精确；整周期汇总表、24 桶分页与所有 Host 路由一行不动 |

**表层没有任何新增。** 0.2.15 **没有新增任何** `data-dshmu-*` 属性名——总量点复用既有的
`data-dshmu-point="true"` 与既有的 `data-dshmu-total="true"` 标记——也不新增路由、`localStorage`
键或配置键。包内唯一的词表变化是**客户端内置词典 +1 键** `chart.totalPointPartial`（zh「该桶含未知
上报，数值只是下界」/ en "this bucket carries unknown reports, so the value is a lower bound"），
`locale/en.json` 与 `locale/zh.json` **0 变更**，`package.json` 也没有新增字段。新增的只是四个 CSS 类名
（`dshmu-total-node` / `dshmu-total-point` / `dshmu-total-halo` / `dshmu-total-hit`），且共享的
`dshmu-point-*` / `dshmu-hit` token 始终排在第一位，因此按 token 匹配的样式照旧生效，而
`className === 'dshmu-hit'` 这类精确等值匹配不会被总量点混入。0.2.16 把上面每一条承诺都原样保留：它
不删任何属性、类名或词条，也不新增，只是**不再给这些类名配色**。

**Host 一行都不动。** 本树的 `src/host/index.js` 与已通过验证的 0.2.14 Host **逐字节相同**
（`sha256 e255666d…f638`，253 797 B，也正是 0.2.15 打包时用的那一份）：同样九条精确路由、同样的 `auth: 'required'` + 载体放行围栏、
`GET local-update/latest` 仍是 410 退役、同样的拒绝码、同样的行配置键、仍然只有那个有界的
`localStorage` 私有键 `dshmu.update.sources.v1`、没有新增 `node:` 导入、没有新增出站调用点、不起子进程，
`engines.dsh` 仍是精确钉定的 `0.2.3-alpha.3`。兼容层级因此与 0.2.14 留下时完全一致：**声明**（DSH
在安装与启动时校验那串 pin）、**静态**（对照已装的 `0.2.3-alpha.3` 源码与文档逐条读过）、**隔离**
（一次性丢弃 profile 用 `--dump-config` 合成过一次，且那份证据属于 0.2.14）——而 **实机（live）：0.2.14、
0.2.15 与 0.2.16 都未验证**。0.2.15 在它自己的树里已构建且**已打包**；本 0.2.16 树**既未构建也未打包**：
`dist/`、`./artifacts/v0.2.16/` 与它的 `SHA256SUMS.txt` 都不存在，也没有装到任何地方，本树只跑过
`npm run check:base`。

## 0.2.13 / 0.2.14 已经改了什么（0.2.15 与 0.2.16 继承的功能面）

三块，按已交付的样子记录（0.2.14 没有新增任何功能面：它只是把同一份 Client 逐字节搬到那个已移除旧
围栏原语的运行时上，并把 Host 的围栏换成 `auth: 'required'` + 载体放行）。这三块都不动用量账本、四个窗口、
整周期汇总表和「每页 24 个时间桶」的规则，也不会让任何安装、重启或对外请求变成自动动作。

| 方面 | 计划改动 | 原样保留 |
|---|---|---|
| 📈 **图表：总量线，以及诚实的空段** | 每个时间桶可选叠加一条**总量**线：把**所有模型**已上报的 Token 按桶相加，**不受图例隐藏影响**，用独立颜色、独立图例项和无障碍名称，纵轴一定包含它；某桶模型全部未知时标为**不完整**，某桶确实没有请求才是真实的 **0**；同一条 provider × model 序列里，两个数值点**之间**缺席的桶按 0 走折线，而不是断开 | 首末数值点之外从未发生的桶、当前页之外的桶、启用之前和未来的桶继续**缺席**——不凭空造可聚焦圆点；显式 `null` 仍然表示**未知**，不贡献任何 Token，也绝不污染悬浮框和小计；分页仍是 24 桶；汇总表仍是完整周期 |
| 🧭 **精简来源界面** | 更新弹窗仍然是**底部两个按钮 + 唯一一个「检查」**，新增一种 **`repo`** 来源行，保存的值是规范的 `owner/repo` 短名（绝不是浏览器自己挑的 URL） | 来源仍只能手工添加——宿主根目录和允许清单都不会被自动加进去；有界的插件私有键 `dshmu.update.sources.v1` 与 20 行上限不变；编辑或删除某行只清掉该来源的结果；打开弹窗、刷新统计、增删改行、storage 事件、浏览页面依旧**一个** versions / preview / 远程请求都不发 |
| 🗂 **本地选择器仍然有界** | 意图不变：它是一次**显式填路径**，不是浏览宿主机 | versions 路由的 `dir` 仍然**必填**——不带参数的调用以 `dir-required` 拒绝且**零文件系统访问**；宿主没派生出的目录是 `dir-not-allowed`；`GET local-update/metadata` 仍然**不扫描**；`GET local-update/latest` 仍然 **410 退役** |
| ☁️ **GitHub 仓库 Releases 作为来源** | 同一条载体、同一道连接围栏上新增两个**只接受 POST** 的路由：`remote-update/releases`（对固定主机 `api.github.com` 发一次 GET，**只列发行版、不下载任何资产**）与 `remote-update/release-preview`（先查该 tag，再最多下载一个有界 `.tgz` 和它的 `SHA256SUMS.txt`，摘要交叉校验后私有暂存，谁都不自动安装）。过期、预发布、草稿、没有 `.tgz`、**或缺少 `SHA256SUMS.txt` 附带文件**的发行版仍然**列出来**并带稳定原因码和「不可安装」——附带文件是**可安装的硬性前提**而非加分项，触到上限的页会回报 `truncated` / `next`，而不是悄悄少给几条 | `remoteUpdateEnabled` 仍是**唯一开关**且**默认关闭**；仓库必须命中 `remoteUpdateAllowedRepos`——配置里非空的清单会**替换**默认集合，且永远不能靠前缀或通配放宽；你填写的地址越界时，在为它发出任何请求之前就被拒绝；重定向落进未列出的仓库时那一跳被拒绝、该仓库不会被访问；不解压、不执行、不安装、不重启；浏览器从不直连远端主机 |

**分页的诚实性。** 一次列出**只取一页**：最多 `perPage = 100` 行，`page` 在 1 到文档写明的安全上限
**20** 之间（回答里会回显 `limits: { maxPages: 20, perPage: 100 }`），要往后翻只能你再按一次「检查」。这个
上限是止损，**不是「列全了」的记号**：撞到上限时回答 `truncated: true`，也就是说停在上限的那一页被报为
**不完整**，绝不会被当成「所有发行版」。只有当上游 `Link: rel="next"` 与本 Host 自己会拼出的地址逐字节一致时
才会给出 `next`；否则是 `next: null` 且 `pagination: 'link-invalid'`。匿名请求撞上 GitHub 约 60 次/小时/IP
的配额时，回答是带 `retryAfterSeconds` 与 `resetAt` 的 `503 rate-limited`——与 `502 remote-unreachable`
明确区分——且不重试、不用 ETag 条件请求（匿名的条件请求照样扣配额）、也不会拿「部分成功」冒充一次完整列表。

**值得单独点名的一个安全修复。** GitHub 今天对 `releases/download/…` 会 `302` 跳转到
`release-assets.githubusercontent.com`，所以这个主机要和 `objects.githubusercontent.com` 一起进默认
资产清单——否则每次下载都过不了精确主机匹配。每一跳仍然重新校验（https、不含 `@`、只允许默认端口、
不许 IP 字面量、不许本地专用后缀、白名单、体积、截止时间、地址围栏），配置了代理仍然拒绝
（`proxy-unsupported`）且绝不绕过。同时**已有的** `remote-update/preview` 路由只会更严：`github.com`
的发行版资产 URL 若其 `owner/repo` 不在允许清单里，现在直接 `repo-not-allowed`，而过去只看主机加形状。

### 测试计划（0.2.16 这条线：会声称什么，不会声称什么）

| 步骤 | 在哪里跑 | 本工作树的状态 |
|---|---|---|
| `npm run check:base` —— 元数据、补丁行、语言包、文档、仓库内隔离 | 本工作树 | 每个候选都跑；不需要夹具，也不需要 DSH |
| `npm run build` → `npm run test:host` → `npm run test:client` → `npm test` → `npm run pack:local` → 打包之后逐项断言（`files` 白名单对 `tar tzf`、`SHA256SUMS.txt`、`node --check`、JSON/YAML 解析） | 本工作树，产物进 `artifacts/v0.2.16/` | **本树什么都没跑（2026-12-07），只有 `npm run check:base` 退出 0**——它同时如实报出 `cordis.patch.yml` 里那一条刻意留下的 `0.2.16-contract` TODO 标记，也就是下面还欠的证据。`src/client/index.ts` 是样式线冻结的那一份（`312834e8…f6df`，514 087 B），该线自报在这份文件上全绿（136 通过 `test/client/check.mjs` + 24 通过 `test/client/chart213.mjs` = 160 / 0 失败，其中三条是 v0.2.16 新增）；本树不替它重跑。**仍欠：** `node scripts/build.mjs`、`npm run test:host`、`npm test`（b5 已按新视觉契约改写——共享可见半径、色板填充、自带描边/线宽取消、`stroke` 属性取代 inline style、不再有专属 `TOTAL_COLOR`——而在 `dist/` 缺席时它会 skip）、`npm run pack:local` 与打包后的逐项断言；本树既无 `dist/` 也无 `artifacts/v0.2.16/`。Host 源文件与 0.2.14 逐字节相同（`e255666d…f638`，253 797 B），0.2.15 装的也是同一份，所以 0.2.14 的那份结果（2026-12-05：249 通过 / 0 失败，重建产物一致）说的就是这同一批字节：那是继承来的，不是本树重跑的 |
| `npm run check:history --fixtures <目录>` —— 前代发行包与其已公布校验和 | 单独显式调用，外部夹具 | 干净工作树里**按设计跳过**；缺夹具要列缺项，绝不算通过 |
| `npm run check:dsh` / `install-check` —— 在一次性 `DSH_HOME` 里做配置装配探针 | 只在隔离环境 | **2026-12-05 已运行并通过**，目标运行时是本机 `dsh 0.2.3-alpha.3`，两者都带 `--require-dsh`（缺运行时即判失败，不算跳过）：`offline-check` 退出 0、`install-check` 退出 0，`DSH_HOME`/`TMPDIR` 重定向到 `.cache/assembly` 下并已清理。仅隔离——没有真装进 profile、没有激活、没有重启、没有页面渲染，也没有执行任何 `pnpm` |
| 真装进某个 profile、重启、看页面渲染、看应用内 Plugins 详情 | 某个 DSH 实例 | **没有安装**——本工作树只做元数据、文档、脚本与集成测试 |
| DSH Web **`0.2.3-alpha.3`** | 本机 `dsh --version` | **本发行版唯一目标运行时。** `engines.dsh` 是精确钉住的 `"0.2.3-alpha.3"`：DSH 用 `includePrerelease` 求值区间（已装 `dsh-app-boot/src/plugin-compatibility.ts:51-53`），所以 `">=0.2.2-0 <0.3.0"` 这类写法会把 `0.3.0-alpha.1` 等从未测过的预发布版一起承诺下来。钉住就是宁可拒绝，不做承诺。在它上面实测的是：静态源码对照（见下）与隔离 `--dump-config` 探针；**没有**真机安装与页面渲染 |

## 快速开始 —— 下载哪个文件、怎么校验、怎么装

### 1 · 下载 —— 链接钉在 `v0.2.12` tag 上（2026-11-30 用真实下载复核过）

| 文件 | 体积 | 是什么 |
|---|---|---|
| [`local-dsh-model-usage-0.2.12.tgz`](https://github.com/Kliog/dsh-model-usage/releases/download/v0.2.12/local-dsh-model-usage-0.2.12.tgz) | 284 277 B | **DSH 可安装包** |
| [`SHA256SUMS.txt`](https://github.com/Kliog/dsh-model-usage/releases/download/v0.2.12/SHA256SUMS.txt) | 99 B | 同一 Release 里的校验清单 |
| [`release-manifest.json`](https://github.com/Kliog/dsh-model-usage/releases/download/v0.2.12/release-manifest.json) | 1 144 B | 来源 commit、工具版本、已验证/未验证清单 |
| Source code（tar.gz / zip） | — | **不是安装包**，只是 GitHub 对 tag 自动生成的源码归档 |

> **只有 Release 附带的 `.tgz` 是 DSH 可安装包；GitHub 自动生成的 Source code 压缩包不是。** 它们没有
> `files` 白名单核对、不附 `SHA256SUMS.txt`、也没有构建好的 `dist/`，DSH 无法把它当 bundle 加载。

不想用命令行就看页面：[Releases → v0.2.12](https://github.com/Kliog/dsh-model-usage/releases/tag/v0.2.12)。
**不要**拿 `releases/latest` 去拼带版本号的下载地址——`latest` 会随下次发布改变指向，而文件名里的版本是固定的。

### 2 · 校验 —— 离线即可，不需要 `gh`，也不需要信任传输通道

```sh
curl -LO https://github.com/Kliog/dsh-model-usage/releases/download/v0.2.12/local-dsh-model-usage-0.2.12.tgz
curl -LO https://github.com/Kliog/dsh-model-usage/releases/download/v0.2.12/SHA256SUMS.txt
sha256sum -c SHA256SUMS.txt
# 期望输出：local-dsh-model-usage-0.2.12.tgz: OK
```

清单里是「64 位摘要 + 两个空格 + 纯文件名」，所以把这一对文件一起搬走仍然校验得通。已公布的摘要是
`sha256 2fb55e0c45c58fddae9d32d89faa0fc7ac1e4a21569df766f66bf5a288cc429f`；`release-manifest.json`
记录同一个值与 `sourceCommit 3dfe4263…`。校验和只证明**完整性**，不证明作者是谁。

### 3 · 安装 —— 只走 DSH 官方路径；重启永远由你决定

图形界面：**Plugins → Add plugin**，选这个 tarball（或它的本地路径）。命令行：

```sh
dsh plugin --profile <profile 名> add ./local-dsh-model-usage-0.2.12.tgz
```

- 安装**不会重启任何东西**。新增或替换的 bundle 要等 DSH Web 宿主下次重启才会被组合加载，只刷新窗口
  不会加载服务端代码——所以请自己安排这次重启；共享或生产实例在你真正愿意之前请不要做。
- 升级的官方口径是**先移除旧版本、再添加新 tarball**；对已经选中的 bundle 重复安装会以
  `already-installed` 失败且什么都不改。回滚就是同一条官方路径换回上一个 tarball。用 tarball 装的包在
  图形界面里**没有 Versions / Update 区块**，所以较早的版本永远不会被自动推荐给你。
- **不要从 `main` 分支或 `github:` 源码安装**：那样装到什么取决于当天的提交，而且需要批准构建脚本。
- **绝不要同时启用两个版本**（0.1.0 … 0.2.15 与 0.2.16 只能留一个）：两份同时生效会重复计数，
  并把同样的路由注册两次。

重启之后，在侧栏打开「用量统计」。

## 跑在哪个 DSH Web 上？（声明与实测）

| 说法 | 证据类别 |
|---|---|
| 支持 DSH 精确 `0.2.3-alpha.3` | **声明**——取自 `package.json` 的 `engines.dsh`，并由构建门与 `b19` 强制等于 `scripts/compat-baseline.mjs` 的 `ENGINES_DSH`。DSH 在安装与启动时校验该串；钉死是刻意的：因为 `includePrerelease`，任何 `<X.Y.Z` 上界都等于对该线的预发布版作出承诺。 |
| 区间逻辑与文档里每条契约在干净检出上成立 | **离线实测**——`npm run check:base`、`npm run build`、`npm run test:all`（host 单测 + client harness + 集成测试），全部用合成夹具、全程不联网。 |
| 与 DSH `0.2.3-alpha.3` 的关系 | **静态对照**该安装的源码与文档，并未在它内部执行：carrier 围栏（`dsh-host-webserver` 的 `auth: 'required'`，`lib/types/index.d.ts:105-113`、`:784-794`）、模块加载器注册形状（`dsh-client-modules/src/client/system.ts:178-199`）、共享模块表已是 React 19.3.1（`dsh-web-frontend/dist/assets/index-BeE8uOOg.js`）、ui-slots / ui-primitives / ui-dockkit 改为 `immediately: true` 动态行。没有在该运行时内执行过本包任何代码。 |
| 装进真实 profile、真实浏览器渲染、真实重启 | **没有安装、没有试装**：这是一次源码发布，本仓库没有任何东西被装进任何机器、启用、重启或替换，产物像素也从没在真实 DSH 页面里看过。上面每一条区间说法在你自己跑一遍之前都只是声明。 |

真正会碰 DSH 安装的探测刻意留在构建/测试/打包之外：`npm run check:dsh` 与 `npm run install-check`
会把 `DSH_HOME`、`TMPDIR` 重定向到 `./.cache/assembly/` 下、引导一个一次性 profile，绝不触碰真实
profile——但这里没有运行它们，所以应用内界面按**未验证**上报，而不是算通过。

## 从源码构建

需要 **Node.js 22.18 及以上**（构建与验证用的是 node `v24.22.3` + npm `11.19.1`）、**npm**，以及能列出、
解出 gzip tar 的 **`tar`**。**不需要** `npm install`，没有 lockfile，也不需要批准任何构建脚本：host 只导入
`node:` 内置模块，client 工厂只 `require('react')`，而 react 由 DSH Web 运行时提供。

```sh
npm run check:base   # 元数据 / patch 行 / locale / 文档 / 图标 / 公开树卫生
npm run build        # 门禁校验源码，产出 dist/
npm run test:all     # host 单测 + client harness + 集成测试
npm run pack:local   # -> ./artifacts/v0.2.16/local-dsh-model-usage-0.2.16.tgz + SHA256SUMS.txt
```

源码构建出的包与 Release 资产是同一套布局、同一份白名单，但它**不是**已发布的那个产物：Release 只从
被批准的 tag 构建，且已发布的产物绝不原地替换。因此 `v0.2.12` 之后落在 `main` 上的文档改动会和已发布
`.tgz` 里的副本不同——**tag 才是发布内容的唯一依据**。另有刻意分开的入口：

```sh
DSH_MODEL_USAGE_FIXTURE_ROOT=<目录> npm run check:history   # 发布历史，需要外部夹具
```

只有 `check:history` 会读前人发布归档与它们已公布的 SHA-256；普通构建、测试、打包完全不读。夹具根不给
就直接失败并列出确切路径，绝不会把「没跑」写成通过。

## 常见问题

**为什么某个我明明用过的窗口是 0？**
统计从插件启用那一刻开始：启用之前发生的调用根本没被记录，也不会去读历史会话补齐。
`$DSH_HOME/model-usage/state.json` 里的 `enabledAt` 只钉一次，**停用再启用不会重置起点**；每个窗口的
起点是 `max(enabledAt, periodStart)`。整段早于启用日的窗口，空是正常的。

**没数出来的是不是就算 0？**
不是。provider 没回传可用 Token 的那次调用照样计入 `requests` 与 `unknownRequests`，但**不贡献任何
Token，绝不补零**。「未上报」和「零用量」在同一张表里是两回事。

0.2.13 的**图表**遵守同一条规则，但它有一处画法上的差别值得说清楚，因为两种「缺失」在图上并不一样。
存在桶（`01:00`、`12:00`）只用来确定某个窗口确实发生过；同一条 provider × model 序列里，两个已上报点
**之间**缺席的桶会按 **0 走折线**——线降到 0 而不是断开，也不会为它额外造一个可聚焦圆点。这是对一个
**确实发生过的桶**的绘制决定，**不是**「上报过 Token」的断言：这个桶不向小计贡献任何值，悬浮框里也
仍然区分得出来。而显式**未知**的值会让折线**断开**，不是按 0 补上；首个上报点之前、末个上报点之后从未
发生过的桶、不在当前页的桶、启用之前的桶以及未来的桶**根本不画**。所以「未知」「没有请求」「不在本页」
和「两点之间按 0 连线」在同一张图上始终是四件不同的事。

**为什么和账单对不上？**
只数 Token，不算钱：页面不做任何换算，也不带价格来源。`uncachedInputTokens`、`cacheReadTokens`、
`cacheWriteTokens`、`outputTokens` 分项单价不同，比账单要**分项**对齐；再叠加启用起点、浏览器时区与自然
月/周/日的切法、缓存计费与免费额度、币种与税。对不上不等于计费出错。

**我的数据在哪，怎么清掉？**
在 `$DSH_HOME/model-usage/`（默认 `~/.dsh/model-usage/`）下的 `usage.jsonl`（每次调用一行）与
`state.json`。不写进 profile 目录，没有数据库，也不会发出去。插件没有「删除/重置」按钮，这份 README
也没有实测过手工删除的步骤，所以请先备份这两个文件再动手，并记住 `state.json` 里还存着启用时刻。

**它会往外发东西吗？**
不会。页面只读你自己已鉴权的 `/api/dsh-model-usage/*` 接口；本机那几条扫描零网络请求。可选的远程归档
通道**默认关闭**，且只有你显式点「检查」才会被触达——关掉时，加载页面、输入、打开弹窗、自动刷新都不会
发出任何出站请求。保存的地址行只是浏览器 `localStorage` 状态，绝不写进插件目录、profile 或账本，其中
也绝不落盘任何凭据或 query token。

**怎么报一个有用的问题？**
开一个[公开 issue](https://github.com/Kliog/dsh-model-usage/issues/new)，附上下面这些只读、离线、不安装
的命令，再说明你期望看到什么：

```sh
node --version && npm --version && dsh --version
test -d "${DSH_HOME:-$HOME/.dsh}/model-usage" && echo "data dir present" || echo "data dir absent"
```

请**不要**粘贴原始 `usage.jsonl` / `state.json`、config 或 `package.json` 全文、HAR 或 DevTools 导出、
会话转录、真实用户名、家目录或宿主机绝对路径。漏洞细节同样不该进公开 issue：先开一条不含技术内容的
issue 索要私密通道——本仓库没有 `SECURITY.md`，也没有核实 GitHub 私密漏洞报告是否已启用，所以这里
**不声称**存在任何私密收件箱。

## 统计界面（0.2.4 / 0.2.5 起一路保留）

- **窗口**按浏览器 IANA 时区的日历窗计算：月＝自然月、周＝**周一至周日**、日＝自然日，**总计**＝启用
  以来的全部。
- **0.2.8 粒度**——`GET /api/dsh-model-usage/summary?period=total&granularity=月/周/日` 里
  `granularity=month|week|day` 决定总计折线的时间桶：`month`（默认，即 0.2.7 的行为）、`week`（7 天的
  **周一**起始自然周）或 `day`。选中的粒度只存在页面内存里：不写 `localStorage`、不进 URL、不碰账本。
  未知取值，或把粒度配给 `period=day|week|month`，都在参数校验阶段（**读账本之前**）返回 `400`，绝不
  静默忽略；**不传 `granularity` 就逐字节复现 0.2.7 的总计响应**，字段顺序也一致。
- **0.2.8 月内四段**——月窗口改成 `timeline.unit: 'month-segment'`：起点固定在 1、8、15、22 日，即
  **1–7、8–14、15–21、22 至月末**，第四段按当月长度收尾（28–31 天），所以一个月绝不会出现第五段。
  边界是半开的本地日历区间，第四段正好交接于次月 1 日本地零点，因此**不会把同一天算进相邻两段，末尾
  也不会重叠**。
- **每页 24 桶这条规则在每个粒度都不变**——`pageSize` 恒为 24，`pageCount = ceil(桶数 / 24)`，省略
  `page` 返回最新页，越界页码只夹取。图表下方那张表永远汇总**完整周期**，与粒度和翻页无关，因此同一
  请求下各桶之和等于表格合计。
- **0.2.4 历史行**——「上一段 / 下一段」每次走一个自然日或一整个自然周；日期字段是这一行里唯一的其他
  历史控件，位于最右端；周日属于由前一个周一开启的那一周。真正的图表分页是另一个内联控件，只在窗口
  确实超过一页 24 桶时才渲染（DST 回拨日是 24 + 1 两页）。
- **0.2.5 布局**——`div.dshmu-shell` 铺满主面板并且是唯一的竖向滚动容器，所以底部历史行与表格最后一行
  靠滚动就能到达；`div.dshmu-page` 在面板里**居中**（`max-width:960px; margin:0 auto`），而不是在视口里
  居中；`.dshmu-scroll` 保留表格的横向滚动；窄面板改用 `@container dshmu (max-width: 640px)` 压缩，原来的
  `@media` 规则继续作为兜底。
- **0.2.1 交互**——悬浮或聚焦会高亮某个点并给出千分位精确值（`1,234,567`）；点击可把它**固定**住，点空白
  处或按 **Esc** 取消； 放大的透明热区让小点也好点。固定只影响展示，绝不改动计数或所选窗口。

## 更新弹窗（0.2.6 → 0.2.11，始终是同一个包）

以上全部是**同一个包、同一条 bundle 行**（`@local/dsh-model-usage` / `dsh-model-usage`），替换 0.2.10，
0.2.10 替换 0.2.9 … 0.2.0 与 0.1.0。

| 版本 | 改了什么 | 依旧成立 |
|---|---|---|
| **0.2.12** | 只是打包发布：host 与 client 就是 0.2.11 的契约。发这一版只为让这份公开源码有自己的产物、双语下载入口和 CI。`0.2.11` 是在私有树里构建的、从未公开发布，这个版本号被刻意跳过——绝不重建、不再发布、也不替换。 | — |
| **0.2.11** | **不是纯客户端。** 页脚只剩一个「检查」，紧挨来源按钮，且所有来源都必须显式。`versions` 的 `dir` 变为必填：不带参数一律 `400 dir-required`，发生在读文件系统之前；不在允许列表内的目录 `403 dir-not-allowed`，发生在 `stat` 之前。新增**只读不扫描**的 `local-update/metadata`；`local-update/latest`——也就是原来的「检查最新本地版本」通道——**退役**为任意方法一律 `410`，并从客户端源码里删除。 | 弹窗打开时列表**为空**、**没有默认路径**、唯一那个「检查」是**禁用**的；打开、刷新、storage 事件都不会自动跑；三种显式来源 `dir` / `archive` / `remote`；`metadata` 给的允许根目录只作为「添加此目录」建议按钮出现，绝不自动加入。 |
| **0.2.10** | 纯客户端。折叠的来源区升级为独立的**来源管理弹窗**（source-manager modal）：每条已存地址占一行，每行右端各有一个「删除」，下面是一个紧凑输入框加「添加」。确认安装与回滚指引各自成为独立**子弹窗**，主列表保持挂载并保住滚动位置。 | 地址存在同一个有界键 `dshmu.update.sources.v1`（≤20 条、读出后再校验一次、含凭据 / `?query` / `#fragment` 的一律拒绝且永不落盘）；添加、打开、删除一行都不发网络请求。 |
| **0.2.9** | 当时只剩**一个地址输入框**，靠字符串形状判定类型，并加上**默认关闭**、由 Host 强制执行的远程通道（未开启时在读取请求体之前就 `503 remote-disabled`）。0.2.10 把这个单输入框下线，判定规则保留。 | 远程只接受归档链接；`github.com` 必须是精确的 `/owner/repo/releases/download/<tag>/<asset>.tgz` 形态，否则 `unsupported-form`，绝不猜测。 |
| **0.2.7** | 「更新（本地）」变成真正的弹窗，列出本机全部已校验归档、从最新到较早排序，逐行标注*可更新 / 当前 / 较旧*。 | 状态由客户端按 SemVer 计算，绝不信任文件名；*较旧*那一行**绝不直接安装**，只指向官方「先移除再安装」的回滚；打开列表本身从不安装任何东西。 |
| **0.2.6** | 新增只读的 `local-update/latest` 发现路由、「刷新」按钮对它的触发，以及它填进输入框的默认路径。 | 这条检查自己从不安装、也从不预览。**0.2.11 已让它退役**——此处只作为历史保留。 |
| **0.2.2** | 「更新（本地）」：填 DSH 主机侧绝对 `.tgz` 路径 → `POST /api/dsh-model-usage/local-update/preview` → 显式原生确认 → 只调一次 `installBundle`。 | 到 0.2.12 为止逐字节保留，包括拒绝一切不高于运行版本的归档，以及同路径的 `already-installed`。 |

**远程通道与它的上限**（`remoteUpdateEnabled`，默认关闭）：`POST /api/dsh-model-usage/remote-update/preview`
受 `remoteUpdateAllowedHosts` 约束（默认 `github.com` + `objects.githubusercontent.com`，精确主机名、不支持
通配符，配置了列表就是**整体替换**默认值而非追加），`remoteUpdateMaxBytes` 16 MiB，`remoteUpdateTimeoutMs`
15 000 ms，重定向最多 3 次且每一跳重新校验，配置了代理就明确拒绝而不是绕过；可选 `remoteUpdatePins`
把一个版本映射到某个 SHA256——pin 是**比对摘要**，不是签名，也不代表发布者可信。校验通过的字节写到
`$DSH_HOME/model-usage/remote`（目录 700），不解压、不执行；预览本身不安装任何东西，只有你的确认才会把
暂存的 `spec` 交给官方 `pluginManager.installBundle`。只读的 `GET /api/dsh-model-usage/remote-update/status`
仍留在 Host 上，但客户端既不调用它也不轮询它。

**预览路径边界（这份公开源码）。** `POST /api/dsh-model-usage/local-update/preview` 的 body 仍是
`{ "path": … }`，仍在同一登录栅栏之后，仍是同一套归档身份校验。这里收窄的是**它愿意打开哪条路径**：

| 归档必须满足 | 否则 |
|---|---|
| 位于 Host 已配置的归档根之一（行配置 `localUpdateArtifactRoot` → 环境变量 `DSH_MODEL_USAGE_ARTIFACT_ROOT` → 推导出的工作区 `artifacts` 目录） | `403 path-not-allowed` |
| 路径正好是 `<root>/v<semver>/local-dsh-model-usage<同一 semver 的>.tgz` | `403 path-not-allowed` |
| 该版本目录自带的 `SHA256SUMS.txt` 里有这个文件名，且记录的 SHA-256 与当前字节一致 | `422 sums-missing` / `422 digest-mismatch` |

`400` / `403` / `404` 只靠路径算术加最多两次 `lstat` 就能判定；两条 `422` 恰好相反，也照实写：能给出它们
说明归档字节已经被读进来，因为比对摘要就必须对这个文件做**哈希**。两条路径都不解压、不写入、不安装。
其余一切不变——统计路由、versions 扫描与答复形状、`metadata` 路由、两条远程接口连同其暂存目录 / 上限 /
pins、显式原生确认步骤，以及官方「先移除再安装」的回滚；没有新路由、没有新模块导入、没有新增出站调用点。
详见 [docs/DETAIL.md](docs/DETAIL.md)。

## 接口一览

```
GET  /api/dsh-model-usage/summary?period=total|month|week|day&tz=<IANA>
GET  /api/dsh-model-usage/summary?period=…&tz=…&chart=1[&page=N][&granularity=month|week|day]
GET  /api/dsh-model-usage/summary?period=day|week&tz=…&date=YYYY-MM-DD[&chart=1]
POST /api/dsh-model-usage/local-update/preview     { "path": … }   -> { spec, name, version }
GET  /api/dsh-model-usage/local-update/versions?dir=<允许根内目录>  -> { source, currentVersion, latest, versions, truncated }
GET  /api/dsh-model-usage/local-update/metadata                   -> 不扫描；`versions` 现在要求 dir 参数
GET  /api/dsh-model-usage/local-update/latest                     -> 410 已退役（0.2.6–0.2.10 的历史）
POST /api/dsh-model-usage/remote-update/preview                   -> 暂存的 file: spec，默认关闭
GET  /api/dsh-model-usage/remote-update/status                    -> 只读，客户端不调用也不轮询
```

不带 `date` 也不带 `chart` 时，统计响应是 `{ period, tz, enabledAt, generatedAt, totals, rows }`——与 0.1
同形；带 `date` 时追加 `{ date, windowStart, windowEnd, clipped }`；`chart=1` 追加 `timeline`，含 `unit`、
`page`、`pageCount`、`pageSize: 24` 与 `points`。每条路由都在 Web 登录与 Host/Origin 栅栏之后：被拒的请求
是空 body 的裸 401/403，其他方法 405，非法 `period` / `tz` / `date` / `at` / `granularity` 一律 400——都发生
在读账本之前。其余失败回答 `{ error, message }`，状态码 400/403/404/405/413/415/422/500。完整状态码表见
[docs/LOCAL-UPDATE.md](docs/LOCAL-UPDATE.md)。

## 范围与隐私

- 统计从启用那一刻开始，只记录启用之后发生的调用，绝不读取历史会话。采集字段只有用量元数据——时间戳、
  provider、模型 id、Token 计数。不记录提示词、对话内容、凭据，也不保存会话标识符。
- 数据只留在本机 `$DSH_HOME/model-usage/` 下（`usage.jsonl`、`state.json`），绝不写进 profile 目录，也只有
  发起请求的那个页面会去读它。翻阅历史只改变被查窗口：不改写、不回填、不删除账本。
- 本地更新读的是主机侧的绝对路径文件：不上传、不去远程拉取、也不新增运行时依赖。发现类路由只列 Host 自己
  归档根下已发布的包，绝不接受指向别处的路径。
- 过不了栅栏的请求在读任何数据之前就被拒；本仓库里没有任何东西会安装、启用、停用、重启或替换正在运行的
  服务。

## 升级 / 回滚

同一个包、同一行、账本路径与格式都不变：已有账本行（包括 unknown 那些）与原来的 `enabledAt` 原样读回，
不做迁移也不重置。0.1.0 … 0.2.12 已发布的 tarball 保持逐字节一致：升级不会移动、重命名、改写或删除任何
归档。官方顺序是**先移除、再安装**；回滚是同一条路径换上一个 tarball；新代码要生效仍需宿主重启。详见
[docs/UPGRADE.md](docs/UPGRADE.md)。

## 仓库、CI，以及验证到什么程度

生成物全部在仓库内部且已被 git 忽略（`dist/`、`artifacts/v0.2.12/`、`.cache/assembly/`）。构建、测试、打包
都不读取仓库之外的任何东西：没有相邻的旧 checkout，没有上级目录，没有绝对机器路径。首屏那张演示图同样只在仓库
里：`assets/` 不在 `files` 白名单内，所以重新打包出来的 tarball 会带着一个解析不出来的图片链接，已发布的
`v0.2.12` 压缩包里根本没有图片。要把它放进包内，就得同时改两处 post-pack 白名单——那是打包改动，必须走新版本
新 tag，绝不替换已发布的产物。

`.github/workflows/ci.yml` 在每次 push 与 pull request 上运行，`v*` tag 上再跑一次：干净检出 →
`check:base` → `build` → `test:all` → `pack:local` → 第二次 `npm test`（按 SKIP 计数）→ 换目录跑
`sha256sum -c SHA256SUMS.txt` → 把 locale 的 `meta.detail` 声明路径逐一对照**包内实际文件** → 溯源记录。
触发方式是分级的：PR（含 fork 的）、分支 push 与 `workflow_dispatch` **只做验证、不上传任何东西**；只有
名字等于 manifest 版本的那个 `v*` tag 被 push 时，才在最后一步把产物存成 workflow artifact。
`scripts/ci-gate.mjs` 每次运行都重新推导这个判定，一旦上传条件被放宽、某个 action 不再固定到完整 commit
SHA、或出现 `permissions: contents: read` 之外的权限就判失败。CI **不持有任何 secret**、不发 Release、不装进
任何 profile。

### 验证了什么，没验证什么

`npm run build` + `npm run test:all` 离线验证源码、组装出的 `dist/`、路由行为与弹窗的 DOM 约定。它们**不**
验证真实浏览器里的渲染像素、真实 profile 的安装、服务重启；而且本包刻意保持 `private: true`、不发 npm、
不进插件市场，所以没人观察过应用内详情页在两种界面语言下的样子。

**tarball 白名单是一项「打包之后」的检查**，不属于上面两条命令：`npm run pack:local` 先跑 `npm pack`，再用
`tar` 把归档清单与 `files` 白名单核对，通过后才写 `SHA256SUMS.txt`；`b4` 那三条归档断言只在
`artifacts/v0.2.12/` 已存在时才会执行。干净检出上它们明确报 SKIP，所以 `npm run pack:local` 之后要再跑一次
`npm test`，并把两次结果分开写：没跑过的打包检查只能算「未验证」，不能算通过。设计上跳过的入口
（`check:history`、`check:dsh`、`install-check`）按带原因的 SKIP 上报，绝不并入通过。发布历史尤其**在 CI 里
未验证**：前人归档的夹具是私有的。

## 文档索引

| 文档 | 讲什么 |
|---|---|
| [docs/DETAIL.md](docs/DETAIL.md) | 完整界面：路由、状态码、弹窗 DOM、信任闸门（DSH 应用内显示的就是它） |
| [docs/LOCAL-UPDATE.md](docs/LOCAL-UPDATE.md) | 本地更新流程、各类拒绝码与测试证据 |
| [docs/UPGRADE.md](docs/UPGRADE.md) | 对每一个被本版替换的版本给出安全替换顺序 |
| [docs/HISTORY.md](docs/HISTORY.md) | 0.1.0 … 0.2.10 已公布摘要，以及 `check:history` 怎么用它们 |
| [docs/THIRD-PARTY.md](docs/THIRD-PARTY.md) | 第三方与运行时义务，其中两项归属仍待确认 |
| [test/integration/README.md](test/integration/README.md) | 每条集成测试断言什么，哪些需要先有产物 |

**许可**——MIT，见 [LICENSE](LICENSE)。**包标识**——`@local/dsh-model-usage` 且 `private: true`：这是有意保留的，
因为包名对已经装着旧版本的人来说就是契约。文中没覆盖的问题请走 issue 列表。
