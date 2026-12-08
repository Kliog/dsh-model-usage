/**
 * dsh-model-usage — browser half (Client module), v0.2.11.
 *
 * 0.2.16 总量线**降级为普通的一条线**（只动趋势图里总量序列的取色、尺寸、线宽与图例字重；
 * Host 契约/请求通道/表格/小计算法/分页/图例口径/交互与碰撞裁决一律不变）：
 * - **不再有专属颜色**：0.2.13~0.2.15 那支走 `--dsw-alias-label-primary`、压过 12 色板的
 *   主题中性色 `TOTAL_COLOR` 删除。总量序列和普通序列一样从 `SERIES_COLORS` 取色，入口是
 *   `totalSeriesColor(usedColors)`：起点为 `TOTAL_SERIES_KEY` 自己的稳定哈希，再逐色让位，
 *   挑第一个**本页模型序列没用过**的色；12 色全占满就退回稳定起点。候选只看 `model.series`、
 *   完全不读 `hidden` ⇒ 勾选/取消任何图例都不会换色，也不会因「重色那条被隐藏」而临时变色。
 *   折线、节点、光环、图例色块共用这一个色。
 * - **不再有专属形状与尺寸**：总量点是**实心** `r = POINT_RADIUS` 的普通点，`fill = 序列色`，
 *   不带任何总量描边；空心环（`fill:none` + 半径 4.5 + 1.5 描边）整条删除。
 *   `TOTAL_POINT_RADIUS` 作为**别名与契约出口**保留（`UI_CONTRACT.radius.total` 与集成用例读它），
 *   值恒等于 `POINT_RADIUS`：将来谁再特化，先被这条相等性断言抓住。
 * - **不再有专属线宽与字重**：`.dshmu-total-line` 只剩 `pointer-events:none`（命中照旧走点自己的
 *   热区，线从来不是命中目标），线宽/端点/拐角全部继承 `.dshmu-series-line`；描边写法也从
 *   inline `style.stroke` 改回和普通线**同一个写法**（`stroke` 属性）。
 *   `.dshmu-legend-total .dshmu-legend-label{font-weight:600}` 删除，总量图例项与普通项同字重同填色。
 * - **身份与钩子一个不少**：`data-dshmu-total`、`dshmu-total-node/-point/-halo/-hit`、
 *   `TOTAL_SERIES_KEY`、`UI_CONTRACT.totalPoint`、`radius.total` 全部保留，只是从「样式差异」
 *   退化为「身份标记 + 选择器」；hover / focus / pin / Enter / Space / Esc、真实 0 与无上报空桶的
 *   分界（`totalBucketIsNode`）、整桶未知断开、`nearestPointAt` 等距先普通点、纵轴容纳总量线，
 *   逐条照旧。唯一被接受的可见副作用：同点精确重叠时，后追加的总量实心点会盖住模型点
 *   （0.2.15 靠空心环避免的那件事）—— 命中、Tab 顺序、tooltip 仍各自独立，普通点不会被吞掉。
 *
 * 0.2.15 总量节点与模型点同权（只动趋势图的建模出口与绘制，Host 契约/请求通道/表格/
 * 小计算法/分页/图例口径一律不变）：
 * - **总量线上色点**：0.2.13 那句「这条线没有圆点、没有热区、没有 tooltip」到此为止。
 *   总量序列的每一个**有值且有上报**的桶（`model.total.values[i]` 是有限数字，含报了 0
 *   的真实 0）都渲染
 *   一个与模型点结构完全相同的节点：同一个 `dshmu-point-node` + 光环 + 可见点 + r=11
 *   透明热区，同一个 `role=button` / `tabIndex=0` / `aria-pressed`，同一套 hover /
 *   focus / click 固定 / Enter / Space / Esc 取消，同一份「名称 · 时间 · 三位分组精确值
 *   tokens」文案骨架（`pointTooltipLabelText`）。单桶页那一个已知值照样画点。
 * - **只多一个身份标记，不少任何交互**：`data-dshmu-total="true"` 与
 *   `dshmu-total-point` 用来把它和模型点区分开；样式上的区别只是**形状**——总量点是
 *   空心环（半径 4.5、`fill:none`、描边走 `TOTAL_COLOR`），模型点是实心小圆，
 *   两者恰好同点时模型点从环心里透出来，谁也吞不掉谁。**这整套形状/尺寸/描边特化已在
 *   0.2.16 取消**（见文件顶部）：类名与 `data-*` 身份原样保留，形状回到与模型点完全相同的
 *   实心 `r = POINT_RADIUS`。
 * - **重叠裁决仍然偏向普通点**：总量点排在命中列表最后，且 `nearestPointAt` 显式规定
 *   等距时取非总量目标 ⇒ 指针落在一个模型点上时永远先选中那个模型；总量点离得近才选
 *   总量。键盘与 tooltip 两条通道都能各自选中总量点。
 * - **不新增任何「补出来的 0」**：`model.total.values` 只有 number 与 null 两态，没有
 *   undefined，所以总量序列根本不产生 synthetic 顶点；渲染仍走同一个
 *   `splitSeriesValues` 并跳过 `synthetic === true`，将来口径变了也不会把跨度补零画成点。
 *   整桶全未知（null）照旧断开、不画点、不进热区、不进 Tab 顺序。
 * - **真实 0 是节点，无请求的补零不是**：`buildTotalSeries` 多带一个 `reported[]`
 *   （该桶至少有一条模型上报）。`totalBucketIsNode` = 「数值已知」且「reported 为真」：
 *   报了 0 的桶 ⇒ 真实 0，节点照旧可点可聚焦；一条上报都没有的空桶 ⇒ 数值仍是 0、
 *   总量线照旧贴着 0 走过去（0.2.13 口径一字不改），但**不**画点、**不**进热区、
 *   **不**进 tooltip、**不**进 Tab 顺序，免得把「这一小时没人请求」读成「这里有个可查的用量」。
 * - **部分未知的总量点带自己的提示**：`chart.totalPointPartial` 追加在 tooltip 与
 *   aria-label 末尾（`data-dshmu-total-partial="true"`），说明这个数只是下界。
 * - **清理口径不变**：翻页、图例开关（含总量自己那条）、换 timeline 对象都照旧丢弃
 *   hover/focus/pin；总量图例关掉之后它的点既不可命中也不可聚焦，幽灵提示活不过一次渲染。
 *   总量数值依旧与图例隐藏无关，空态与 `chart.modelsHidden` 提示一字不改。
 *
 * 0.2.13 趋势图：确认 0 走线 + 独立总量线（只动图表建模/绘制与 chart.* 词典，
 * Host 契约、请求通道、表格、小计算法、分页一律不变）：
 * - **缺席不再断线**：同一个 provider×model，在两个已知数值点之间夹着的桶只要
 *   「已被观测但没有这个序列的上报」（`values` 里该下标是 undefined），折线就按 0
 *   走过去（`splitSeriesValues` 产出 `synthetic: true` 的顶点）。这正是「那几个小时
 *   确实没有请求」的事实，而不是外推。
 * - **不外推、不越页**：首个已知点之前、末个已知点之后的缺席不补 0；启用前／未来／
 *   另一页的桶根本不在 `timeline.points` 里，所以既不会被画也不会被连接。
 * - **显式 null 仍然断开**：`totalTokens === null`（有请求、Token 未知）依旧把序列切成
 *   两段，绝不跨越 null 补 0，也不产生圆点／热区／tooltip。
 * - **零新增可聚焦元素**：补出来的 0 只是折线顶点，不生成 `<circle>`、不进入
 *   `collectPointHitTargets`、不进 tooltip 与小计 ⇒ Tab 顺序、热区数量、
 *   `chart.aria` 的节点数与改动前逐字一致。
 * - **总量线**（`model.total`）：逐桶把所有 provider×model 已上报的 Token 求和。
 *   · 不受图例隐藏影响（建模只看 timeline，`hidden` 完全不参与），隐藏任意模型、
 *     甚至隐藏全部模型，它的形状与数值都不变；
 *   · 只加已知值；桶里混有未知上报 ⇒ 数值是「已知下界」，图例下方一条
 *     `chart.totalPartial` 明说这些桶不完整（`data-dshmu-total-partial`）；
 *   · 整桶全未知 ⇒ null ⇒ 该处断开，绝不画成 0；桶被观测但一条上报都没有 ⇒ 0；
 *   · 独立图例开关（`data-dshmu-total="true"`）与独立无障碍名；颜色**不**再独立——
 *     0.2.13~0.2.15 用主题中性色 `TOTAL_COLOR` 压过 12 色板，0.2.16 起和普通序列一样从
 *     `SERIES_COLORS` 取色（见文件顶部）；0.2.13 当时**不**画圆点、**不**进热区，
 *     0.2.15 起总量点与模型点同权（见本段开头）；
 *   · 纵轴 `model.y` 现在同时容纳总线（否则上线即被裁到画布外），且与 `hidden`
 *     无关 ⇒ 勾选/取消图例不会让轴跳动；表格合计与分页不受影响。
 *
 * 0.2.11 唯一「检查」+ 全显式来源（只动更新弹窗、它的子弹窗与页眉提示；统计页/图表/表格照旧）：
 * - **一个页脚、一个「检查」**。页脚右侧只剩相邻的两个按钮：「更新来源与自定义路径」+「检查」
 *   （[data-dshmu-update-action="sources"] / [data-dshmu-update-action="check"]）。
 *   重复的检查入口全部下线：
 *   · 「检查最新本地版本」按钮 + 它整块说明区（0.2.6 的 latest 通道）—— 该路由在 0.2.11 Host 上
 *     已 410 retired，客户端不再有任何一处调用它，也不再有任何一处填「默认路径」；
 *   · 「重新读取版本列表」按钮 —— 它和「检查」做的是同一件事，只留「检查」；
 *   · 弹窗顶部的说明性大段落（update.dialogDesc）、`update.listNote`、`update.runNoInstall`
 *     这类「只读取不安装」的重复解释块；主弹窗不再挂 aria-describedby。
 * - **绝不隐式扫描**：打开弹窗、刷新统计、localStorage 变化（本文件不注册任何 storage 监听）、
 *   普通浏览、自动刷新、可见性变化 —— 都不发 GET local-update/versions（无 dir）、
 *   不发那条已 retired 的只读最新包 GET、不发任何 preview/remote 请求。Host 侧无参 versions 现在
 *   直接 400 dir-required，双方都不会退化成「默认本机目录扫描」。
 * - 零条已保存来源 → 空列表 + 一句「先添加来源」（[data-dshmu-update-empty="no-sources"]），
 *   并且唯一的「检查」按钮 disabled（[data-dshmu-check-enabled="false"]）。
 * - 「检查」**只**逐条访问用户显式添加并保存的来源，串行、一次一笔、迟到丢弃、不自动重试：
 *   · `dir` 宿主机绝对目录 → GET /api/dsh-model-usage/local-update/versions?dir=<绝对目录>
 *     （Host 逐个校验归档后列出；参数名是 dir，不是 path）；
 *   · `archive` 宿主机绝对 .tgz 路径 → POST /api/dsh-model-usage/local-update/preview {path}；
 *   · `remote` https 归档地址 → POST /api/dsh-model-usage/remote-update/preview {url}。
 *   三类来源的既有安全边界一字不改：目录不是宿主机绝对路径就不提交；远程仍默认关闭
 *   （remoteUpdateEnabled）、仍只走 Host 同源路由、浏览器永不直连；预览仍只认宿主机归档。
 * - 来源被**编辑或删除**时，那一行来源在检查中产生的结果行随之精确剔除
 *   （按 [data-dshmu-source-value] 匹配），其它来源的行保留；汇总数字按剔除后的重算。
 * - **迁移不注入默认来源**：仍用同一个 localStorage 键 `dshmu.update.sources.v1`
 *   （{version:1,items:[…]}，≤20 条），读取时按放宽后的三态重新校验 —— 合规的用户条目留下、
 *   不合规的只计数丢弃；绝不写入宿主机默认产物目录、绝不写入 Host 的 allowedRoots、绝不补一条默认。
 *   Host 的 allowedRoots 只在来源管理子弹窗里渲染成「添加这个目录」的建议按钮，用户点一下才算添加。
 * - 「正在运行的版本」改用**不扫描的元数据**：GET /api/dsh-model-usage/local-update/metadata
 *   （Host 侧零文件系统访问）。只在第一次打开弹窗时取一次、安装成功后再取一次；
 *   不轮询、不排定时器、不在统计刷新时取。元数据不可用时列表照常，只是行判定为 unknown 且禁用安装。
 * - 子弹窗层级与确认流程与 0.2.10 逐字一致：newer 行 → 「确认本地更新」子弹窗（确认更新／返回），
 *   older 行 → 官方回滚说明子弹窗（知道了）；背景 inert、Esc 只关最上层、焦点归还那一行；
 *   安装 RPC 永远只在显式「确认更新」之后收到那份经校验的 spec，而且该行必须来自一次
 *   显式「检查」并且它所属的来源仍然在已保存列表里。
 *
 * 0.2.10 多来源管理 + 分层弹窗（其中「默认本机列表」那一笔与「重新读取版本列表」按钮已在
 * 上面的 0.2.11 里下线；串行、合并、子弹窗与确认链路原样沿用）：
 * - 主弹窗底部（footer）只有右侧相邻的两个按钮：
 *   · 「更新来源与自定义路径」→ 打开独立的来源管理子弹窗（多行持久地址，每行右侧一个「删除」，
 *     下方一个紧凑输入框 + 「添加」）；
 *   · 「检查」（最右）→ 手动串行检查：全部「可识别」的地址，逐条 await，
 *     成功结果安全合并进显示的版本列表，失败逐条报告，部分失败不影响成功项。
 *   折叠区（0.2.9 的单输入框 <details>）随之下线：地址是「管理」的对象，不再是一行临时输入。
 * - 持久化只在浏览器本机 localStorage 的一个带作用域 key 里：`dshmu.update.sources.v1`，
 *   最多 20 条，单条沿用既有 4096/2048 上限；写入前与读取后都重新校验，含凭据（user:pass@）、
 *   query（?…）、fragment（#…）、空白/控制符、非 https，以及既不是宿主机目录、也不是宿主机
 *   .tgz 归档、也不是 https 归档链接的一律拒绝并只计数 ⇒ 凭据与 query token 永不落盘。
 *   添加/打开/删除三个动作零网络。
 * - 「检查」只走既有同源路由与既有响应字段：POST local-update/preview {path}、
 *   POST remote-update/preview {url}，列表路由永远带显式 dir（见上面的 0.2.11）。
 *   0.2.10 的两处隐式通道（无参列表读取、「问 Host 要最新本机包」的那条只读 GET）
 *   连同 Host 侧那条可选的能力探测读取，在 0.2.11 客户端里一处都不再调用。
 *   打开弹窗/刷新统计永不触发远程请求；远程预检只在用户点「检查」时发出；一次在途一笔；
 *   单次最多 20 条候选；迟到结果按 token 丢弃；不排定时器、不自动重试、绝不安装。
 * - 合并进列表的每一行只接受 Host 权威回执的 name/version/spec：name 必须是本包、版本必须严格
 *   SemVer、spec 必须是「本机暂存件/本机存档」规格（isStagedArchiveSpec）；不合法只计数不进 DOM；
 *   与本机列表同路径去重；显示上限 200 行。安装 RPC 永远只在确认子弹窗里显式「确认更新」之后，
 *   收到的也只会是那份经校验的 staged/本机 spec。
 * - 版本行 Install 不再是内联区块：newer → 独立确认子弹窗；older → 独立回滚指引子弹窗
 *   （只说明官方 remove → install 旧 tarball 的顺序，绝不降级安装）。子弹窗期间主弹窗 inert、
 *   背景不可交互、Esc/遮罩只作用于最上层；主列表保持挂载（滚动位置与行不重建），
 *   子弹窗关闭时焦点归还给那一行的安装按钮。
 * - Host 契约、默认本机版本列表、最新/当前/较旧标签、统计页与 0.2.8 粒度、远程默认关闭
 *   （remoteUpdateEnabled）与全部安全边界一律不变；本文件不新增任何网络调用面。
 *
 * 0.2.9 折叠区精简 + 单输入框自动识别（0.2.10 起折叠区下线，识别与预检链路原样沿用）：
 * - 用户反馈：更新弹窗里红框标注的那块太杂。折叠区里从此只有
 *   一个输入框 + 必要提示 + 操作（对照 DSH 官方 Plugins → Add plugin：单个 spec 输入框、
 *   一行短句提示、一个主操作），其余全部删掉：
 *   · 删「更新来源」单选（本机目录 / 自定义路径 两个 radio + role=group + sourceHint）；
 *   · 删重复说明（update.hint 与 update.packageFixed 两条都在讲「只替换本包」）；
 *   · 删只读路径行（.dshmu-update-root：Host 扫描根的 label + <code>）；
 *   · 删禁用的 GitHub 占位按钮（.dshmu-github-toggle + githubPlanned 文案）。
 *   state.source / controller.setSource 随之删除：来源不再由用户选，而是由输入内容识别。
 * - 自动识别 classifyUpdateSource(value)（纯字符串判断，不发任何请求、不排任何定时器）：
 *   · 'local'  = DSH 宿主机绝对路径且以 .tgz 结尾 → 走 0.2.2 起的同一条链路：
 *     POST /local-update/preview → phase 'confirm' → 用户显式确认 → 官方 installBundle；
 *   · 'remote' = GitHub / 其它 https:// 仓库地址（含裸 github.com/owner/repo）→ 同弹窗、
 *     同一条步骤：用户点「检查」才 POST /api/dsh-model-usage/remote-update/preview {url}
 *     （同源；浏览器永不直连 GitHub，也永不调用 Host 那条可选的能力探测路由）。
 *     Host 自己下载、自己校验，200 回答权威 {spec,name,version,source,archive}，其中
 *     spec 是「本机暂存好的那份已校验存档」的 file: 规格；phase 同样进 'confirm'，
 *     确认区与本机链路逐字同形，只显示 Host 返回的 name/version/spec，绝不回显地址原文
 *     （也绝不声称签名或外部核验）。用户显式确认之后才走官方
 *     pluginManager.installBundle(preview.spec, {enabled, requestId, expected:{name,version}})
 *     —— 与本机链路逐字同形的唯一 RPC。
 *     客户端从不自己拼 spec、从不自己 fetch/复制/下载任何东西，也不参与「新不新」判定
 *     （那是 Host 权威，远程 422 not-newer 只是短句之一）。
 *     用户输入的那串原文永不进安装 RPC，也永不进本机预览端点；裸 github.com 形态在提交前
 *     归一为 https:// URL，绝不让裸串出门；
 *   · 'invalid' = 其它任何值 → 不提交：按钮 disabled、Enter 无动作、controller 再兜一层，
 *     不写 error 通道，只显示一行短提示说明接受哪两种格式（绝不铺长篇错误）。
 * - 无点击 = 零网络：识别、展开折叠区、打开弹窗、刷新统计都不碰远程通道；远程预检只在
 *   用户显式点「检查」/在输入框按 Enter 时发出，同一次只允许一笔在途，永不自动重试、
 *   不排任何定时器（Host 侧另有 20 秒去重窗口，客户端不依赖它）。
 * - 官方插件页导航（pluginNavigation）仍是「事后核对」的入口：done / failed / cancelled /
 *   unknown 之后的「在插件页查看」照旧（0.2.7 行为），远程确认区另加同一个次要入口作为
 *   官方方式的备选说明。这里没有自动跳转、没有代用户安装，也没有任何网络动作。
 * - 逐字保留、不做任何改动：默认本机版本列表与 新/当前/较旧 标记、SemVer 归类、
 *   「重新读取版本列表」与列表节流/合流、0.2.6 的 latest 检查与默认路径填充、
 *   older 行「只说明官方回滚、绝不实际安装」、弹窗焦点接管与 Esc/遮罩规则、
 *   统计页四档周期、趋势图与 0.2.8 粒度开关、分页与历史导航、自动刷新。
 *
 * 0.2.8 时间粒度（只动趋势图，表格与请求通道不变）：
 * - timeline.unit 扩展为 'month' | 'month-segment' | 'week' | 'day' | 'hour'，
 *   未知 unit 与 0.2.7 一样整条 timeline 置 null（表格照常渲染）。
 * - 刻度文案按桶跨度给「完整区间」：
 *   · week = 周一到周日 7 天，轴上 MM-DD~DD / MM-DD~MM-DD，title/aria/tooltip 是
 *     `2026-11-02 ~ 2026-11-08`（含末日，不是次日 00:00）；
 *   · month-segment = 每月最多四段 1–7、8–14、15–21、22–月末，第四段止于月末，
 *     绝不把月末那天重复或裁成下月；
 *   · month/day/hour 的既有文案逐字不变（0.2.7 的断言继续成立）。
 *   跨度终点由客户端按 start + unit 推导，Host 不需要额外字段。
 * - 小时轴 22:00/23:00 重叠修复：刻度不再固定「每 N 个 + 强行补最后一个」，
 *   而是先按本页实际最宽文案算出最小间距，再选下标；末位刻度永远显示，
 *   与它挤在一起的那个改为不显示（必要时连续让位）。24 个数据点、折线、
 *   热区、tooltip 一个不少，只是少画一条会压字的文字；其它 unit 与更窄/更宽
 *   文案（月 7 字、周/段 8~11 字）走同一套估算，窄画布同样不重叠。
 * - total 新增图表粒度开关 month|week|day（默认 month，会话内保留，不落存储）：
 *   · 只作用于趋势图；表格永远是当前周期全量；
 *   · 默认值不发参数（首屏 URL 与 0.2.7 完全一致），偏离默认才带 granularity=；
 *   · 切粒度 = 回最新页（page 省略），缓存键带上粒度，在途请求照旧中止 + 序号防串台，
 *     刷新仍然只刷当前 (period, date, page, granularity) 这一格。
 * - 分页行只在 pageCount>1 时出现（total 的粒度行本身常驻）。
 *
 * 形态契约（与 usage-assemble-v1 对齐）：
 * - 本文件是 CJS 工厂体 + 可擦除 TS 类型：构建时由 node:module.stripTypeScriptTypes
 *   擦除类型后原样内联进 window.__ModuleLoader__.load({ id, factory(require){ ... } })。
 * - 因此没有 import/export 语句；唯一运行时 require 是 `require('react')`；
 *   末尾用 exports.inject / exports.apply 暴露插件入口。
 * - ModuleLoader id、package.json、打包均由装配侧负责；本文件不写 window.__ModuleLoader__。
 *
 * 页面契约：
 * - sidebar.panellist：id='model-usage'，order=20；
 * - main（keyed root）：key='model-usage'，主区独立统计页；
 * - shell.overlay（list root）：id='dshmu-local-update'，只承载 0.2.7 的本地更新弹窗
 *   （未打开时不渲染任何节点）；
 * - 数据：同源 GET /api/dsh-model-usage/summary?period=total|month|week|day&tz=<IANA>&chart=1[&page=N]
 *   日/周可选 date=YYYY-MM-DD；total 可选 granularity=month|week|day（默认 month ⇒ 省略参数）；
 *   响应可带 { date, windowStart, windowEnd, clipped }。
 *   响应 { period, tz, enabledAt, generatedAt, totals, rows, timeline? }；
 *   timeline = { unit:'month'|'week'|'month-segment'|'day'|'hour', page, pageCount, pageSize:24,
 *                points:[{ start: ISO, values:[{ provider, model, totalTokens, requests, unknownRequests }] }] }。
 *   chart=1 默认开启；page 省略表示最新页，只有回看旧页时才显式传 page。
 * - 页面：四档周期都在表格上方显示折线趋势；每 provider×model 一条线；图例只影响图。
 *   0.2.13 起同一张图上再叠一条「总量（本页逐桶）」线：逐桶汇总所有模型已上报的
 *   Token，不受图例隐藏影响，也不进表格合计/分页的口径。
 *   每页最多 24 个时间节点；1 点居中、2 点两端、3 点左中右、更多均匀重排。
 * - 数值：图纵轴/图小计/表格 Token 值使用十进制 K/M/B/T、最多 2 位小数并裁尾零；
 *   title/aria/图表 tooltip 保留精确整数并按三位逗号分组（formatExactGrouped）；
 *   requests 保留千分位格式；缺失一律「未知」，绝不显示为 0。
 * - 交互（v0.2.1）：每个已知点有 r=3 可见点、r=7 光环、r=11 透明热区；
 *   hover/focus 高亮并显示精确 tooltip；点击固定，同点再点/空白/Esc 取消；
 *   Enter/Space 等同点击，Tab 可逐点聚焦。点击只改组件本地 UI 状态。
 * - 本地更新（v0.2.2）：统计页 header 刷新按钮后的「更新（本地）」打开页内面板；
 *   POST /api/dsh-model-usage/local-update/preview { path } 只预览宿主机 .tgz，
 *   成功 { spec, name, version }；确认后走官方 pluginManager.installBundle，
 *   带 enabled/requestId/expected。客户端不拼 spec、不自写安装、不自动重启。
 *   无插件管理时统计页照常可用，预览仍可检查，确认会显示明确错误。
 * - 本机新版检查（v0.2.6 的历史说明；**0.2.11 整条通道已删除**：Host 对任何方法都回答
 *   410 retired，本文件不再出现那条路由的字符串）：当年它是「只读地问 Host 要一份
 *   { update: null | { path, spec, name, version } }」，触发点是首屏、刷新和面板补一次，
 *   并在用户从未编辑路径时填默认路径，页眉还有一枚 role=status 的轻量提示。
 *   0.2.11 用两样东西替代：不扫描的 GET local-update/metadata（运行版本 + 允许目录），
 *   以及页脚唯一的「检查」。页眉提示、检查最新按钮与默认路径填充一并删除。
 * - 本地版本列表 + 真弹窗（v0.2.7，只加不改统计契约）：
 *   · GET /api/dsh-model-usage/local-update/versions
 *     → {source:{kind:'local',path:string|null},currentVersion:string,
 *        versions:[{path,spec,name,version}],truncated:boolean}。逐字段严格校验：
 *     name 必须是本包、path 必须是宿主机绝对路径、spec 必须是绝对/file: 的 .tgz、
 *     两个版本号都必须是严格 SemVer；不合法的**单行**被丢弃并计数（dropped），
 *     绝不进入 DOM；信封本身不合法才判 versions-protocol。错误码只进 versions 通道。
 *   · 「新/旧/当前」由客户端按 SemVer 优先级判定（compareSemverText）：先 major/minor/
 *     patch，再按 semver §11 比较预发布标识（数字按数值、数字 < 字母、逐段比较、
 *     段少者小），构建元数据一律忽略；有预发布 < 无预发布。
 *   · 弹窗：更新面板不再是页内 region，而是 DSH 官方 shell.overlay 槽里的真弹窗
 *     （role=dialog + aria-modal + aria-labelledby + 遮罩 + 焦点进入/归还 + Tab 圈定 +
 *     Esc 关闭；安装/取消中不响应关闭）。注册在 apply() 里，页面本体不受影响。
 *   · 折叠区（0.2.7 原文；控件形状已被上面的 0.2.9 精简取代，链路不变）：0.2.7 曾把
 *     来源单选、只读扫描根与 GitHub 占位一起折进 <details>；0.2.9 起那里只剩一个输入框。
 *     列表读取本身、逐字段校验与 dropped 计数完全不变。
 *   · 每一行右侧唯一的安装按钮：current → disabled；older → 只解释官方回滚
 *     （插件页先 remove 当前版本、再 install 归档的旧 tarball 这一官方顺序），
 *     绝不 preview、绝不 install、绝不尝试降级；newer → 复用既有「预览 → 显式确认 →
 *     官方 pluginManager.installBundle」链路，确认之前永不调用 RPC。
 *   · 「刷新最新」（0.2.6 的 latest 通道）与全部统计控件（刷新/标签/图/表/日期导航/
 *     自动刷新）逐字保留；列表读取有自己的合流与节流，不排定时器、不轮询。
 * - 历史导航（v0.2.4，取代 0.2.3 的顶部历史条）：
 *   · 窗口标签行只剩四个标签本身，没有任何 history 控件；
 *   · 日/周图的页脚那一行 = 左侧「上一天/下一天」「上一周/下一周」＋（仅 pageCount>1 时）
 *     真正的图表翻页 ＋ 最右端唯一的 <input type=date>；无徽标、无可见日期文字、
 *     无区间说明、无“今天/本周”按钮；
 *   · 「下一段」到达今天/本周即回到实时窗口（请求不带 date）并在此禁用；
 *     「上一段」在目标整段早于 enabledAt 时禁用，enabledAt 未知时保持可用；
 *     空账本或 timeline 缺失时同样渲染（0.2.4 用空的一页兜底），控件永不消失；
 *   · total/month 的页脚与 0.2.2/0.2.3 完全一致，不做任何历史导航；
 *   · 文案统一走 createTranslator；宿主 locale 未命中会原样回吐 key（0.2.3 装到
 *     真实 DSH 上露出裸 history.* 就是这条路径），safeTranslate 识别后回退内置词典。
 * - 布局（v0.2.5，只改外层壳与样式，不改任何 DOM 语义）：
 *   · 根元素是 .dshmu-shell，它是 DSH 主面板唯一的 flex item（见下）：占满面板高度，
 *     并且是页面上唯一的竖向滚动容器 —— 头部/标签/图/表/脚注作为一个整体上下滚动，
 *     表格不再有内部定高滚动区，最后一行永远能滚到；
 *   · 内容列 .dshmu-page 用 max-width + margin:0 auto 在「主面板」里水平居中
 *     （不是视口：侧边栏/右栏会分掉视口宽度），与 DSH 同槽位的 Plugins、
 *     Automation tasks 页面同一套做法；
 *   · 表格容器的横向滚动（.dshmu-scroll{overflow-x:auto} + 表 min-width）原样保留；
 *   · 窄屏断点改用容器查询 @container dshmu（以主面板实际宽度为准），
 *     同时保留 @media (max-width:640px) 作为不支持容器查询的浏览器的兜底。
 */

'use strict';

const React = require('react');
const createElement = React.createElement;
const useState = React.useState;
const useEffect = React.useEffect;
const useMemo = React.useMemo;
const useCallback = React.useCallback;
const useRef = React.useRef;

/* ------------------------------------------------------------------ *
 * 常量与协议
 * ------------------------------------------------------------------ */

/** 侧边栏面板 id，与 main 键控面板 key 同串。 */
const PANEL_ID = 'model-usage';
/** 排序：官方 plugins=0、schedules=10；20 排在其后、固定『更多』之前。 */
const PANEL_ORDER = 20;
/** 与后端共享的同源统计端点。 */
const ENDPOINT = '/api/dsh-model-usage/summary';
/** 本地更新预览：仅校验宿主机 .tgz 并返回官方安装可用的 spec/name/version，不安装。 */
const PREVIEW_ENDPOINT = '/api/dsh-model-usage/local-update/preview';
/**
 * 0.2.11：不扫描的元数据通道（同源 GET，Host 侧零文件系统访问）。
 * 回答「正在运行的是哪个版本」与「哪些目录被允许作为显式来源」，
 * 因此版本列表的新旧判定不再依赖任何目录扫描。
 */
const METADATA_ENDPOINT = '/api/dsh-model-usage/local-update/metadata';
/**
 * 0.2.7 起就存在的只读列表路由；0.2.11 只接受**显式**的宿主机目录参数：
 * GET /api/dsh-model-usage/local-update/versions?dir=<绝对目录>。
 * 无 dir 的调用在 0.2.11 的 Host 上是 400 dir-required，本客户端永不那样调用。
 */
const VERSIONS_ENDPOINT = '/api/dsh-model-usage/local-update/versions';
/** 0.2.11：目录来源的查询参数名（Host 冻结的口径：param 是 dir，不是 path）。 */
const VERSIONS_DIR_PARAM = 'dir';
/** 0.2.11：元数据里最多采纳的允许目录数；超出只计数，绝不多渲染。 */
const ALLOWED_ROOTS_MAX = 20;
/** 0.2.11：Host 允许目录的三种出处；其它值按不合法丢弃。 */
const ALLOWED_ORIGIN_SET: Record<string, boolean> = { config: true, env: true, workspace: true };
/** 0.2.7：Host 目前唯一真实可用的来源。GitHub 只是占位文案，不是这个值。 */
const UPDATE_SOURCE_KIND = 'local';
/**
 * 0.2.9：短提示的稳定 id。0.2.10 起它住在来源管理子弹窗里，
 * 指向新增输入框下方那一行「这条地址会被怎么对待」。
 */
const UPDATE_HINT_ID = 'dshmu-local-update-hint';
/**
 * 0.2.9：远程仓库地址的只读预检端点（同源 POST）。浏览器永不直连 GitHub：
 * Host 自己下载、自己校验，并回答「是不是本包、哪个版本、可安装规格是什么」。
 * 契约（与 src/host 的 REMOTE_UPDATE_PREVIEW_PATH 逐字一致）：
 *   请求 application/json，键集合恰好 {url}，url ≤2048、无控制符；
 *   200 {spec,name,version,source:{kind:'remote',host,path},archive:{filename,bytes,sha256}}；
 *   非 200 {error:<受限 code>,message:<固定短句>}。
 * Host 另有一条可选的能力探测读取（远程状态），本客户端不调用它：没有用户点击就没有任何请求，
 *   文案也不依赖它。
 */
const REMOTE_PREVIEW_ENDPOINT = '/api/dsh-model-usage/remote-update/preview';
/** 0.2.9：远程预检的请求体字段名。本机预览用的是 path，两者永不互换。 */
const REMOTE_PREVIEW_FIELD = 'url';
/**
 * 0.2.13：GitHub Releases 来源的两条同源路由（宿主 lane repo213-host 注册，
 * 口径见 workspace 根 contract-213-releases.md §1/§4/§5/§7）。
 * 触发点只有两个，都在用户手上：显式「检查」/显式「加载更多」→ …/releases；
 * 某个可安装 tag 上的「安装」→ …/release-preview。
 * 两条都只有 POST：没有 GET 形态、没有页面加载调用、没有轮询、没有自动重试，
 * 列表期间 Host 也绝不下载任何资产（contract §5：listing 里永远没有 spec）。
 */
const REMOTE_RELEASES_ENDPOINT = '/api/dsh-model-usage/remote-update/releases';
const REMOTE_RELEASE_PREVIEW_ENDPOINT = '/api/dsh-model-usage/remote-update/release-preview';
/** 0.2.13：列表/预览的请求体键集合，逐字与 Host 一致，不多不少。 */
const REMOTE_RELEASES_REPO_FIELD = 'repo';
const REMOTE_RELEASES_PAGE_FIELD = 'page';
const REMOTE_RELEASE_PREVIEW_TAG_FIELD = 'tag';
/** 0.2.13：仓库 slug 语法（contract §2 一字不差），规范形态一律小写。 */
const GITHUB_REPO_SLUG_RE = /^[a-z0-9._-]{1,100}\/[a-z0-9._-]{1,100}$/;
/** 0.2.13：规范仓库地址 —— 仅此一种 URL 形态算「仓库」：没有多余路径、query、fragment、凭据、端口。 */
const GITHUB_REPO_URL_RE = /^https:\/\/github\.com\/([A-Za-z0-9._-]{1,100})\/([A-Za-z0-9._-]{1,100})(?:\.git)?$/i;
/** 0.2.13：裸 github.com/owner/repo（www. 与 .git 尾巴、结尾斜杠都可以有）指的是同一个仓库。 */
const GITHUB_REPO_BARE_RE = /^(?:www\.)?github\.com\/([A-Za-z0-9._-]{1,100})\/([A-Za-z0-9._-]{1,100})(?:\.git)?\/?$/i;
/** 0.2.13：一段仓库名的形状；裸 owner/repo 只有在「不像主机名、不像归档」时才算仓库。 */
const REPO_SEGMENT_RE = /^[A-Za-z0-9._-]{1,100}$/;
/** 0.2.13：release tag 语法（contract §2）：无空白无控制符，且必须是 v<严格 semver> 或 <严格 semver>。 */
const RELEASE_TAG_RE = /^[A-Za-z0-9._-]{1,128}$/;
const RELEASE_TAG_VERSION_RE = /^v?(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*)?$/;
/** 0.2.13：Host 若没有回显 `limits.maxPages`，按客户端硬上限对待（宿主 lane 已把上限定为 20）。 */
const RELEASE_PAGE_HARD_MAX = 20;
/** 0.2.13：一条仓库来源最多渲染的行数（与 Host 的 perPage=100 同阶；超出只计数并说明）。 */
const RELEASE_ROWS_PER_SOURCE_MAX = 100;
/** 0.2.13：一行最多采纳的 reason 短码数；再多只计数，绝不把长文挤进表格。 */
const RELEASE_REASONS_MAX = 8;
/** 0.2.13：列表里 pagination 四种取值；其它一律折成 'link-invalid'（更保守的那一侧）。 */
const RELEASE_PAGINATION_SET: Record<string, boolean> = {
  'link-validated': true,
  'link-invalid': true,
  'link-absent': true,
  'not-requested': true,
};
/** 0.2.13：预览回执里 digest.basis 的取值。校验和旁文件（SHA256SUMS.txt）是安装的必备前提，
 * 所以 Host 只会回答 'sums+api' 或 'sums'；'api' 单独出现按不合法丢弃（宿主 lane 已冻结这一点）。 */
const RELEASE_DIGEST_BASIS_SET: Record<string, boolean> = {
  'sums+api': true, 'sums': true,
};
/** 0.2.13：资产展示名的形状（Host 已消毒；这里只做二次消毒，不是白名单业务判定）。 */
const RELEASE_ASSET_NAME_RE = /^[A-Za-z0-9._@+-]{1,200}$/;
/** 0.2.13：仓库 slug 的原始输入上限。 */
const RELEASE_REPO_MAX_LENGTH = 512;
/** 0.2.9：宿主机路径的既有上限（与 isHostAbsolutePath 同口径）。 */
const UPDATE_PATH_MAX_LENGTH = 4096;
/** 0.2.9：Host 对远程 URL 的硬上限；超长一律不提交，不做半截请求。 */
const UPDATE_REMOTE_MAX_LENGTH = 2048;
/**
 * 0.2.9：「看起来是归档」的后缀识别 = .tgz/.tar.gz（允许 npm 的 #fragment 尾巴，
 * 与 isInstallSpec 的口径一致）。它只用来把归档形态从「目录」里排除，以及对 Host
 * 回执规格的形状复检；识别只用正则，绝不访问网络，也绝不打开文件。
 * 可保存/可检查的本机归档行只认 .tgz，见 LOCAL_ARCHIVE_ROW_RE。
 */
const LOCAL_ARCHIVE_RE = /\.(?:tgz|tar\.gz)(?:#.*)?$/i;
/**
 * 0.2.11 公开候选：一条本机归档来源必须以 `.tgz` 结尾（大小写与 Host 的
 * ARTIFACT_FILE_PATTERN 完全一致，`x.TGZ` 也一样不会进列表）。Host 的严格布局
 * （<允许根>/v<semver>/local-dsh-model-usage-<同 semver>.tgz）不接受任何 .tar.gz 拼写，
 * 那种路径只会在预览里得到 403 path-not-allowed，所以这里就不让它可以被保存或被检查。
 * 远程来源不受影响：https 归档链接仍以 .tgz/.tar.gz 两种拼写为准（Host 侧未变）。
 */
const LOCAL_ARCHIVE_ROW_RE = /\.tgz(?:#.*)?$/;
/** 0.2.9：https URL 的最小形状：有主机名、有至少一段路径，中间不许有任何空白。 */
const HTTPS_URL_RE = /^https:\/\/[A-Za-z0-9._-]+(?::\d{1,5})?(?:\/\S*)?$/;
/** 0.2.9：裸 github.com/owner/repo（无协议）——提交前归一为 https://，裸串从不出门。 */
const GITHUB_BARE_RE = /^(?:www\.)?github\.com\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+(?:\.git)?\/?$/i;
/** 0.2.9：URL 的 authority 段（截出主机名，用于文案与形状再校验）。 */
const URL_AUTHORITY_RE = /^https:\/\/([^/?#]+)/;
/** 0.2.9：主机名形状：无凭据（不含 @）、无空白；端口单独剥掉。 */
const URL_HOSTNAME_RE = /^[a-z0-9]([a-z0-9._-]{0,251}[a-z0-9])?$/i;
/** 0.2.9：控制符/空白一旦出现就不提交；Host 侧同样拒绝，这里不让它白跑一趟。 */
const URL_UNSAFE_CHARS_RE = /[\u0000-\u0020\u007f]/;
/** 0.2.9：识别结果里远程来源的两种标签。 */
const REMOTE_HOST_GITHUB = 'github';
const REMOTE_HOST_HTTPS = 'https';
/** 0.2.9：Host 回显的来源主机只可能是这个形状，否则当作协议问题丢掉展示值。 */
const SAFE_HOSTNAME_RE = /^[A-Za-z0-9]([A-Za-z0-9._-]{0,251}[A-Za-z0-9])?$/;
/** 0.2.9：Host 回显的来源路径只可能是这个形状（无 query/fragment/空白）。 */
const SAFE_REMOTE_PATH_RE = /^\/[A-Za-z0-9._@+~%/=-]{0,511}$/;
/** 0.2.9：Host 自检摘要的形状（64 位小写十六进制；只作自检，不是签名）。 */
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
/** 0.2.9：Host 回显文件名的形状。 */
const SAFE_FILENAME_RE = /^[A-Za-z0-9._@+-]{1,200}\.(?:tgz|tar\.gz)$/i;
/** 本地更新只允许替换这个包；preview 返回的 name 必须严格相等。 */
const UPDATE_PACKAGE = '@local/dsh-model-usage';
/** 本地更新弹窗的稳定 id，按钮 aria-controls、焦点接管与测试共用。 */
const UPDATE_PANEL_ID = 'dshmu-local-update';
/** 弹窗标题的稳定 id，供 aria-labelledby 指向（不用 aria-label 复述长文案）。 */
const UPDATE_TITLE_ID = 'dshmu-local-update-title';
// 0.2.11：主弹窗不再有说明段落，UPDATE_DESC_ID 随之删除（子弹窗仍用各自的 desc id）。
/**
 * 0.2.10：来源列表的浏览器本机持久化 key。带作用域（插件 slug + 用途 + 结构版本），
 * 值是本包私有的 `{version:1,items:[string,…]}`；除它以外不写任何东西，
 * 也绝不写进包目录或 profile。上限见 SOURCE_MAX_ITEMS。
 */
const SOURCE_STORAGE_KEY = 'dshmu.update.sources.v1';
/** 0.2.10：持久化信封的结构版本；不认识的版本整份忽略（只计数，绝不当地址用）。 */
const SOURCE_STORE_VERSION = 1;
/** 0.2.10：可持久化的地址条数上限；超出只报 truncated + 计数，绝不静默覆盖已存项。 */
const SOURCE_MAX_ITEMS = 20;
/** 0.2.10：一次「检查」最多处理的候选地址数（已存 20 条 + 默认路径，仍截到 20 并说明）。 */
const SOURCE_CHECK_MAX_CANDIDATES = 20;
/** 0.2.10：一次检查最多逐条列出的失败短句数；超出只汇总计数。 */
const SOURCE_CHECK_MAX_FAILURES = 20;
/** 0.2.10：来源管理子弹窗标题的稳定 id（aria-labelledby）。 */
const SOURCE_MANAGER_TITLE_ID = 'dshmu-source-manager-title';
// 0.2.13：来源管理顶部那段说明整块删除，SOURCE_MANAGER_DESC_ID 随之删除
// （与 0.2.11 删掉主弹窗 UPDATE_DESC_ID 同一处理：不留悬空的 aria-describedby）。
/** 0.2.13：「本地浏览」那一层的标题/说明 id（这一层自己留了一句短说明，所以有 desc）。 */
const SOURCE_BROWSE_TITLE_ID = 'dshmu-source-browse-title';
const SOURCE_BROWSE_DESC_ID = 'dshmu-source-browse-desc';
/** 0.2.10：来源管理里那个紧凑新增输入框的稳定 id。 */
const SOURCE_INPUT_ID = 'dshmu-source-input';
/** 0.2.10：确认/回滚子弹窗的标题与说明 id。 */
const SUBDIALOG_TITLE_ID = 'dshmu-subdialog-title';
const SUBDIALOG_DESC_ID = 'dshmu-subdialog-desc';
/** DSH 官方覆盖层槽位：真弹窗挂在这里，不受统计页滚动容器裁剪。 */
const OVERLAY_SLOT = 'shell.overlay';
/** 覆盖层里的注册 id（与其它插件的 overlay 条目区分开）。 */
const OVERLAY_ID = 'dshmu-local-update';
/** 覆盖层条目的排序值：list 槽位内部自序，与其它插件的 overlay 互不影响。 */
const OVERLAY_ORDER = 20;
/** 焦点圈定用的可聚焦元素选择器（弹窗内 Tab 循环）。 */
const FOCUSABLE_SELECTOR = [
  'button:not([disabled])', 'input:not([disabled])', 'select:not([disabled])',
  'textarea:not([disabled])', 'a[href]', 'summary', '[tabindex]:not([tabindex="-1"])',
].join(',');
/** locale 服务命名空间（仅当 ctx.locale 可用时使用）。 */
const NS = 'dshModelUsage';
/** 构建注入的包名（ModuleLoader id 同源），用于 style 标记回收。 */
const PLUGIN_TAG = '@local/dsh-model-usage';
const STYLE_ID = 'dsh-model-usage-styles';
/** 客户端强制的分页上限：任何情况下图表一页不超过 24 个节点。 */
const PAGE_SIZE = 24;
/** 图表固定坐标系（宽/高不随节点数变化）。 */
const CHART = {
  width: 720,
  height: 240,
  left: 64,
  right: 16,
  top: 18,
  bottom: 34,
};
/** 可见点保持小；透明热区明显更大，便于指针与触屏命中。 */
const POINT_RADIUS = 3;
const POINT_HALO_RADIUS = 7;
const POINT_HIT_RADIUS = 11;
/**
 * 0.2.16：总量点不再有自己的尺寸档位 —— 它就是普通点。可见半径恒等于 `POINT_RADIUS`，
 * 光环与热区也照旧共用 `POINT_HALO_RADIUS` / `POINT_HIT_RADIUS`，三档尺寸全页只有一套。
 * 保留这个名字纯粹是为了当**别名与契约出口**（`UI_CONTRACT.radius.total`、集成用例都读它），
 * 让「总量 = 普通」这条口径有地方落断言：任何一次重新特化都会先使它不等于 `POINT_RADIUS`。
 */
const TOTAL_POINT_RADIUS = POINT_RADIUS;
/** tooltip 的稳定 id/类名，测试与 aria-describedby 共用。 */
const TOOLTIP_ID = 'dshmu-chart-tooltip';
/** 交互契约集中导出，测试可引用字符串而不是复制易漂移的字面量。 */
const UI_CONTRACT = {
  point: '.dshmu-point-node',
  visiblePoint: '.dshmu-point',
  /**
   * 0.2.15 引入、0.2.16 起只剩身份：总量点复用上面两条的**全部**样式，这个类名背后不再挂
   * 任何一条视觉规则，纯粹给「只挑总量点」的选择器与用例使用（同一套交互，不是一个新流程）。
   */
  totalPoint: '.dshmu-total-point',
  halo: '.dshmu-point-halo',
  hit: '.dshmu-hit',
  tooltip: '.dshmu-chart-tooltip',
  tooltipId: TOOLTIP_ID,
  states: ['idle', 'hover', 'focused', 'pinned'],
  pointAttributes: [
    'data-dshmu-point', 'data-dshmu-point-index', 'data-dshmu-series',
    'data-dshmu-x', 'data-dshmu-y', 'data-dshmu-value', 'data-dshmu-value-exact',
  ],
  /** 0.2.16：`total` 与 `visible` 是同一个数（3）——总量点没有第四档尺寸。 */
  radius: { visible: POINT_RADIUS, halo: POINT_HALO_RADIUS, hit: POINT_HIT_RADIUS, total: TOTAL_POINT_RADIUS },
  tooltipSuffix: ' tokens',
};
/** 自动刷新检查的上下限（毫秒）。 */
const AUTO_REFRESH_MAX_DELAY = 5 * 60 * 1000;
const AUTO_REFRESH_MIN_DELAY = 2 * 1000;
const AUTO_REFRESH_DUE_POLL = 30 * 1000;

/** 四个周期标签严格为 总／月／周／日。 */
type PeriodId = 'total' | 'month' | 'week' | 'day';
const PERIODS: PeriodId[] = ['total', 'month', 'week', 'day'];
const PERIOD_SET: Record<string, boolean> = { total: true, month: true, week: true, day: true };

type Count = number | null;
type NumericField =
  | 'requests' | 'unknownRequests' | 'uncachedInputTokens' | 'cacheReadTokens'
  | 'cacheWriteTokens' | 'outputTokens' | 'totalTokens';
const NUMBER_FIELDS: NumericField[] = [
  'requests', 'unknownRequests', 'uncachedInputTokens', 'cacheReadTokens',
  'cacheWriteTokens', 'outputTokens', 'totalTokens',
];

interface UsageNumbers {
  requests: Count;
  unknownRequests: Count;
  uncachedInputTokens: Count;
  cacheReadTokens: Count;
  cacheWriteTokens: Count;
  outputTokens: Count;
  totalTokens: Count;
}
interface UsageRow extends UsageNumbers {
  provider: string | null;
  model: string | null;
}

type TimelineUnit = 'month' | 'week' | 'month-segment' | 'day' | 'hour';
const TIMELINE_UNITS: Record<string, boolean> = {
  month: true,
  week: true,
  'month-segment': true,
  day: true,
  hour: true,
};
/** 需要显示跨度的桶：自然周（周一到周日）与月内分段（1–7/8–14/15–21/22–月末）。 */
const SPAN_UNITS: Record<string, boolean> = { week: true, 'month-segment': true };
/** 月内分段的段首日；第四段止于月末，所以每月最多 4 段。 */
const MONTH_SEGMENT_DAYS: number[] = [1, 8, 15, 22];
/** 每月最多四段；第四段（22 日起）按月末截断，绝不出现第五段。 */
const MONTH_SEGMENT_COUNT = MONTH_SEGMENT_DAYS.length;
/** 一周固定 7 天（ISO 周一为首日，由 Host 保证）。 */
const WEEK_BUCKET_DAYS = 7;

/** 0.2.8：total 图可选的分桶粒度；month 为默认（与 0.2.7 的请求逐字一致）。 */
type GrainId = 'month' | 'week' | 'day';
const GRAINS: GrainId[] = ['month', 'week', 'day'];
const GRAIN_SET: Record<string, boolean> = { month: true, week: true, day: true };
const DEFAULT_GRAIN: GrainId = 'month';
/** 预期粒度 → 预期 timeline.unit；仅用于注释/测试，渲染永远以响应的 unit 为准。 */
const GRAIN_UNIT: Record<GrainId, TimelineUnit> = {
  month: 'month',
  week: 'week',
  day: 'day',
};

/* 轴刻度排版（0.2.8：修 24 小时轴 22:00/23:00 重叠）。 */
/** .dshmu-axis-label 的字号（SVG 用户单位，与 STYLE_TEXT 里的 font-size:10px 同步）。 */
const AXIS_FONT_SIZE = 10;
/** 等宽数字在 10px 下的保守字宽估算（用户单位/字符）。 */
const AXIS_CHAR_WIDTH = 6.4;
/** 相邻两条刻度文案之间必须留出的最小空隙（用户单位）。 */
const AXIS_LABEL_GAP = 10;

interface TimelineValue {
  provider: string | null;
  model: string | null;
  totalTokens: Count;
  requests: Count;
  unknownRequests: Count;
}
interface TimelinePoint {
  start: string;
  values: TimelineValue[];
}
interface UsageTimeline {
  unit: TimelineUnit;
  page: number;
  pageCount: number;
  pageSize: number;
  points: TimelinePoint[];
}

interface UsageSummary {
  period: string;
  tz: string;
  enabledAt: string | null;
  generatedAt: string | null;
  totals: UsageNumbers;
  rows: UsageRow[];
  timeline: UsageTimeline | null;
  /** 0.2.3 日/周历史锚点；未指定 date 时为 null（实时窗口）。 */
  date: string | null;
  windowStart: string | null;
  windowEnd: string | null;
  clipped: boolean | null;
}

/** 一行的数字单元格读取接口（totals 与 rows 共用）。 */
type NumbersLike = UsageNumbers;

type FetchProblem = 'http' | 'network' | 'parse' | 'protocol';
type SummaryView =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; data: UsageSummary; at: number; refreshing?: boolean }
  | { kind: 'error'; problem: FetchProblem; status?: number; message: string };
interface SummarySnapshot {
  period: PeriodId;
  /** null = 最新页（请求时省略 page）；数字 = 显式回看页。 */
  page: number | null;
  /** 0.2.3 日/周历史锚点；null = 实时当前窗口。 */
  date: string | null;
  /** 0.2.8 total 图粒度；非 total 时恒为 DEFAULT_GRAIN，不参与缓存键。 */
  granularity: GrainId;
  view: SummaryView;
}
interface SummarySource {
  getSnapshot(): SummarySnapshot;
  subscribe(listener: () => void): () => void;
  getPeriod(): PeriodId;
  getPage(): number | null;
  getDate(): string | null;
  getGranularity(): GrainId;
  ensureLoaded(): void;
  setPeriod(period: PeriodId): void;
  setPage(page: number | null): void;
  setDate(date: string | null): void;
  /** 0.2.8：切粒度 = 回到最新页（与 setPeriod/setDate 同一条规则）。 */
  setGranularity(grain: GrainId): void;
  refresh(): void;
  dispose(): void;
}

type Translate = (key: string, params?: Record<string, unknown>) => string;

/* ------------------------------------------------------------------ *
 * 本地更新：Host 预览 + 官方 pluginManager.installBundle
 * ------------------------------------------------------------------ */

/**
 * Host 预览成功返回；客户端只逐字使用这三项，不自行拼装 spec。
 * 0.2.9：origin 说明这份权威结果来自哪条通道 —— 'local' = 本机存档预览，
 * 'remote' = 远程来源经 Host 预检确认。缺省按 'local' 处理（旧 Host/旧替身）。
 */
interface LocalUpdatePreview {
  spec: string;
  name: string;
  version: string;
  origin?: LocalUpdateOrigin;
  /** 0.2.9：远程来源的展示摘要（Host 已消毒）；本机预览没有这两项。 */
  source?: RemotePreviewSource;
  archive?: RemotePreviewArchive;
  /** 0.2.13：仓库通道独有 —— 我提交的那一对 repo/tag 的回显（客户端逐字比对后才用）。 */
  repoSource?: RepoPreviewSource;
  /** 0.2.13：仓库通道独有的校验和对账摘要（Host 已把资产与本包清单都算过一遍）。 */
  digest?: RepoPreviewDigest;
}

/** 0.2.13：一条已确认安装目标的来源通道（Host 预览回执只会是这三者之一）。 */
type LocalUpdateOrigin = 'archive' | 'remote' | 'repo';

/**
 * 0.2.13：仓库预览回执里的来源（contract §7 + 宿主 lane 冻结口径）：
 * `path` 是真正取到那笔资产的最终一跳路径，永不含 query；repo/tag 必须等于我提交的那一对。
 */
interface RepoPreviewSource {
  host: string;
  repo: string;
  tag: string;
  path: string;
}

/** 0.2.13：仓库预览回执里的校验和对账摘要；basis 只会是 'sums+api' 或 'sums'。 */
interface RepoPreviewDigest {
  computed: string;
  api: string | null;
  sums: string | null;
  basis: string;
}

/** 0.2.9：Host 回显的远程来源：只有主机名与路径，绝无 query/fragment。 */
interface RemotePreviewSource {
  host: string;
  path: string;
}

/** 0.2.9：Host 暂存归档的展示摘要；sha256 只是 Host 的自检摘要，不是签名。 */
interface RemotePreviewArchive {
  filename: string;
  bytes: number;
  sha256: string;
}

/** 0.2.13：一条来源的识别结果；dir / archive / remote / repo 四种可以提交，其余 invalid。 */
type UpdateSourceKind = 'dir' | 'archive' | 'remote' | 'repo' | 'invalid';

/**
 * 0.2.9：classifyUpdateSource 的产出。value 是去掉首尾空白的原文，
 * url 是提交给 Host 的归一化值（remote 专用：裸 github.com 会被补上 https://），
 * host 只在 remote 时出现（可安全展示的主机名，已小写、去凭据）。
 * 识别本身绝不发请求、绝不读文件、绝不改状态。
 */
interface UpdateSourceInfo {
  kind: UpdateSourceKind;
  value: string;
  /** local 为 null（提交 value）；remote 为归一化后的 https URL。 */
  url: string | null;
  /** 'github' | 'https'，仅 kind==='remote' 时有值。 */
  remote?: string;
  host?: string | null;
  /**
   * 0.2.13：仅 kind==='repo' 时有值 —— 规范后的小写 `owner/repo` slug，
   * 也就是这一行存进 localStorage、并且唯一会被提交给 Host 的那一串。
   * canonical https://github.com/owner/repo、裸 github.com/owner/repo、
   * 以及无歧义的裸 owner/repo 三种输入都归一到它；识别本身零请求、零文件访问。
   */
  repo?: string;
}

/**
 * 0.2.11：Host 的**不扫描**元数据（GET local-update/metadata）。
 * currentVersion 用于版本行的新/旧判定；allowedRoots 只是「用户点一下才添加」的建议，
 * 客户端绝不把它写进来源列表或存储。
 */
interface UpdateMetadata {
  currentVersion: string;
  localUpdateCheck: boolean;
  allowedRoots: AllowedRoot[];
  /** 形状合法但超出 ALLOWED_ROOTS_MAX 被丢掉的条目数；只计数，绝不进 DOM。 */
  dropped: number;
}

/** 0.2.11：一条被 Host 允许作为显式目录来源的宿主机目录。 */
interface AllowedRoot {
  path: string;
  origin: string;
}

/** 0.2.11：元数据通道自身的状态；与 phase/preview/run 互不覆盖。 */
interface UpdateMetadataChannel {
  status: 'idle' | 'loading' | 'ready' | 'error';
  info: UpdateMetadata | null;
  error: LocalUpdateError | null;
  /** 本控制器生命周期里是否已经请求过至少一次（只请求一次，除非安装成功作废）。 */
  attempted: boolean;
}

/** 0.2.13：一条显式来源在「检查」里的通道归属。宿主机目录 / 宿主机归档 / https 远程 / GitHub 仓库。 */
type SourceLinkKind = 'dir' | 'archive' | 'remote' | 'repo';

/**
 * 0.2.13：一行已发布 GitHub Release 的展示模型（contract §5 + 宿主 lane 冻结口径）。
 * 全部字段逐字来自 Host 的列表回执；**列表里永远没有 spec**，也没有任何资产被下载过，
 * 所以这一份数据本身永远不是安装目标 —— 安装目标只能来自一次显式 release-preview 回执。
 */
interface RepoReleaseRow {
  /** Host 的 release id；不可用时 null（只作 key 的补充，不参与判定）。 */
  id: number | null;
  tag: string;
  /** tag 里解析出的严格 SemVer；解析不出为 null（行仍然显示，只是不可安装且没有版本可比）。 */
  version: string | null;
  name: string | null;
  prerelease: boolean;
  draft: boolean;
  publishedAt: string | null;
  createdAt: string | null;
  /** Host 的 newer 判定；null = 版本解析不出来，客户端也一律按「不可判定」对待。 */
  newer: boolean | null;
  /** Host 的 installable（hard 原因为空）。客户端再叠一道自己的闸：见 releaseRowInstallable。 */
  installable: boolean;
  reasons: string[];
  asset: RepoReleaseAsset | null;
  /** 产生这一行的那条已保存来源原文（= canonical slug）。 */
  sourceValue: string;
}

/** 0.2.13：一行 Release 的资产摘要；只有名字/大小/状态/摘要可用性，绝无下载链接。 */
interface RepoReleaseAsset {
  name: string;
  size: number;
  state: string;
  digest: string | null;
  sums: boolean;
}

/** 0.2.13：Host 回显的匿名速率信息（只在响应头带过时出现）。 */
interface ReleaseRate {
  limit: number | null;
  remaining: number | null;
  used: number | null;
  resetAt: string | null;
}

/**
 * 0.2.13：一份「某一页」的列表回执（已消毒）。
 * `next` 只是整数页码 —— 客户端从不保存、从不渲染 Host 回显的任何 URL。
 */
interface RemoteReleasesInfo {
  repo: string;
  currentVersion: string;
  page: number;
  perPage: number;
  maxPages: number;
  rows: RepoReleaseRow[];
  latestTag: string | null;
  truncated: boolean;
  next: number | null;
  pagination: string;
  reason: string | null;
  rate: ReleaseRate | null;
  /** 形状不合法、没进 DOM 的行数；只有数字，绝无原文。 */
  dropped: number;
}

/** 0.2.13：一条仓库来源在本轮检查里的读取结果（可能来自多页：只由显式「加载更多」增长）。 */
interface RepoListing {
  repo: string;
  status: 'done' | 'loading' | 'error';
  rows: RepoReleaseRow[];
  /** 已经读到过的页码（升序、去重）。用于诚实说明「这是前 N 页，不是全部」。 */
  loadedPages: number[];
  next: number | null;
  maxPages: number;
  perPage: number;
  truncated: boolean;
  pagination: string;
  reason: string | null;
  rate: ReleaseRate | null;
  error: LocalUpdateError | null;
  dropped: number;
  currentVersion: string;
}

/**
 * 0.2.13：本地浏览选择层的通道状态。
 * 它只在用户显式点某一行的「列出」时才持有一份数据；打开这一层本身零请求。
 * rows 复用本机列表那一份已消毒的形状（path/spec/name/version/status），
 * 「选用」只把 path 回填进输入框，绝不添加、绝不预览、绝不安装。
 */
interface SourceBrowseState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  root: string;
  rows: LocalVersionEntry[];
  truncated: boolean;
  dropped: number;
  reason: string | null;
  error: LocalUpdateError | null;
}

/** 0.2.11：一条候选来源的检查结果行；字段全部逐字来自 Host 权威回执。 */
interface MergedVersionEntry {
  /** 显示用路径 = spec 剥掉 file: 之后的宿主机绝对路径（远程则是 Host 暂存件路径）。 */
  path: string;
  /** 唯一可以进安装 RPC 的值；已由 isStagedArchiveSpec 校验。 */
  spec: string;
  name: string;
  version: string;
  /** 相对「正在运行的版本」的位置；与本机列表同一套 SemVer 判定。 */
  status: LocalVersionStatus;
  /** 这一行来自哪条来源通道。 */
  origin: SourceLinkKind;
  /** 产生这一行的**那条已保存来源的原文**；删除/编辑该来源时按它精确剔除。 */
  sourceValue: string;
}

/**
 * 0.2.7：Host 版本列表里的一行。四字段全部逐字来自 Host（path/spec/name/version），
 * 客户端不拼 spec；status 由客户端按 SemVer 优先级与 currentVersion 比较得出。
 */
interface LocalVersionEntry {
  path: string;
  spec: string;
  name: string;
  version: string;
  status: LocalVersionStatus;
}

/** 一行相对「正在运行的版本」的位置；unknown 只在版本字符串不可比较时出现。 */
type LocalVersionStatus = 'current' | 'newer' | 'older';

/** 0.2.11：版本列表的读取来源。Host 只回答 kind:'local'，path 可为 null（reason:'disabled' 时）。 */
interface LocalVersionsSource {
  kind: string;
  path: string | null;
}

/**
 * 0.2.11：一次「显式目录」读取的全部展示数据（GET versions?dir=…）。
 * dropped 只计数，绝不带出原始内容；`latest` 是 Host 自己标出的最新可更新项，
 * 客户端只用它做展示与文案，判定仍以 currentVersion 的 SemVer 比较为准。
 */
interface LocalVersionsInfo {
  source: LocalVersionsSource;
  currentVersion: string;
  latest: LocalVersionEntry | null;
  versions: LocalVersionEntry[];
  truncated: boolean;
  dropped: number;
  /** null = 正常；'disabled' = 运维关掉了本机检查（Host 的既有开关键不变）。 */
  reason: string | null;
}

/** 0.2.7：older 行点击后显示的官方回滚说明（纯文案，不触发任何 RPC）。 */
interface LocalRollbackNotice {
  version: string;
  path: string;
}

/* ------------------------------------------------------------------ *
 * 0.2.10/0.2.11：多来源管理 + 串行检查 + 分层子弹窗
 * ------------------------------------------------------------------ */

/** 此刻主弹窗之上叠着哪一层子弹窗；null = 只有主弹窗（背景可交互）。 */
type SubDialogKind = 'sources' | 'confirm' | 'rollback' | 'browse';

/** 一次串行检查里的一笔失败；code 已过 safePreviewCode，绝不含原文与响应体。 */
interface SourceCheckFailure {
  /** 候选序号（1 起），用于「第 N 条地址」这种可指认的短句。 */
  index: number;
  kind: SourceLinkKind | 'invalid';
  code: string;
  status?: number;
  /** 这一笔属于哪条已保存来源；来源被编辑/删除时按它剔除。 */
  sourceValue: string;
}

/** 串行检查通道自身的状态；与 phase/preview/metadata 互不覆盖。 */
type SourceCheckStatus = 'idle' | 'running' | 'done';

interface SourceCheckRun {
  status: SourceCheckStatus;
  /** 本次被接受的候选数（只来自已保存来源），也是进度分母。 */
  candidates: number;
  /** 已经完成的候选笔数（成功 + 失败都算）。 */
  checked: number;
  /** 成功的候选数（= results.length + 被去重的那几笔）。 */
  succeeded: number;
  results: MergedVersionEntry[];
  failures: SourceCheckFailure[];
  /** 逐条列出的失败上限内之外的笔数；只计数。 */
  failuresHidden: number;
  /** 回执形状不合法、没进 DOM 的条目数；只计数，绝不带出原始内容。 */
  dropped: number;
  /** 同一次检查里按 Host 权威 name/version/spec 去重掉的条目数。 */
  duplicates: number;
  /** 候选数超过 SOURCE_CHECK_MAX_CANDIDATES，被截掉的部分。 */
  truncated: boolean;
  /** 0.2.11：某条目录来源自己的列表被 Host 截断（与候选数上限是两件事）。 */
  listingTruncated: boolean;
  /**
   * 0.2.13：本轮里每一条仓库来源的列表结果（顺序 = 候选顺序）。
   * 这些行**不是**可安装行：列表没有 spec、没有下载过资产。可安装只可能来自一次
   * 显式 release-preview。行数/页数的显示上界与「历史可读性」是分开的两件事。
   */
  listings: RepoListing[];
  /** 本次真正检查过的候选原文（顺序 = 行序），用于来源删除/编辑后重算汇总。 */
  candidateValues: string[];
  /** 本次用于新旧判定的参照版本；'' = 没有参照（行一律 unknown）。 */
  reference: string;
  /** 本控制器生命周期里是否至少跑过一次。 */
  attempted: boolean;
  /** 最近一次运行完成的时间戳。 */
  at: number | null;
}

/** 来源列表通道：持久化状态 + 最近一次动作的受限错误码。 */
interface UpdateSourcesState {
  /** 规范后的地址原文（已通过 normalizeSourceLink），顺序 = 添加顺序。 */
  items: string[];
  /** 读取持久化时被丢弃的条目数（形状不合法/含凭据/query/fragment/超上限）。 */
  dropped: number;
  /** 持久化条目超过 SOURCE_MAX_ITEMS：多出来的没有恢复。 */
  truncated: boolean;
  /** 最近一次添加/删除的受限错误码；null = 没有待处理的错误。 */
  error: string | null;
  /** 浏览器是否提供可用的 localStorage；false 时列表只在本次会话内存里。 */
  available: boolean;
}

/** 预览失败（HTTP 状态/受限 code），供 UI 文案映射。 */
interface LocalUpdateError {
  code: string;
  status?: number;
  detail?: string;
  /**
   * 0.2.11：这一笔失败来自哪条通道（dir / archive / remote）。只用于挑选文案：
   * 同一个受限码在本机归档与远程预检下的事实不同（例如 digest-mismatch 一边比
   * SHA256SUMS.txt、一边比 pin）。缺省时一律走两边都成立的通用短句，绝不猜。
   */
  origin?: SourceLinkKind;
  /**
   * 0.2.13：仅 'rate-limited' 使用 —— Host 回显的整数秒（retry-after 或按
   * x-ratelimit-reset 算出），拿不到就是 null。界面只渲染这个数字，
   * 绝不渲染 Host 的 message 原文。
   */
  retryAfter?: number | null;
  /** 0.2.13：配额的恢复时刻（Host 回显的 ISO 串，形状不合法就 null）；与 retryAfter 一样只渲染值本身。 */
  resetAt?: string | null;
}

type LocalUpdatePhase =
  | 'editing'
  | 'checking'
  | 'confirm'
  | 'installing'
  | 'cancelling'
  | 'done'
  | 'failed'
  | 'cancelled'
  | 'unknown';

/** 官方 ChangeResult 中 UI 需要的字段；不承诺原子回滚或立即生效。 */
interface LocalUpdateResult {
  application: string;
  version?: string;
  restartReason?: string;
  bundle?: string;
  stage?: string;
  code?: string;
  detail?: string;
}

interface LocalUpdateState {
  open: boolean;
  /** 当前进入预览/确认链路的那条宿主机归档路径（列表行的 path）。 */
  path: string;
  phase: LocalUpdatePhase;
  preview: LocalUpdatePreview | null;
  requestId: string | null;
  /** 安装中的 Host 阶段：installing / applying / cancelling。 */
  stage: string | null;
  result: LocalUpdateResult | null;
  error: LocalUpdateError | null;
  logPath: string | null;
  /** 不改变成功的非致命提示（如取消已太晚）。 */
  note: string | null;
  /** 0.2.11：不扫描的运行版本元数据通道（唯一一处「不检查也算数」的读取）。 */
  metadata: UpdateMetadataChannel;
  /** 0.2.7：当前正在预览/确认的那一行的 path；与列表行对齐用。 */
  selectedPath: string | null;
  /** 0.2.7：older 行的官方回滚说明；null = 不显示。点击它绝不安装。 */
  rollback: LocalRollbackNotice | null;
  /** 0.2.10：持久化的来源地址列表（localStorage，带作用域 key；绝不进包目录）。 */
  sources: UpdateSourcesState;
  /** 0.2.10：来源管理子弹窗是否叠在主弹窗上。 */
  sourceManagerOpen: boolean;
  /** 0.2.11：正在被就地编辑的来源行下标；null = 没有编辑中的行。 */
  editingSource: number | null;
  /**
   * 0.2.13：来源管理里那个新增输入框的草稿。搬进控制器状态只有一个理由：
   * 「本地浏览」是叠在来源管理之上的另一层，它选中一项时要**回填**这一串，
   * 而回填之后仍然只有用户点「添加」才会写进列表/存储。组件局部 state 做不到跨层写回。
   */
  draft: string;
  /** 0.2.13：本地浏览选择层（零自动请求；只有显式「列出」才会读一个允许的目录）。 */
  browse: SourceBrowseState;
  /** 0.2.10：手动串行检查通道；只由页脚唯一的「检查」按钮触发，永不自动跑。 */
  run: SourceCheckRun;
  /** 0.2.10：此刻主弹窗之上的子弹窗层；'sources' 与 sourceManagerOpen 同义（保持单一事实）。 */
  subdialog: SubDialogKind | null;
}

type RemoteResultLike<T> =
  | { ok: true; value: T }
  | { ok: false; error?: { code?: string; message?: string } };

interface PluginManagerRemoteLike {
  installBundle(spec: string, options: Record<string, unknown>): Promise<RemoteResultLike<Record<string, unknown>>>;
  waitForInstall?(requestId: string): Promise<RemoteResultLike<Record<string, unknown> | null>>;
  cancelInstall?(requestId: string): Promise<RemoteResultLike<{ status?: string }>>;
}

interface RemoteLike {
  pluginManager?: PluginManagerRemoteLike;
  $on?: (event: string, listener: (payload: Record<string, unknown>) => void) => () => void;
}

/** 统计页可选的本地更新实例；remote 迟到可用时才可确认安装。 */
interface LocalUpdateFace {
  remote: RemoteLike | null;
  available(): boolean;
  subscribe(listener: () => void): () => void;
  preview(path: string): Promise<LocalUpdatePreview>;
  /** 0.2.9：远程地址只走 Host 的同源预检；客户端不直连远程主机、下载或安装。 */
  previewRemote?(url: string): Promise<LocalUpdatePreview>;
  /**
   * 0.2.11：只读地取「正在运行的版本 + 被允许的目录」，Host 侧零文件系统访问。
   * 它不是扫描：不列目录、不读归档、不比较版本。
   */
  metadata?(): Promise<UpdateMetadata>;
  /**
   * 0.2.7 起存在、0.2.11 起**只接受显式目录**：GET versions?dir=<绝对目录>。
   * 只在用户点「检查」并逐条访问已保存的目录来源时调用；不预览、不安装。
   */
  versions?(dir: string): Promise<LocalVersionsInfo>;
  /**
   * 0.2.13：读一页**已发布**的 GitHub Releases（同源 POST，Host 侧只 GET api.github.com 一次）。
   * 只在用户显式「检查」或显式「加载更多」时调用；列表期间零资产下载、零 spec。
   * page 省略 = 第 1 页；客户端从不自己拼任何远程 URL，也从不保存 Host 回显的 URL。
   */
  releases?(repo: string, page?: number): Promise<RemoteReleasesInfo>;
  /**
   * 0.2.13：仓库 tag 的权威预览（同源 POST {repo,tag}）。只在用户对某个可安装且更新的 tag
   * 点了「安装」之后调用；回执经严格校验后才进既有的显式确认层 → 官方 installBundle。
   */
  releasePreview?(repo: string, tag: string): Promise<LocalUpdatePreview>;
  /** 只做官方导航，用于失败/未知结果后让用户去插件页核对。 */
  openPlugins?(): void;
  /** 当前页面是否存在官方 Plugins 导航；缺失时不显示无效按钮。 */
  canOpenPlugins?(): boolean;
}
/** React 元素的最小结构类型（仅文档用途，运行时以测试为准）。 */
type ReactElementLike = ReturnType<typeof createElement>;
interface LocaleServiceLike {
  register(ns: string, dicts: Record<string, Record<string, string>>): unknown;
  bind(ns: string): unknown;
}
interface SlotRegistryLike {
  inject(name: string, factory: () => unknown): unknown;
  register(options: Record<string, unknown>, component: unknown): () => void;
}
interface ClientContextLike {
  slots: SlotRegistryLike;
  locale?: LocaleServiceLike;
  effect?: (setup: () => unknown, label?: string) => unknown;
  /** 可选 Cordis 注入：只等待依赖可用，不阻塞统计页本身。 */
  inject?: (deps: string[], callback: (scope: ClientContextLike) => unknown) => unknown;
  get?: (key: string) => unknown;
}

/* ------------------------------------------------------------------ *
 * 文案：zh / en 自带词典；ctx.locale 可用时注册进去，否则按 navigator.language
 * ------------------------------------------------------------------ */

const DICT_ZH: Record<string, string> = {
  'panel.title': '用量统计',
  'page.title': '用量统计',
  'page.subtitle': '按供应商与实际模型汇总的 Token 用量',
  'page.refresh': '刷新',
  'page.refreshing': '刷新中…',
  'page.updatedAt': '更新于 {time}',
  'update.local': '更新（本地）',
  'update.title': '本地更新',
  'update.panelAria': '本地更新',
  'update.hint': '填写 DSH 宿主机上的 .tgz 绝对路径。浏览器本机文件不会被上传；仅替换 @local/dsh-model-usage。',
  'update.pathLabel': '宿主机 tgz 路径',
  'update.pathPlaceholder': '/path/to/local-dsh-model-usage-0.2.3.tgz',
  'update.check': '检查',
  'update.checking': '正在检查…',
  'update.confirmTitle': '确认本地更新',
  'update.confirmHint': '将用 Host 预览确认的包替换正在运行的同一插件。更新不会自动重启 DSH；需要重启时会明确提示。',
  'update.name': '包名',
  'update.version': '版本',
  'update.spec': '安装规格',
  'update.specHint': '安装使用 Host 预览返回的 spec，不由页面自行拼装。',
  'update.confirm': '确认更新',
  'update.back': '返回',
  'update.install': '正在安装…',
  'update.applying': '正在应用…',
  'update.cancelling': '正在取消…',
  'update.cancel': '取消安装',
  'update.cancelNote': '已进入应用阶段，无法取消。',
  'update.cancelFailed': '取消请求失败，请稍后重试。',
  'update.cancelUnavailable': '当前 Host 不支持取消安装。',
  'update.cancelled': '已取消；若 Host 已恢复文件，安装前版本保持不变。',
  'update.doneApplied': '已更新到 {version}，已生效。',
  'update.doneRestart': '已安装 {version}，重启 DSH 后生效（{reason}）。',
  'update.doneOverridden': '已安装 {version}，但被更高层覆盖；请到插件页核对。',
  'update.doneNoVersion': '更新已完成。',
  'update.failedTitle': '更新失败',
  'update.failedInstall': '安装没有完成；旧版是否保留取决于失败阶段。',
  'update.failedEnable': '新版本已安装但未能启动；旧版不再运行，请到插件页重试或重装。',
  'update.unknownTitle': '结果未知',
  'update.unknown': '没有收到 Host 的最终结果；安装可能仍在后台进行。请到插件页核对，不要重复提交。',
  'update.log': '日志：{path}',
  'update.openPlugins': '在插件页查看',
  'update.close': '关闭',
  'update.retry': '重试',
  'update.again': '再次更新',
  'update.edit': '修改路径',
  'update.managerUnavailable': '插件管理不可用，无法安装。',
  'update.packageFixed': '仅支持 @local/dsh-model-usage。',
  'update.pathLocked': '安装进行中，路径不可修改。',
  // 0.2.11：0.2.6 的「latest 检查」整条通道下线（Host 侧已 410 retired），
  // 因此 update.checkLatest / update.check* / update.checkFailed* 这些键一并删除。
  // 0.2.7：真弹窗 + 显式来源的版本列表。
  'update.dialogAria': '本地更新弹窗',
  'update.closeTip': '关闭弹窗（Esc）',
  'update.versionsTitle': '本次检查的可用版本',
  'update.versionsEmpty': '已保存的来源里没有可校验的 @local/dsh-model-usage 包。',
  'update.emptyNoSources': '还没有添加任何更新来源；先在「更新来源与自定义路径」里添加，再点「检查」。',
  'update.emptyAwaitCheck': '已保存 {count} 条来源；点页脚的「检查」才会逐条读取。',
  'update.rowsCount': '本次检查共 {count} 行可安装候选。',
  'update.statusNewest': '最新',
  'update.versionsCurrent': '正在运行的版本：{version}',
  'update.metadataUnavailable': '没有读到正在运行的版本；行内判定为「未知」，安装保持禁用。',
  'update.versionsTruncated': '该目录超出列表预算，结果已被截断；未列出的包仍可单独作为来源添加。',
  'update.versionsDropped': '已忽略 {count} 个无法校验的条目（字段不完整或不是本包）。',
  'update.versionsRowAria': '本机版本列表',
  'update.colVersion': '版本',
  'update.colStatus': '状态',
  'update.colPath': '文件路径',
  'update.colAction': '操作',
  'update.statusCurrent': '当前',
  'update.statusNewer': '可更新',
  'update.statusOlder': '较旧',
  'update.installAction': '安装',
  'update.installNewerTip': '安装 {version}：先向 Host 预览，再由你显式确认。',
  'update.installCurrentTip': '{version} 正在运行，无需安装。',
  'update.installOlderTip': '{version} 比当前运行的版本旧；这里只说明官方回滚步骤，不会自动降级。',
  'update.rollingBack': '正在为 {version} 说明官方回滚步骤；本页没有预览，也没有安装。',
  'update.rollbackTitle': '降级需要官方回滚流程',
  'update.rollbackBody': '本页不会尝试降级安装。官方做法是在插件页先移除当前版本，再安装目标 tarball（用归档的旧 tarball 按 remove → install 的官方顺序回滚），并只在你显式确认后执行。',
  'update.rollbackTarget': '目标版本：{version}',
  'update.rollbackStepRemove': '第 1 步（官方 CLI）：dsh plugin --profile <name> remove @local/dsh-model-usage',
  'update.rollbackStepAdd': '第 2 步（官方 CLI）：dsh plugin --profile <name> add {path}',
  'update.rollbackFlow': '两步的顺序与校验都按 DSH 官方插件流程执行；每一步都需要你对该次操作明确批准。',
  'update.rollbackDismiss': '知道了',
  // 0.2.11：只读扫描根一行（update.rootLabel/rootUnknown）、来源单选（update.sourceLocalLabel/
  // sourceCustomLabel/sourceGroupAria）与 GitHub 占位（update.githubLabel/githubPlanned/
  // githubDisabledTip）全部删除：来源只剩「用户显式添加的行」。
  'update.sourceKindDir': '本机目录',
  'update.sourceKindArchive': '本机存档',
  'update.sourceKindRemote': '远程地址',
  'update.sourceKindRepo': 'GitHub 仓库',
  'update.sourceHint': '支持四种显式来源：DSH 宿主机目录的绝对路径、宿主机 .tgz 归档的绝对路径（Host 只预览 v<版本>/本包名-<版本>.tgz 这一严格布局，.tar.gz 拼写不在其中）、GitHub 仓库（owner/repo，或 https://github.com/owner/repo），或 https:// 远程存档地址（.tgz 或 .tar.gz）。',
  'update.sourceLabel': '宿主机目录、归档路径、GitHub 仓库或远程地址',
  'update.sourcePlaceholder': '/path/to/artifacts 或 /path/to/local-dsh-model-usage-<版本>.tgz 或 owner/repo 或 https://github.com/owner/repo/releases/download/…',
  'update.sourceHintDir': '本机目录：只列出 Host 允许的目录，Host 逐个校验归档，不联网。',
  'update.sourceHintLocal': '本机存档：Host 只做校验，不会联网。',
  'update.sourceHintRemote': '远程存档：点「检查」后由 Host 下载并校验；远程来源默认关闭。',
  'update.sourceHintRepo': 'GitHub 仓库：只有你点「检查」时 Host 才读一次它已发布的 Releases 页面（默认只第一页，不下载任何 .tgz 资产）；可安装的情形是那个 tag 带着与本包同名的 local-dsh-model-usage-<版本>.tgz 与同目录的 SHA256SUMS.txt，且仓库在 Host 的允许列表里、远程来源已开启（默认关闭）。',
  // 0.2.13：来源管理里那组「允许目录」的内联清单整块删除，改由「本地浏览」这一层按需读取；
  // 所以 suggestTitle/suggestAdd/suggestSaved 三键一起删，只留下面这批 browse* 与 origin 标签。
  'update.sourceBrowse': '本地浏览',
  'update.browseTitle': '浏览 DSH 宿主机',
  'update.browseDesc': '只列 Host 已经允许的目录；点「列出」才会读取，选中的文件只回填到输入框，仍然要你点「添加」。',
  'update.browseNoRoots': 'Host 没有报告任何允许的目录（元数据里没有允许的目录）。',
  'update.browseRootsAria': 'DSH 宿主机允许的目录',
  'update.browseList': '列出',
  'update.browseListAria': '列出 {path} 里已校验的归档',
  'update.browseLoading': '正在读取 {path}…',
  'update.browseListed': '{path} 里已校验的归档',
  'update.browseNone': '这个目录里没有通过校验的归档。',
  'update.browseFilesAria': '可选择的归档',
  'update.browseChoose': '选用',
  'update.browseChooseAria': '把 {path} 填入来源输入框',
  'update.browseFillNote': '这只是回填输入框；点「添加」才会保存这条来源。',
  'update.browseCancel': '取消浏览',
  // 0.2.13：GitHub Releases 列表行 —— 状态、原因、续读与失败短句（zh/en 槽位必须一致）。
  'update.rowOriginRepo': '来自这次检查的 GitHub Releases 列表：Host 只读了已发布页面，没有下载任何资产；安装前还要一次经校验的 release-preview。',
  'update.runKindRepo': 'GitHub 仓库',
  'update.installReleaseTip': '安装 {repo} 的 {tag}：先让 Host 取这一笔并校验，再让你确认。',
  'update.releaseBlocked': '不可安装',
  'update.rowsHidden': '受 {max} 行的显示上限，另有 {count} 行没有显示（它们仍在结果里，不是不存在）。',
  'update.reasonTagNameNotSemver': '该 tag 不是本插件能比较的版本号，这里仅供参考。',
  'update.reasonVersionNotNewer': '不比当前运行的版本更新——仅供查看。',
  'update.reasonNoTgzAsset': '该发行版根本没有 tar 包资产；GitHub 自动生成的“Source code”压缩包不是可安装包。',
  'update.reasonAssetNameMismatch': '仓库里有 tar 包，但文件名不是本插件在该版本应有的包名，说明它不是本发行版发布的那个文件。',
  'update.reasonAssetState': '某个资产尚未上传完成——tar 包和校验清单都算，所以现在都无法校验。',
  'update.reasonSumsMissing': '该发行版没有可用的校验清单——可能没有 SHA256SUMS.txt，也可能那个资产已经取不到了。无法校验的压缩包一律不提供安装入口。',
  'update.reasonDigestUnavailable': '既没有附带清单也没有公开摘要，无法确认这个压缩包的完整性。',
  'update.reasonDigestMissing': '只有附带清单里的摘要——GitHub 没有公开可供交叉校验的第二份摘要。',
  'update.reasonPrerelease': '预发布版本',
  'update.reasonDraft': '草稿发行版（匿名查询看不到草稿）',
  'update.reasonOther': '受限项 {code}',
  'update.loadMore': '读取 {repo} 的第 {page} 页',
  'update.releaseMoreAria': '{repo} 的续读',
  'update.releaseLoading': '正在读取 {repo} 的第 {page} 页…',
  'update.releaseLoaded': '{repo}：已读 {pages} 页，共 {rows} 行',
  'update.releaseCeiling': '已到 Host 允许的最后一页（第 {page} 页，上限 {max} 页）；更早的公开版本没有被读取。',
  'update.releaseNoNext': 'Host 没有给出可验证的下一页；这份列表不完整。',
  'update.releaseComplete': '这个仓库的已发布版本已全部列出。',
  'update.releaseRateInfo': 'GitHub 匿名配额：剩余 {remaining} / {limit}。',
  'update.releaseBusy': '已有一次检查在进行。本插件同一时刻只发一个请求。',
  'update.releaseRateLimited': 'GitHub 的匿名 API 配额已用完。没有下载任何发行版资产，也不会自动重试。请在 {seconds} 秒后再试{reset}。',
  'update.releaseRateWithReset': '（配额在 {resetAt} 恢复）',
  'update.releaseRateUnknown': 'GitHub 的匿名 API 配额已用完。没有下载任何发行版资产，也不会自动重试。请稍后再试。',
  'update.releaseNotFound': '在该仓库里找不到、或无法取得这个发行版（GitHub 也可能因法律原因屏蔽，在这里看起来一样）。',
  'update.releaseVersionMismatch': '压缩包里声明的版本与你所选发行版 tag 不一致，因此不提供安装入口。',
  'update.releaseAssetUrlMismatch': '发行版里给出的资产地址与本来源将要拼出的地址不一致，已拒绝。',
  'update.releaseSumsEntryMissing': '附带清单里没有这个压缩包的条目，无法从它确认摘要。',
  'update.releaseSumsMalformed': '附带清单不是可解析的校验和列表，不能作为凭据。',
  'update.releaseDigestMismatch': '压缩包摘要与本主机信任的某一份摘要不一致（清单与公开摘要这两路比对在取回任何压缩字节之前就会触发）；具体是哪一路只写进日志。',
  'update.releasesFailedNetwork': '无法连接 DSH 宿主机，这份仓库列表没有被读取。',
  'update.releasesFailedAuth': '登录状态已失效，这份仓库列表没有被读取。',
  'update.releasesFailedUnavailable': 'Host 没有这条仓库列表接口。',
  'update.releasesFailedServer': 'Host 没能读完这份仓库列表。',
  'update.releasesFailedProtocol': '仓库列表的响应不合法，整份被丢弃。',
  'update.releasesFailedRepoInvalid': '请以 owner/repo 形式填写仓库（或其规范的 GitHub 地址）——其他写法都不是合法来源。',
  'update.releasesFailedRepoNotAllowed': '本主机的目标允许清单里没有这个仓库——这句话不涉及该仓库是否真的存在。你填的地址会在发出任何请求之前就被拒；一次重定向落进未列出的仓库时，那一跳在中途被拒（此前对已列出地址的请求确实发生过），而那个仓库自始至终没有被访问。两种情况都不写盘、不暂存、不安装。请把确切的 owner/repo 写进 remoteUpdateAllowedRepos，或改选清单内的仓库。',
  'update.releasesFailedPageInvalid': '当前列表没有这个页码。',
  'update.releasesFailedTagInvalid': 'tag 必须是明确的版本号（v0.2.13 或 0.2.13）。',
  'update.releasesFailedTooLarge': '发行版列表超过可接受上限，因此整体拒绝，而不是读一半。',
  'update.releaseSumsTooLarge': 'SHA256SUMS.txt 附带文件超过可接受上限，已拒绝。',
  'update.releaseBodyTooLarge': '请求体超过本路由可接受的大小（4 KiB）；这与列表或校验清单无关，那两类另有说明。',
  'update.releaseFailedNoRequest': '本主机无法完成列表的准备。没有发出请求。',
  'update.releaseMalformed': '列表返回的不是可用的发行版数组，已拒绝。',
  'update.releaseTagNameNotComparable': '该发行版的 tag 不是可比较的版本号，因此没有进行预览。',
  'update.releaseRemoteDisabled': '本插件的远程来源处于关闭状态（remoteUpdateEnabled）。没有任何请求离开本机。',
  'update.releaseUpstreamError': '该仓库有回应，但没成功（服务端错误，或不是配额限制的那类拒绝）。没有暂存、没有写盘、没有解压、没有安装；压缩包这一步失败发生在读完校验清单之后，所以这里不承诺字节数。',
  'update.releaseUpstreamRedirect': '本主机从不跟随 API 请求的重定向，因此该回答被拒绝。这不是重定向死循环，也与下载发行版资产时那次正常跳转无关。',
  'update.releaseUnreachable': '根本连不上该仓库（域名解析、TLS、套接字、超时或跳转过多）。没有暂存、没有写盘、没有解压、没有安装——和上游错误一样，诚实的说法是关于暂存与安装，而不是关于字节数。',
  'update.releaseInvalidArchive': '下载没有返回可用的压缩包内容（空，或状态码不成功），因此在任何暂存之前就被拒绝——此时那份较小的校验清单已经读过了。',
  'update.suggestOrigin.config': '插件配置',
  'update.suggestOrigin.env': '环境变量',
  'update.suggestOrigin.workspace': '工作区',
  'update.sourceEdit': '编辑',
  'update.sourceEditSave': '保存',
  'update.sourceEditCancel': '取消',
  'update.sourceEditAria': '编辑第 {index} 条地址',
  'update.listError': '该目录的版本列表读取失败。',
  'update.listFailedNetwork': '无法连接 DSH 宿主机，版本列表读取未完成。',
  'update.listFailedAuth': '登录状态已失效，版本列表读取未完成。',
  'update.listFailedUnavailable': '版本列表接口不可用。',
  'update.listFailedServer': '宿主机没能完成版本列表读取。',
  'update.listFailedProtocol': '版本列表响应无效。',
  'update.listFailedCode': '版本列表读取失败（{code}）。',
  'update.listFailedDirRequired': 'Host 要求显式目录；这次没有带上目录参数，页脚不会再这样调用。',
  'update.listFailedDirInvalid': '这不是合法的宿主机绝对目录路径。',
  'update.listFailedDirNotAllowed': '该目录不在 Host 允许的列表里，Host 没有读取它。',
  'update.listFailedDirUnavailable': '该目录不存在、是符号链接、不是目录或不可读。',
  'update.listFailedDisabled': '运维已关闭本机更新检查（localUpdateCheck=false）；显式来源仍可逐个预览。',
  'update.previewInvalidPath': '请输入 DSH 宿主机上的绝对路径。',
  'update.previewInvalidAddress': '请输入 DSH 宿主机 .tgz 绝对路径，或 https 远程存档地址（.tgz 或 .tar.gz）。',
  'update.previewNotFound': '找不到该文件。',
  'update.previewUnreadable': '无法读取该文件。',
  'update.previewNotPackage': '该文件不是有效的 npm 包。',
  'update.previewWrongPackage': '该包不是 @local/dsh-model-usage。',
  'update.previewNotBundle': '该包没有声明 DSH bundle。',
  'update.previewTooLarge': '压缩包超过允许大小。',
  'update.previewNotRegular': '该路径不是普通文件。',
  'update.previewBadArchive': '该文件不是有效的 tgz。',
  'update.previewUnreadablePath': '无法读取该宿主机路径。',
  'update.previewInvalidRequest': '预览请求无效。',
  'update.previewUnauthorized': '登录状态已失效，请刷新页面后重试。',
  'update.previewUnsupported': '预览请求类型不受支持。',
  'update.previewNotNewer': '该版本不比当前运行的版本新。',
  'update.previewInvalidVersion': '压缩包中的版本号无效。',
  'update.previewFailedHost': 'Host 预览失败。',
  'update.previewTOCTOU': '预览后文件仍可能变化；Host 会在安装后校验包名与版本，不符时尝试恢复 profile。',
  'update.previewProtocol': 'Host 预览响应无效。',
  'update.previewNetwork': '无法连接 DSH 宿主机。',
  'update.previewUnavailable': '预览接口不可用（HTTP {status}）。',
  'update.previewFailed': '预览失败（{code}）。',
  // 0.2.9：单输入框的确认区与远程预检的短句（远程来源默认关闭）。
  'update.previewRemoteDisabled': '远程来源默认关闭：需要运维在该插件行开启 remoteUpdateEnabled，之后重试。',
  'update.previewRemoteBusy': 'Host 正在处理另一个远程请求，请稍后再试。',
  'update.previewRemoteUnreachable': 'Host 无法读取该远程地址（网络或代理限制）。',
  'update.previewProxyUnsupported': '配置了代理，Host 不会绕过它；请运维检查代理设置。',
  'update.previewUnsupportedForm': '该地址不是可直接安装的归档地址；GitHub 请使用 Releases 中的 .tgz 资产链接。',
  'update.previewAddressBlocked': '该地址被 Host 的地址策略拒绝（仅 https、允许的主机、非内网）。',
  'update.previewRemoteDigest': '下载内容的 SHA256 与 Host 的计算不一致，已拒绝。',
  'update.previewPathNotAllowed': 'Host 只允许预览本机允许的产物根目录下 v<版本> 子目录里的归档。',
  'update.previewSumsMissing': '该版本目录没有可用的 SHA256SUMS.txt，Host 无法校验这个归档。',
  'update.previewDigestMismatch': '归档的 SHA256 与 Host 认定的那条摘要不一致（本机归档看该版本目录的 SHA256SUMS.txt，远程看配置里的 pin），已拒绝。',
  'update.previewDirUnavailable': '这条归档所在的 Host 产物根目录不存在、是符号链接、不是目录或不可读，Host 没有预览它。',
  'update.previewStagingUnavailable': 'Host 无法写入暂存目录，远程预检未完成。',
  'update.previewRemoteFailed': 'Host 远程预检失败。',
  'update.previewRemoteUnavailable': '当前 Host 没有远程预检接口（HTTP {status}）。',
  // 0.2.10：来源管理子弹窗 + 串行检查 + 分层确认/回滚子弹窗。
  // 0.2.11：解释性短句 update.sourcesButtonTip / update.checkTip 删除（页脚只剩两个自解释按钮）。
  'update.sourcesButton': '更新来源与自定义路径',
  'update.footerAria': '更新操作',
  'update.sourcesListAria': '已保存的更新地址',
  'update.sourcesTitle': '更新来源与自定义路径',
  'update.sourcesAria': '更新来源管理',
  'update.sourceAdd': '添加',
  'update.sourceDelete': '删除',
  'update.sourceDeleteAria': '删除第 {index} 条地址',
  'update.sourcesEmpty': '还没有保存的地址；添加第一条之后页脚的「检查」才会启用。',
  'update.sourcesCount': '已保存 {count} / {max} 条',
  'update.sourcesTruncated': '保存的地址已达 {max} 条上限，多出来的条目没有被恢复。',
  'update.sourcesDropped': '已忽略 {count} 条存储里不合规的地址（含凭据、query、fragment 或形状不合法）；它们没有进入列表。',
  'update.sourcesVolatile': '当前浏览器没有提供可用的本地存储；这些地址只保留在本次页面会话里，也不会被写入插件目录。',
  'update.sourcesDone': '完成',
  'update.sourcesCloseTip': '关闭来源管理（Esc 返回更新弹窗）',
  'update.sourceErrorInvalid': '这条地址没有被保存：需要是 DSH 宿主机的绝对目录路径、以 .tgz 结尾的绝对归档路径（.tar.gz 拼写不在 Host 的严格布局里，不会被预览），或 https 远程存档地址，且不能含账号密码、?query 或 #fragment。',
  'update.sourceErrorDuplicate': '这条地址已经在列表里了。',
  'update.sourceErrorLimit': '最多保存 {max} 条地址；请先删除不再使用的条目。',
  'update.sourceErrorStorage': '浏览器本地存储不可用，这次改动没有保存；当前清单仍然可用。',
  'update.sourceErrorNotFound': '这一行已经不存在了。',
  'update.runRunning': '正在按顺序检查 {done} / {total} 条来源…',
  'update.runSummary': '检查完成：成功 {ok} 条，失败 {failed} 条，忽略 {dropped} 条。',
  'update.runFailure': '第 {index} 条（{kind}）：',
  'update.runKindDir': '本机目录',
  'update.runKindArchive': '本机存档',
  'update.runKindRemote': '远程地址',
  'update.runTruncated': '候选来源超过 {max} 条上限；本次只检查了前面的 {max} 条。',
  'update.runAria': '来源检查结果',
  'update.statusUnknown': '未知',
  'update.installUnknownTip': '没有读到正在运行的版本，无法判断 {version} 是更新还是更旧；本页不安装未判定的条目。',
  'update.rowOriginDir': '来自这次检查的宿主机目录列表：Host 已逐个校验，安装规格由 Host 给出。',
  'update.rowOriginLocal': '来自这次检查的本机存档预览：Host 已校验，安装规格由 Host 给出。',
  'update.rowOriginRemote': '来自这次检查的远程预检：Host 已下载并校验，安装的是本机暂存件而非该地址。',
  'update.subdialogCloseTip': '关闭（Esc 返回上一级）',
  'update.confirmAria': '本地更新确认',
  'update.confirmRepo': '来源仓库与 tag',
  'update.confirmDigest': 'SHA256（Host 计算值与依据）',
  'update.rollbackAria': '官方回滚说明',
  'update.errorAlreadyInstalled': '该 tgz 的安装规格与已安装版本相同，Host 未开始安装；请换一个文件名或版本路径，本页不会自动卸载旧版。',
  'update.errorUnexpectedPackage': '安装结果不是预览确认的包/版本；Host 会尝试恢复 profile，请到插件页核对。',
  'update.errorNotBundle': '该包没有 DSH bundle；Host 会尝试恢复 profile，请到插件页核对。',
  'update.errorIncompatible': '该版本与当前 DSH 不兼容。',
  'update.errorOperation': '安装或启用过程出错。',
  'update.errorManager': '插件管理不可用，未开始安装。',
  'update.installRejected': 'Host 拒绝安装（{code}）。',
  'update.reasonNoHmr': '未启用 HMR',
  'update.reasonPackageMoved': '包目录发生变化',
  'update.reasonHostModule': '涉及 Host 自身模块',
  'update.reasonUnmanaged': '插件在 Loader 之外运行',
  'update.reasonComparison': '无法比较已加载模块',
  'tab.total': '总',
  'tab.month': '月',
  'tab.week': '周',
  'tab.day': '日',
  'tab.tip.total': '启用以来（按自然月）',
  'tab.tip.month': '本月（按天）',
  'tab.tip.week': '本周（周一起，按天）',
  'tab.tip.day': '当日（按小时）',
  'col.provider': '供应商',
  'col.model': '实际模型',
  'col.requests': '请求数',
  'col.uncachedInput': '未缓存输入',
  'col.cacheRead': '缓存读',
  'col.cacheWrite': '缓存写',
  'col.output': '输出',
  'col.total': '总 Token',
  'table.label': '各供应商与实际模型的 Token 用量明细',
  'table.total': '合计',
  'cell.unknown': '未知',
  'cell.unknownPart': '含未知 {count}',
  'state.loading': '加载中…',
  'empty.title': '暂无用量记录',
  'empty.hint': '插件启用后产生的新用量会显示在这里',
  'error.title': '加载失败',
  'error.http': '服务返回 {status}',
  'error.network': '网络错误',
  'error.parse': '响应解析失败',
  'error.protocol': '响应格式不符合协议',
  'error.retry': '重试',
  'note.scope': '仅统计插件启用后的用量（自 {since} 起），不读取历史。',
  'note.scopePlain': '仅统计插件启用后的用量，不读取历史。',
  'chart.title': 'Token 趋势',
  'chart.unit.month': '按自然月',
  'chart.unit.week': '按自然周',
  'chart.unit.month-segment': '按月内分段',
  'chart.unit.day': '按天',
  'chart.unit.hour': '按小时',
  'chart.unitTip.month': '每个节点为一个自然月',
  'chart.unitTip.week': '每个节点为周一至周日 7 天',
  'chart.unitTip.month-segment': '每个节点为月内一段：1–7、8–14、15–21、22 日至月末，每月最多四段',
  'chart.unitTip.day': '每个节点为本地自然日',
  'chart.unitTip.hour': '每个节点为本地小时',
  'chart.grain.aria': '趋势粒度（只影响图表，不影响表格）',
  'chart.grain.month': '按月',
  'chart.grain.week': '按周',
  'chart.grain.day': '按天',
  'chart.grain.tip.month': '每页最多 24 段；每月最多四段：1–7、8–14、15–21、22 日至月末',
  'chart.grain.tip.week': '每页最多 24 段；每段为周一至周日 7 天',
  'chart.grain.tip.day': '每页最多 24 天；每个节点为一个自然日',
  'chart.pageTotal': '本页合计',
  'chart.unknownParts': '含未知 {count}',
  'chart.requests': '请求 {count}',
  'chart.empty': '该周期暂无趋势数据',
  'chart.allUnknown': '趋势数值均未知',
  'chart.allHidden': '已隐藏全部图例；再次点击图例即可显示',
  'chart.legend': '图例（点击切换显示）',
  'chart.pager': '趋势分页',
  'chart.page': '第 {page} / {count} 页',
  'chart.prev': '上一页',
  'chart.next': '下一页',
  'chart.latest': '最新',
  'chart.tableNote': '表格始终显示当前周期全量数据。',
  'chart.aria': '{unit} Token 趋势，第 {page} / {count} 页，共 {points} 个节点',
  'chart.totalSeries': '总量（本页逐桶）',
  'chart.totalTip': '每个节点汇总本页该时间桶内所有实际模型已上报的 Token，不受图例隐藏影响；只加已知值，整桶未知的节点断开，没有请求的桶记 0。',
  'chart.totalAria': '总量线：本页逐桶汇总所有模型已上报的 Token，合计 {sum}，其中 {partial} 个桶含未知上报、数值不完整，{broken} 个桶全部未知已断开',
  'chart.totalPartial': '{count} 个桶含未知上报，总量不完整',
  'chart.totalPointPartial': '该桶含未知上报，数值只是下界',
  'chart.modelsHidden': '已隐藏全部模型曲线；总量线仍按所有模型汇总',
  'history.group': '日/周时间导航',
  'history.prev.day': '上一天',
  'history.prev.week': '上一周',
  'history.next.day': '下一天',
  'history.next.week': '下一周',
  'history.prevTip.day': '前一天',
  'history.prevTip.week': '前一周',
  'history.nextTip.day': '后一天',
  'history.nextTip.week': '后一周',
  'history.dateAria': '选择日期，格式 YYYY-MM-DD；按浏览器时区选择自然日或自然周',
};

const DICT_EN: Record<string, string> = {
  'panel.title': 'Model usage',
  'page.title': 'Model usage',
  'page.subtitle': 'Token usage grouped by provider and actual model',
  'page.refresh': 'Refresh',
  'page.refreshing': 'Refreshing…',
  'page.updatedAt': 'Updated {time}',
  'update.local': 'Update (local)',
  'update.title': 'Local update',
  'update.panelAria': 'Local update',
  'update.hint': 'Enter the absolute path of a .tgz on the DSH host. Browser files are not uploaded; only @local/dsh-model-usage can be replaced.',
  'update.pathLabel': 'Host .tgz path',
  'update.pathPlaceholder': '/path/to/local-dsh-model-usage-0.2.3.tgz',
  'update.check': 'Check',
  'update.checking': 'Checking…',
  'update.confirmTitle': 'Confirm local update',
  'update.confirmHint': 'The package confirmed by the Host preview replaces the running copy. The update never restarts DSH; a required restart is stated explicitly.',
  'update.name': 'Package',
  'update.version': 'Version',
  'update.spec': 'Install spec',
  'update.specHint': 'The install uses the spec returned by the Host preview; the page never assembles it.',
  'update.confirm': 'Update',
  'update.back': 'Back',
  'update.install': 'Installing…',
  'update.applying': 'Applying…',
  'update.cancelling': 'Cancelling…',
  'update.cancel': 'Cancel install',
  'update.cancelNote': 'The install is already being applied and can no longer be cancelled.',
  'update.cancelFailed': 'The cancellation request failed; try again shortly.',
  'update.cancelUnavailable': 'This Host does not support cancelling the install.',
  'update.cancelled': 'Cancelled; the earlier version remains if the Host restored it.',
  'update.doneApplied': 'Updated to {version}; it is active.',
  'update.doneRestart': 'Installed {version}; restart DSH to load it ({reason}).',
  'update.doneOverridden': 'Installed {version}, but a higher layer overrides it; check the Plugins page.',
  'update.doneNoVersion': 'The update finished.',
  'update.failedTitle': 'Update failed',
  'update.failedInstall': 'The install did not finish; whether the earlier version remains depends on the stage that failed.',
  'update.failedEnable': 'The new version is installed but did not start; the earlier version no longer runs. Retry or reinstall from the Plugins page.',
  'update.unknownTitle': 'Result unknown',
  'update.unknown': 'No final result arrived; the install may still be running. Check the Plugins page and do not resubmit.',
  'update.log': 'Log: {path}',
  'update.openPlugins': 'View in Plugins',
  'update.close': 'Close',
  'update.retry': 'Retry',
  'update.again': 'Update again',
  'update.edit': 'Change path',
  'update.managerUnavailable': 'Plugin management is unavailable; the install cannot run.',
  'update.packageFixed': 'Only @local/dsh-model-usage is supported.',
  'update.pathLocked': 'The path cannot change while the install runs.',
  // 0.2.11: the whole 0.2.6 "latest" channel is retired host-side (410), so every
  // update.checkLatest / update.check* / update.checkFailed* key is gone.
  // 0.2.7: real modal + explicit-source version list.
  'update.dialogAria': 'Local update dialog',
  'update.closeTip': 'Close dialog (Esc)',
  'update.versionsTitle': 'Versions found by this check',
  'update.versionsEmpty': 'No verifiable @local/dsh-model-usage archive among the saved sources.',
  'update.emptyNoSources': 'No update source has been added yet; add one under Update sources & custom path before pressing Check.',
  'update.emptyAwaitCheck': '{count} source(s) saved; they are read only when you press Check in the footer.',
  'update.rowsCount': 'This check produced {count} installable candidate row(s).',
  'update.statusNewest': 'Newest',
  'update.versionsCurrent': 'Running version: {version}',
  'update.metadataUnavailable': 'The running version could not be read, so rows stay Unknown and install stays disabled.',
  'update.versionsTruncated': 'That directory exceeded the list budget and the result was truncated; an unlisted archive can still be added as its own source.',
  'update.versionsDropped': 'Ignored {count} unverifiable entries (incomplete fields or a different package).',
  'update.versionsRowAria': 'Local version list',
  'update.colVersion': 'Version',
  'update.colStatus': 'Status',
  'update.colPath': 'Archive path',
  'update.colAction': 'Action',
  'update.statusCurrent': 'Current',
  'update.statusNewer': 'Newer',
  'update.statusOlder': 'Older',
  'update.installAction': 'Install',
  'update.installNewerTip': 'Install {version}: the Host previews first, then you confirm explicitly.',
  'update.installCurrentTip': '{version} is already running; nothing to install.',
  'update.installOlderTip': '{version} is older than the running version; this only explains the official rollback, it never downgrades.',
  'update.rollingBack': 'Showing the official rollback steps for {version}; nothing was previewed and nothing was installed.',
  'update.rollbackTitle': 'Downgrading needs the official rollback flow',
  'update.rollbackBody': 'This page never attempts a downgrade. The official flow removes the running version on the Plugins page and then installs the target tarball (rolling back with the archived older tarball, in the official remove → install order), and it only runs after your explicit confirmation.',
  'update.rollbackTarget': 'Target version: {version}',
  'update.rollbackStepRemove': 'Step 1 (official CLI): dsh plugin --profile <name> remove @local/dsh-model-usage',
  'update.rollbackStepAdd': 'Step 2 (official CLI): dsh plugin --profile <name> add {path}',
  'update.rollbackFlow': 'Both steps follow DSH\'s official plugin flow for order and verification; each one needs its own explicit approval from you.',
  'update.rollbackDismiss': 'Got it',
  // 0.2.11: the read-only scan root (update.rootLabel/rootUnknown), the source radio labels
  // (update.sourceLocalLabel/sourceCustomLabel/sourceGroupAria) and the GitHub placeholder
  // (update.githubLabel/githubPlanned/githubDisabledTip) are deleted: a source is now only
  // ever a row the user added explicitly.
  'update.sourceKindDir': 'local directory',
  'update.sourceKindArchive': 'local archive',
  'update.sourceKindRemote': 'remote address',
  'update.sourceKindRepo': 'GitHub repository',
  'update.sourceHint': 'Four explicit kinds are accepted: an absolute DSH host directory, an absolute path to a .tgz on the DSH host (the Host previews only the strict v<version>/<this package>-<version>.tgz layout, so a .tar.gz spelling is not among them), a GitHub repository (owner/repo, or https://github.com/owner/repo), or an https remote archive address (.tgz or .tar.gz).',
  'update.sourceLabel': 'Host directory, archive path, GitHub repository or remote address',
  'update.sourcePlaceholder': '/path/to/artifacts or /path/to/local-dsh-model-usage-<version>.tgz or owner/repo or https://github.com/owner/repo/releases/download/…',
  'update.sourceHintDir': 'Local directory: only Host-allowed directories are listed, and the Host verifies every archive; no network request.',
  'update.sourceHintLocal': 'Local archive: the Host verifies it only; no network request.',
  'update.sourceHintRemote': 'Remote archive: the Host downloads and verifies it after you click Check; remote sources are off by default.',
  'update.sourceHintRepo': 'GitHub repository: the Host reads its published Releases page once, and only when you click Check (the first page by default, no .tgz asset downloaded). An installable tag is one carrying this package\'s local-dsh-model-usage-<version>.tgz plus a SHA256SUMS.txt beside it, on a repository on the Host allow-list with remote sources enabled (off by default).',
  // 0.2.13: the inline allowed-roots list is gone from the source manager; it is reached through
  // the Browse layer instead, so suggestTitle/suggestAdd/suggestSaved are deleted with it and the
  // browse* keys below take their place (the origin labels stay, they name a root in that layer).
  'update.sourceBrowse': 'Browse host',
  'update.browseTitle': 'Browse the DSH host',
  'update.browseDesc': 'Only directories the Host already allows. Nothing is read until you press List, and choosing a file only fills the input — Add still has to be your click.',
  'update.browseNoRoots': 'The Host reported no allowed directories (the metadata carries none).',
  'update.browseRootsAria': 'Directories the DSH host allows',
  'update.browseList': 'List',
  'update.browseListAria': 'List verified archives in {path}',
  'update.browseLoading': 'Reading {path}…',
  'update.browseListed': 'Verified archives in {path}',
  'update.browseNone': 'No archive in that directory passed verification.',
  'update.browseFilesAria': 'Selectable archives',
  'update.browseChoose': 'Use',
  'update.browseChooseAria': 'Fill {path} into the source input',
  'update.browseFillNote': 'This only fills the input; pressing Add is what saves the source.',
  'update.browseCancel': 'Cancel browsing',
  // 0.2.13: GitHub Releases listing rows — status, reasons, continuation and failure copy
  // (the zh/en parameter slots below must stay identical).
  'update.rowOriginRepo': 'From this run\'s GitHub Releases listing: the Host only read published pages and downloaded no asset; installing still needs one verified release-preview.',
  'update.runKindRepo': 'GitHub repository',
  'update.installReleaseTip': 'Install {tag} of {repo}: the Host fetches and verifies that one asset first, then you confirm.',
  'update.releaseBlocked': 'Not installable',
  'update.rowsHidden': '{max} rows is the display cap, so {count} more rows are not shown (they are still in the result, not missing).',
  'update.reasonTagNameNotSemver': 'The tag is not a version this package can compare, so it is listed for reference only.',
  'update.reasonVersionNotNewer': 'Not newer than the running version — listed for reference only.',
  'update.reasonNoTgzAsset': 'This release publishes no tarball at all; GitHub\'s automatic "Source code" archive is not an installable package.',
  'update.reasonAssetNameMismatch': 'A tarball exists, but its name is not this package\'s archive at this version, so it is not the file this release publishes.',
  'update.reasonAssetState': 'An asset has not finished uploading — this covers the tarball and the checksum sidecar, so nothing can be verified yet.',
  'update.reasonSumsMissing': 'There is no usable checksum manifest for that release — it may publish no SHA256SUMS.txt, or that asset may no longer be reachable. An archive we cannot verify is never offered for install.',
  'update.reasonDigestUnavailable': 'Neither a sidecar nor a published digest is available, so nothing can confirm this archive\'s integrity.',
  'update.reasonDigestMissing': 'Sidecar digest only — GitHub published no second digest to cross-check against.',
  'update.reasonPrerelease': 'Pre-release',
  'update.reasonDraft': 'Draft release (an unauthenticated query never sees drafts)',
  'update.reasonOther': 'constraint {code}',
  'update.loadMore': 'Read page {page} of {repo}',
  'update.releaseMoreAria': 'Continuation for {repo}',
  'update.releaseLoading': 'Reading page {page} of {repo}…',
  'update.releaseLoaded': '{repo}: {pages} pages read, {rows} rows',
  'update.releaseCeiling': 'This is the last page the Host allows (page {page} of at most {max}); older public releases were not read.',
  'update.releaseNoNext': 'The Host gave no validatable next page, so this listing is incomplete.',
  'update.releaseComplete': 'Every published release of this repository is listed.',
  'update.releaseRateInfo': 'GitHub anonymous quota: {remaining} of {limit} left.',
  'update.releaseBusy': 'A check is already running. This plugin makes one request at a time.',
  'update.releaseRateLimited': 'GitHub\'s anonymous API quota is used up for this address. No release asset was downloaded and nothing is retried automatically. Try again in {seconds} seconds{reset}.',
  'update.releaseRateWithReset': ' (quota resets {resetAt})',
  'update.releaseRateUnknown': 'GitHub\'s anonymous API quota is used up for this address. No release asset was downloaded and nothing is retried automatically. Try again a little later.',
  'update.releaseNotFound': 'That release is not found or not available at that repository (GitHub can also withhold one for legal reasons, which looks the same here).',
  'update.releaseVersionMismatch': 'The package inside that archive declares a different version than the release tag you picked, so it was not offered for install.',
  'update.releaseAssetUrlMismatch': 'The asset address in the release does not match the address this source would compose, so it was refused.',
  'update.releaseSumsEntryMissing': 'The sidecar has no entry for this archive, so its digest cannot be confirmed from it.',
  'update.releaseSumsMalformed': 'The sidecar is not a parseable checksum list, so it cannot attest anything.',
  'update.releaseDigestMismatch': 'The archive digest does not match one of the digests this host trusts. Two of those comparisons (pin against GitHub\'s published digest, and pin against the sidecar entry) fire before a single archive byte is fetched. The specific source goes to the log, not to this sentence.',
  'update.releasesFailedNetwork': 'Cannot reach the DSH host; the repository listing was not read.',
  'update.releasesFailedAuth': 'The session is no longer authorized; the repository listing was not read.',
  'update.releasesFailedUnavailable': 'This Host has no repository listing route.',
  'update.releasesFailedServer': 'The Host could not finish reading that repository listing.',
  'update.releasesFailedProtocol': 'The repository listing response was invalid and was dropped whole.',
  'update.releasesFailedRepoInvalid': 'Enter a repository as owner/repo (or its plain GitHub address) — nothing else is a source.',
  'update.releasesFailedRepoNotAllowed': 'This host\'s target allow-list does not name that repository — and this says nothing about whether the repository exists. For an address you named, the refusal happens before any request at all. For a redirect that lands in an unlisted repository, the hop is refused mid-chain (earlier requests to the allow-listed address already happened) and that repository is never contacted. Either way: nothing reaches disk, nothing is staged, nothing is installed. Add the exact owner/repo to remoteUpdateAllowedRepos, or pick an allow-listed one.',
  'update.releasesFailedPageInvalid': 'That page number is not available for this listing.',
  'update.releasesFailedTagInvalid': 'A tag must be a plain version (v0.2.13 or 0.2.13).',
  'update.releasesFailedTooLarge': 'The release listing is larger than the accepted limit, so it was refused instead of partially read.',
  'update.releaseSumsTooLarge': 'The SHA256SUMS.txt sidecar is larger than the accepted limit and was refused.',
  'update.releaseBodyTooLarge': 'The request body is larger than this route accepts (4 KiB); this is not about a listing or a checksum manifest, which keep their own codes.',
  'update.releaseFailedNoRequest': 'This host could not finish preparing the listing. No request was sent.',
  'update.releaseMalformed': 'The listing answer is not a usable release array, so it was refused.',
  'update.releaseTagNameNotComparable': 'That release\'s tag is not a comparable version, so no preview was made.',
  'update.releaseRemoteDisabled': 'Remote sources are off for this plugin (remoteUpdateEnabled). Nothing left this machine.',
  'update.releaseUpstreamError': 'The repository answered, but not successfully (a server-side error, or a refusal that is not a quota limit). Nothing was staged, written, extracted or installed. On the preview route an archive-step failure comes after the small SHA256SUMS.txt read, so this makes no claim about byte counts.',
  'update.releaseUpstreamRedirect': 'This host never follows a redirect on the API call, so the answer was refused instead. This is not a redirect loop, and it is unrelated to the normal redirect a release asset download takes.',
  'update.releaseUnreachable': 'The repository could not be reached at all (name lookup, TLS, socket, deadline, or too many redirects). Nothing was staged, written, extracted or installed; the honest claim here is about staging and installing, not about byte counts.',
  'update.releaseInvalidArchive': 'The download did not return a usable archive body (empty, or a non-success status), so it was refused before anything was staged — the small checksum manifest had already been read at that point.',
  'update.suggestOrigin.config': 'plugin config',
  'update.suggestOrigin.env': 'environment',
  'update.suggestOrigin.workspace': 'workspace',
  'update.sourceEdit': 'Edit',
  'update.sourceEditSave': 'Save',
  'update.sourceEditCancel': 'Cancel',
  'update.sourceEditAria': 'Edit address {index}',
  'update.listError': 'Reading that directory failed.',
  'update.listFailedNetwork': 'Cannot reach the DSH host; the version list was not read.',
  'update.listFailedAuth': 'The session is no longer authorized; the version list was not read.',
  'update.listFailedUnavailable': 'The version list endpoint is unavailable.',
  'update.listFailedServer': 'The host could not finish reading the version list.',
  'update.listFailedProtocol': 'The version list response was invalid.',
  'update.listFailedCode': 'Reading the version list failed ({code}).',
  'update.listFailedDirRequired': 'The Host requires an explicit directory; this client never calls the list route without one.',
  'update.listFailedDirInvalid': 'That is not a valid absolute host directory path.',
  'update.listFailedDirNotAllowed': 'That directory is not on the Host allow-list, so the Host never read it.',
  'update.listFailedDirUnavailable': 'That directory is missing, a symlink, not a directory, or unreadable.',
  'update.listFailedDisabled': 'The operator disabled local update checks (localUpdateCheck=false); explicit archive sources can still be previewed.',
  'update.previewInvalidPath': 'Enter an absolute path on the DSH host.',
  'update.previewInvalidAddress': 'Enter an absolute DSH host path to a .tgz, or an https remote archive address (.tgz or .tar.gz).',
  'update.previewNotFound': 'The file was not found.',
  'update.previewUnreadable': 'The file could not be read.',
  'update.previewNotPackage': 'The file is not a valid npm package.',
  'update.previewWrongPackage': 'The package is not @local/dsh-model-usage.',
  'update.previewNotBundle': 'The package declares no DSH bundle.',
  'update.previewTooLarge': 'The archive is too large.',
  'update.previewNotRegular': 'The path is not a regular file.',
  'update.previewBadArchive': 'The file is not a valid tgz.',
  'update.previewUnreadablePath': 'The host path could not be read.',
  'update.previewInvalidRequest': 'The preview request is invalid.',
  'update.previewUnauthorized': 'Your session has expired; refresh the page and try again.',
  'update.previewUnsupported': 'The preview request type is unsupported.',
  'update.previewNotNewer': 'The version is not newer than the running copy.',
  'update.previewInvalidVersion': 'The archive declares an invalid version.',
  'update.previewFailedHost': 'The Host preview failed.',
  'update.previewTOCTOU': 'The file can still change after the preview; the Host checks name and version after installing and attempts to restore the profile on a mismatch.',
  'update.previewProtocol': 'The Host preview response is invalid.',
  'update.previewNetwork': 'Could not reach the DSH host.',
  'update.previewUnavailable': 'The preview endpoint is unavailable (HTTP {status}).',
  'update.previewFailed': 'Preview failed ({code}).',
  // 0.2.9: single-input confirm block and the remote preflight sentences (off by default).
  'update.previewRemoteDisabled': 'Remote sources are off by default: an operator must set remoteUpdateEnabled on this plugin row, then retry.',
  'update.previewRemoteBusy': 'The Host is already handling another remote request; try again shortly.',
  'update.previewRemoteUnreachable': 'The Host could not read that remote address (network or proxy restriction).',
  'update.previewProxyUnsupported': 'A proxy is configured and the Host will not bypass it; ask the operator to check the proxy settings.',
  'update.previewUnsupportedForm': 'That address is not an installable archive address; for GitHub use the .tgz asset link from Releases.',
  'update.previewAddressBlocked': 'The Host address policy refused that address (https only, allow-listed hosts, no private ranges).',
  'update.previewRemoteDigest': 'The downloaded SHA256 did not match the Host digest; the archive was refused.',
  'update.previewPathNotAllowed': 'The Host previews only archives inside a v<version> directory of one of its own allowed artifact roots.',
  'update.previewSumsMissing': 'That version directory has no usable SHA256SUMS.txt, so the Host cannot verify this archive.',
  'update.previewDigestMismatch': 'The archive SHA-256 did not match the digest the Host holds for it (SHA256SUMS.txt beside a local archive, the configured pin for a remote one); the archive was refused.',
  'update.previewDirUnavailable': 'The Host artifact root holding that archive is missing, a symlink, not a directory, or unreadable, so the Host did not preview it.',
  'update.previewStagingUnavailable': 'The Host could not write its staging directory; the remote preflight did not finish.',
  'update.previewRemoteFailed': 'The Host remote preflight failed.',
  'update.previewRemoteUnavailable': 'This Host has no remote preflight route (HTTP {status}).',
  // 0.2.10: source-manager sub-dialog, sequential check run, nested confirm/rollback dialogs.
  // 0.2.11: the explanatory one-liners update.sourcesButtonTip / update.checkTip are deleted.
  'update.sourcesButton': 'Update sources & custom path',
  'update.footerAria': 'Update actions',
  'update.sourcesListAria': 'Saved update addresses',
  'update.sourcesTitle': 'Update sources & custom path',
  'update.sourcesAria': 'Update source manager',
  'update.sourceAdd': 'Add',
  'update.sourceDelete': 'Remove',
  'update.sourceDeleteAria': 'Remove address {index}',
  'update.sourcesEmpty': 'No saved address yet; the footer Check stays disabled until you add the first one.',
  'update.sourcesCount': '{count} of {max} saved',
  'update.sourcesTruncated': 'The saved list already holds {max} addresses; the extra entries were not restored.',
  'update.sourcesDropped': 'Ignored {count} stored addresses that are not allowed (credentials, query, fragment or malformed); they never reached the list.',
  'update.sourcesVolatile': 'This browser offers no usable local storage, so these addresses live only in the current page session.',
  'update.sourcesDone': 'Done',
  'update.sourcesCloseTip': 'Close source manager (Esc returns to the update dialog)',
  'update.sourceErrorInvalid': 'Not saved: use an absolute DSH host directory, an absolute path ending in .tgz (a .tar.gz spelling is outside the Host layout and can never be previewed), or an https remote archive address without credentials, ?query or #fragment.',
  'update.sourceErrorDuplicate': 'That address is already in the list.',
  'update.sourceErrorLimit': 'At most {max} addresses can be saved; remove an entry you no longer use first.',
  'update.sourceErrorStorage': 'Browser local storage is unavailable, so this change was not saved; the current list still works.',
  'update.sourceErrorNotFound': 'That row no longer exists.',
  'update.runRunning': 'Checking saved sources in order: {done} of {total}…',
  'update.runSummary': 'Check finished: {ok} succeeded, {failed} failed, {dropped} ignored.',
  'update.runFailure': 'Source {index} ({kind}): ',
  'update.runKindDir': 'local directory',
  'update.runKindArchive': 'local archive',
  'update.runKindRemote': 'remote address',
  'update.runTruncated': 'More than {max} sources were queued; only the first {max} were checked.',
  'update.runAria': 'Source check results',
  'update.statusUnknown': 'Unknown',
  'update.installUnknownTip': 'The running version is unknown, so there is no basis to compare {version} with; an unclassified row is never installed.',
  'update.rowOriginDir': 'From this run\'s host directory listing: the Host verified each archive and supplied the install spec.',
  'update.rowOriginLocal': 'From this run\'s local archive preview: the Host verified it and supplied the install spec.',
  'update.rowOriginRemote': 'From this run\'s remote preflight: the Host downloaded and verified it, and installs the local staged archive, not the address.',
  'update.subdialogCloseTip': 'Close (Esc returns to the previous layer)',
  'update.confirmAria': 'Local update confirmation',
  'update.confirmRepo': 'Source repository and tag',
  'update.confirmDigest': 'SHA256 (computed by the Host) and basis',
  'update.rollbackAria': 'Official rollback guidance',
  'update.errorAlreadyInstalled': 'This tgz has the same install spec as the installed copy, so the Host did not start; use a different file name or version path. This page never uninstalls the old copy.',
  'update.errorUnexpectedPackage': 'The install produced another package or version than the preview confirmed; the Host attempts to restore the profile. Check the Plugins page.',
  'update.errorNotBundle': 'The package declares no DSH bundle; the Host attempts to restore the profile. Check the Plugins page.',
  'update.errorIncompatible': 'The version is incompatible with this DSH.',
  'update.errorOperation': 'The install or activation failed.',
  'update.errorManager': 'Plugin management is unavailable; nothing was installed.',
  'update.installRejected': 'The Host refused the install ({code}).',
  'update.reasonNoHmr': 'HMR is off',
  'update.reasonPackageMoved': 'the package directory moved',
  'update.reasonHostModule': 'a Host module is involved',
  'update.reasonUnmanaged': 'the plugin runs outside the Loader',
  'update.reasonComparison': 'loaded modules could not be compared',
  // Tab labels are pinned to 总／月／周／日 in every language (spec).
  'tab.total': '总',
  'tab.month': '月',
  'tab.week': '周',
  'tab.day': '日',
  'tab.tip.total': 'Since enabled (by calendar month)',
  'tab.tip.month': 'This month (by day)',
  'tab.tip.week': 'This week (from Monday, by day)',
  'tab.tip.day': 'Today (by hour)',
  'col.provider': 'Provider',
  'col.model': 'Actual model',
  'col.requests': 'Requests',
  'col.uncachedInput': 'Uncached input',
  'col.cacheRead': 'Cache read',
  'col.cacheWrite': 'Cache write',
  'col.output': 'Output',
  'col.total': 'Total tokens',
  'table.label': 'Token usage detail by provider and actual model',
  'table.total': 'Total',
  'cell.unknown': 'Unknown',
  'cell.unknownPart': 'incl. {count} unknown',
  'state.loading': 'Loading…',
  'empty.title': 'No usage recorded yet',
  'empty.hint': 'New usage recorded after the plugin is enabled will appear here',
  'error.title': 'Failed to load',
  'error.http': 'Server returned {status}',
  'error.network': 'Network error',
  'error.parse': 'Could not parse the response',
  'error.protocol': 'Unexpected response format',
  'error.retry': 'Retry',
  'note.scope': 'Only usage recorded after the plugin was enabled (since {since}) is counted; history is not read.',
  'note.scopePlain': 'Only usage recorded after the plugin is enabled is counted; history is not read.',
  'chart.title': 'Token trend',
  'chart.unit.month': 'by calendar month',
  'chart.unit.week': 'by calendar week',
  'chart.unit.month-segment': 'by month segment',
  'chart.unit.day': 'by day',
  'chart.unit.hour': 'by hour',
  'chart.unitTip.month': 'Each node is one calendar month',
  'chart.unitTip.week': 'Each node is one Monday–Sunday week (7 days)',
  'chart.unitTip.month-segment': 'Each node is one month segment: 1–7, 8–14, 15–21, 22–month end (at most four per month)',
  'chart.unitTip.day': 'Each node is one local calendar day',
  'chart.unitTip.hour': 'Each node is one local hour',
  'chart.grain.aria': 'Trend granularity (affects the chart only, never the table)',
  'chart.grain.month': 'Months',
  'chart.grain.week': 'Weeks',
  'chart.grain.day': 'Days',
  'chart.grain.tip.month': 'Up to 24 buckets a page; at most four per month: 1–7, 8–14, 15–21, 22–month end',
  'chart.grain.tip.week': 'Up to 24 buckets a page; each bucket is one Monday–Sunday week',
  'chart.grain.tip.day': 'Up to 24 buckets a page; each bucket is one calendar day',
  'chart.pageTotal': 'Page total',
  'chart.unknownParts': 'incl. {count} unknown',
  'chart.requests': 'Requests {count}',
  'chart.empty': 'No trend data for this period',
  'chart.allUnknown': 'All trend values are unknown',
  'chart.allHidden': 'All series are hidden; click a legend item to show it',
  'chart.legend': 'Legend (click to toggle)',
  'chart.pager': 'Trend pages',
  'chart.page': 'Page {page} / {count}',
  'chart.prev': 'Previous',
  'chart.next': 'Next',
  'chart.latest': 'Latest',
  'chart.tableNote': 'The table always shows the full current period.',
  'chart.aria': '{unit} token trend, page {page} / {count}, {points} nodes',
  'chart.totalSeries': 'Total (per bucket, this page)',
  'chart.totalTip': 'Each node sums the tokens every actual model reported in that bucket on this page, regardless of legend hiding; only known values are added, a bucket whose reports are all unknown breaks the line, and a bucket with no request is 0.',
  'chart.totalAria': 'Total line: per-bucket sum of tokens reported by every model on this page; {sum} in total, {partial} buckets carry unknown reports and are incomplete, {broken} fully unknown buckets break the line',
  'chart.totalPartial': '{count} buckets carry unknown reports, so the total is incomplete',
  'chart.totalPointPartial': 'this bucket carries unknown reports, so the value is a lower bound',
  'chart.modelsHidden': 'All model series are hidden; the total line still sums every model',
  'history.group': 'Day and week navigation',
  'history.prev.day': 'Previous day',
  'history.prev.week': 'Previous week',
  'history.next.day': 'Next day',
  'history.next.week': 'Next week',
  'history.prevTip.day': 'Previous day',
  'history.prevTip.week': 'Previous week',
  'history.nextTip.day': 'Next day',
  'history.nextTip.week': 'Next week',
  'history.dateAria': 'Pick a date as YYYY-MM-DD; the civil day or week follows the browser time zone',
};

const DICTS: Record<string, Record<string, string>> = { zh: DICT_ZH, en: DICT_EN };

/** 语言探测：navigator.languages 优先，zh* → zh，其余 → en。 */
function detectLang(): string {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  if (nav) {
    const langs: unknown[] = Array.isArray(nav.languages) && nav.languages.length > 0
      ? nav.languages as unknown[]
      : (typeof nav.language === 'string' && nav.language ? [nav.language] : []);
    for (const tag of langs) {
      if (typeof tag === 'string' && /^zh/i.test(tag)) return 'zh';
    }
  }
  return 'en';
}

function interpolate(template: string, params?: Record<string, unknown>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match);
}

/** 词典直译（ctx.locale 不可用时的回退）。 */
function dictionaryTranslate(key: string, params?: Record<string, unknown>): string {
  const lang = detectLang();
  const dict = DICTS[lang] || DICT_EN;
  const template = dict[key] !== undefined ? dict[key] : DICT_EN[key];
  return interpolate(template !== undefined ? template : key, params);
}

/**
 * 宿主 locale 服务查不到键时会原样回吐键名（可能是裸 `history.prev`，
 * 也可能带命名空间前缀 `dshModelUsage.history.prev`）。0.2.3 装到真实 DSH 上
 * 露出的一串裸键就是这么来的。凡是这种输出都当作「没翻出来」处理：
 * 只有整串是点分标识符、并且去掉最前面的命名空间段后正好等于 key 时才判裸键，
 * 因此带插值参数的正常文案（`第 2 / 3 页`）不会被误伤。
 */
const RAW_KEY_SHAPE = /^[A-Za-z0-9_$]+(?:\.[A-Za-z0-9_$-]+)+$/;

function looksLikeRawKey(output: unknown, key: string): boolean {
  if (typeof output !== 'string') return true;
  const text = output.trim();
  if (text === '') return true;
  if (text === key) return true;
  if (!RAW_KEY_SHAPE.test(text)) return false;
  const parts = text.split('.');
  const keyParts = key.split('.');
  if (parts.length <= keyParts.length) return false;
  return parts.slice(parts.length - keyParts.length).join('.') === key;
}

/** 先问宿主翻译器，命中失败/抛错/回吐裸键时回退自带词典（并补插值）。 */
function safeTranslate(bound: Translate, key: string, params?: Record<string, unknown>): string {
  let out: unknown;
  try {
    out = bound(key, params);
  } catch {
    return dictionaryTranslate(key, params);
  }
  return looksLikeRawKey(out, key) ? dictionaryTranslate(key, params) : (out as string);
}

/** 优先走 Client locale 服务（随界面语言切换），失败回退自带词典。 */
function createTranslator(ctx?: ClientContextLike): Translate {
  const locale = ctx && ctx.locale;
  if (locale && typeof locale.register === 'function' && typeof locale.bind === 'function') {
    try {
      locale.register(NS, DICTS);
    } catch {
      /* 命名空间已注册（重复激活）：词典仍在，直接绑定。 */
    }
    try {
      const bound = locale.bind(NS);
      if (typeof bound === 'function') {
        return (key, params) => safeTranslate(bound as Translate, key, params);
      }
    } catch {
      /* 绑定失败：回退自带词典。 */
    }
  }
  return dictionaryTranslate;
}

/* ------------------------------------------------------------------ *
 * 纯函数：校验/归一化、排序、格式化
 * ------------------------------------------------------------------ */

/** 数字字段读取：合法非负有限数才被采信，其余一律 null（显示「未知」而非 0）。 */
function readCount(value: unknown): Count {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickNumbers(source: unknown): UsageNumbers {
  const obj = isPlainObject(source) ? source : {};
  const out = {} as UsageNumbers;
  for (const field of NUMBER_FIELDS) out[field] = readCount(obj[field]);
  // requests 含 unknownRequests：越界时按 requests 截断。
  if (out.requests !== null && out.unknownRequests !== null && out.unknownRequests > out.requests) {
    out.unknownRequests = out.requests;
  }
  return out;
}

function strOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function positiveIntOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1
    ? Math.floor(value)
    : fallback;
}

/** 归一化 timeline；缺字段/形状非法时返回 null（表格仍可显示）。 */
function normalizeTimeline(raw: unknown): UsageTimeline | null {
  if (!isPlainObject(raw)) return null;
  const unit = typeof raw.unit === 'string' && TIMELINE_UNITS[raw.unit] ? raw.unit as TimelineUnit : null;
  if (unit === null) return null;
  const rawPoints = Array.isArray(raw.points) ? raw.points : [];
  const points: TimelinePoint[] = [];
  for (const item of rawPoints) {
    if (!isPlainObject(item)) continue;
    const start = typeof item.start === 'string' && item.start.length > 0 ? item.start : null;
    if (start === null) continue;
    const values: TimelineValue[] = [];
    const rawValues = Array.isArray(item.values) ? item.values : [];
    for (const value of rawValues) {
      if (!isPlainObject(value)) continue;
      const parsed = pickNumbers(value);
      values.push({
        provider: strOrNull(value.provider),
        model: strOrNull(value.model),
        totalTokens: parsed.totalTokens,
        requests: parsed.requests,
        unknownRequests: parsed.unknownRequests,
      });
    }
    points.push({ start, values });
    // 客户端硬性上限：即使后端异常返回更多节点，也不让一页超过 24。
    if (points.length >= PAGE_SIZE) break;
  }
  const page = positiveIntOr(raw.page, 1);
  let pageCount = positiveIntOr(raw.pageCount, 1);
  if (page > pageCount) pageCount = page;
  return {
    unit,
    page,
    pageCount,
    pageSize: PAGE_SIZE,
    points,
  };
}

/**
 * 把后端响应归一化为页面可用的形状；结构非法时抛 TypeError
 * （由 source 归类为 'protocol' 问题）。timeline 单独容错：缺失/损坏时置 null。
 */
function normalizeSummary(raw: unknown, fallbackPeriod: string): UsageSummary {
  if (!isPlainObject(raw)) throw new TypeError('summary: payload is not an object');
  if (!isPlainObject(raw.totals)) throw new TypeError('summary: totals missing');
  if (!Array.isArray(raw.rows)) throw new TypeError('summary: rows missing');
  const rows = raw.rows.map((row: unknown): UsageRow => {
    const obj = isPlainObject(row) ? row : {};
    return { ...pickNumbers(obj), provider: strOrNull(obj.provider), model: strOrNull(obj.model) };
  });
  const civil = parseCivilDate(raw.date);
  const windowStart = strOrNull(raw.windowStart);
  const windowEnd = strOrNull(raw.windowEnd);
  return {
    period: typeof raw.period === 'string' ? raw.period : fallbackPeriod,
    tz: typeof raw.tz === 'string' ? raw.tz : '',
    enabledAt: strOrNull(raw.enabledAt),
    generatedAt: strOrNull(raw.generatedAt),
    totals: pickNumbers(raw.totals),
    rows,
    timeline: normalizeTimeline(raw.timeline),
    date: civil === null ? null : formatCivilDate(civil),
    windowStart: windowStart !== null && Number.isFinite(Date.parse(windowStart)) ? windowStart : null,
    windowEnd: windowEnd !== null && Number.isFinite(Date.parse(windowEnd)) ? windowEnd : null,
    clipped: typeof raw.clipped === 'boolean' ? raw.clipped : null,
  };
}

function compareText(a: string | null, b: string | null): number {
  const as = a === null ? '' : a;
  const bs = b === null ? '' : b;
  if (as < bs) return -1;
  if (as > bs) return 1;
  return 0;
}

/** 总 Token 降序；未知（null）排最后；并列按供应商、模型名稳定排序。 */
function sortRowsByTotalDesc(rows: UsageRow[]): UsageRow[] {
  const copy = (rows || []).slice();
  copy.sort((a, b) => {
    const at = a.totalTokens;
    const bt = b.totalTokens;
    if (at === null && bt === null) {
      return compareText(a.provider, b.provider) || compareText(a.model, b.model);
    }
    if (at === null) return 1;
    if (bt === null) return -1;
    return (bt - at) || compareText(a.provider, b.provider) || compareText(a.model, b.model);
  });
  return copy;
}

let countFormatter: { format(value: number): string } | null | undefined;
/** 千分位分组展示（en-US 分组，用于 requests 等非 Token 字段）。 */
function formatCount(value: number): string {
  if (countFormatter === undefined) {
    try {
      countFormatter = typeof Intl !== 'undefined' && typeof Intl.NumberFormat === 'function'
        ? new Intl.NumberFormat('en-US')
        : null;
    } catch {
      countFormatter = null;
    }
  }
  if (countFormatter) {
    try {
      return countFormatter.format(value);
    } catch {
      /* 回退到 String()。 */
    }
  }
  return String(value);
}

/** 精确整数（title/aria 用；不做 K/M/B/T 压缩）。 */
function formatExact(value: number): string {
  return String(value);
}

/** 纯数字串按三位分组；少于 4 位不加逗号。 */
function groupThousands(text: string): string {
  return text.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * 精确整数 + 三位逗号分组（悬停/tooltip/title/aria 用）。
 * 优先复用 formatCount（en-US 分组）；Intl 不可用时手动分组兜底。
 * 小于 1000 的数不会出现逗号；不压缩、不舍入、不丢数。
 */
function formatExactGrouped(value: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '';
  const integer = Math.trunc(value);
  const text = formatCount(integer);
  if (Math.abs(integer) >= 1000 && text.indexOf(',') === -1) {
    return groupThousands(String(integer));
  }
  return text;
}

const TOKEN_UNITS: Array<{ value: number; suffix: string }> = [
  { value: 1e12, suffix: 'T' },
  { value: 1e9, suffix: 'B' },
  { value: 1e6, suffix: 'M' },
  { value: 1e3, suffix: 'K' },
];

function trimDecimal(text: string): string {
  return text.replace(/\.?0+$/, '');
}

/**
 * 十进制 K/M/B/T 紧凑格式：最多 2 位小数，裁尾零。
 * 舍入后若达到 1000 则进位到更大单位（999999 → 1M）。
 */
function formatTokenCompact(value: Count): string {
  if (value === null || typeof value !== 'number' || !Number.isFinite(value) || value < 0) return '';
  if (value < 1000) {
    const roundedSmall = Math.round(value * 100) / 100;
    if (roundedSmall >= 1000) return formatTokenCompact(roundedSmall);
    return trimDecimal(roundedSmall.toFixed(2));
  }
  let unitIndex = TOKEN_UNITS.length - 1;
  for (let i = 0; i < TOKEN_UNITS.length; i++) {
    if (value >= TOKEN_UNITS[i].value) {
      unitIndex = i;
      break;
    }
  }
  let rounded = Math.round((value / TOKEN_UNITS[unitIndex].value) * 100) / 100;
  while (rounded >= 1000 && unitIndex > 0) {
    unitIndex -= 1;
    rounded = Math.round((value / TOKEN_UNITS[unitIndex].value) * 100) / 100;
  }
  const text = trimDecimal(rounded.toFixed(2));
  return text + TOKEN_UNITS[unitIndex].suffix;
}

/** ISO → 本地化时间文案；解析失败原样返回。 */
function formatTimestamp(iso: string | null): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  try {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(ms);
  } catch {
    return iso;
  }
}

/** 浏览器 IANA 时区；拿不到时回退 UTC。 */
function resolveTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof tz === 'string' && tz ? tz : 'UTC';
  } catch {
    return 'UTC';
  }
}

interface CivilDate {
  year: number;
  month: number;
  day: number;
}

/** 严格解析 YYYY-MM-DD；格式、日历或类型不合法都返回 null。 */
function parseCivilDate(value: unknown): CivilDate | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year
    || check.getUTCMonth() !== month - 1
    || check.getUTCDate() !== day
  ) return null;
  return { year, month, day };
}

/** CivilDate → YYYY-MM-DD。 */
function formatCivilDate(date: CivilDate): string {
  return String(date.year).padStart(4, '0') + '-' + pad2(date.month) + '-' + pad2(date.day);
}

/** 纯日历日加减；用 UTC 正午/午夜做算术，不受 DST 与浏览器时区影响。 */
function shiftCivilDate(value: string, days: number): string | null {
  const date = parseCivilDate(value);
  if (date === null || !Number.isFinite(days)) return null;
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + Math.trunc(days)));
  return formatCivilDate({
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  });
}

/** 某日所在自然周的周一（Monday–Sunday，ISO 周）。 */
function weekStartOf(value: string): string | null {
  const date = parseCivilDate(value);
  if (date === null) return null;
  const ms = Date.UTC(date.year, date.month - 1, date.day);
  const weekday = new Date(ms).getUTCDay(); // 0 = Sunday
  const offset = (weekday + 6) % 7; // Monday = 0
  return shiftCivilDate(value, -offset);
}

/** 某日所在周一至周日范围；start/end 都是 YYYY-MM-DD。 */
function weekRangeOf(value: string): { start: string; end: string } | null {
  const start = weekStartOf(value);
  if (start === null) return null;
  const end = shiftCivilDate(start, 6);
  return end === null ? null : { start, end };
}

/** 某年某月的最后一天（纯日历算术， month 为 1–12）。 */
function daysInMonth(year: number, month: number): number {
  if (!(year >= 1000 && year <= 9999) || !(month >= 1 && month <= 12)) return 30;
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** 某日属于月内第几段：0 = 1–7， 1 = 8–14， 2 = 15–21， 3 = 22–月末。 */
function monthSegmentIndex(day: number): number {
  if (day <= 7) return 0;
  if (day <= 14) return 1;
  if (day <= 21) return 2;
  return 3;
}

/**
 * 某日所在「月内分段」的起止日（含两端， YYYY-MM-DD）：
 * 第四段的终点永远是月末，所以 22 日之后不会再多出一天、也不会跨进下一个月。
 */
function monthSegmentRangeOf(value: string): { start: string; end: string; index: number } | null {
  const date = parseCivilDate(value);
  if (date === null) return null;
  const index = monthSegmentIndex(date.day);
  const startDay = MONTH_SEGMENT_DAYS[Math.min(index, MONTH_SEGMENT_COUNT - 1)];
  const start = formatCivilDate({ year: date.year, month: date.month, day: startDay });
  const candidate = shiftCivilDate(start, WEEK_BUCKET_DAYS - 1);
  const monthEnd = formatCivilDate({
    year: date.year,
    month: date.month,
    day: daysInMonth(date.year, date.month),
  });
  if (candidate === null) return null;
  // 段尾只在本月内截断；不足 7 天的第四段（2 月平年 22–28）同样成立。
  const end = candidate > monthEnd ? monthEnd : candidate;
  return { start, end, index };
}

/**
 * 时间节点的「桶跨度」（含首末两端）：
 * - week：周一 ~ 周日，恒 7 天；
 * - month-segment：段首日 ~ min(首日+6, 月末)，每月最多四段；
 * - month：1 日 ~ 月末； day/hour：就是当天。
 * 客户端只靠 start + unit 推导，Host 不需要为节点额外给 end。
 */
function bucketSpanOf(
  iso: string,
  unit: TimelineUnit,
  tz: string,
): { start: string; end: string } | null {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const p = zoneParts(ms, tz);
  const day = formatCivilDate({ year: p.year, month: p.month, day: p.day });
  if (unit === 'week') {
    // 桶首日就是周一（Host 的 startOfWeek 与 0.2.8 的 week 段都如此）；
    // 这里只按 7 天推终点，不再回找周一，免得非周一的 start 被算到上一周。
    const end = shiftCivilDate(day, WEEK_BUCKET_DAYS - 1);
    return end === null ? null : { start: day, end };
  }
  if (unit === 'month-segment') {
    const range = monthSegmentRangeOf(day);
    return range === null ? null : { start: range.start, end: range.end };
  }
  if (unit === 'month') {
    return {
      start: formatCivilDate({ year: p.year, month: p.month, day: 1 }),
      end: formatCivilDate({ year: p.year, month: p.month, day: daysInMonth(p.year, p.month) }),
    };
  }
  return { start: day, end: day };
}

/**
 * 区间轴文案：同月 `11-08~14`，跨月/跨年 `11-30~12-06`。
 * 年份永远由完整区间（ title/aria/tooltip）给出，轴上只保证「不重复、不歧义到相邻桶」。
 */
function bucketSpanLabel(span: { start: string; end: string }): string {
  const head = span.start.slice(5); // MM-DD
  if (span.start.slice(0, 7) === span.end.slice(0, 7)) return head + '~' + span.end.slice(8, 10);
  return head + '~' + span.end.slice(5, 10);
}

/** 区间的完整文案（ title/aria/tooltip）：`2026-11-02 ~ 2026-11-08`，单日只给一天。 */
function bucketSpanTitle(span: { start: string; end: string }): string {
  if (span.start === span.end) return span.start;
  return span.start + ' ~ ' + span.end;
}

/** 指定 IANA 时区的“今天”，返回 YYYY-MM-DD。 */
function todayCivilDate(tz: string, nowMs?: number): string {
  const ms = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const parts = zoneParts(ms, tz);
  return formatCivilDate({ year: parts.year, month: parts.month, day: parts.day });
}

/**
 * 当前视图的导航范围：day 为单日，week 为周一到周日；
 * 未选择日期（实时窗口）时以指定时区的今天为准。
 */
function historyRangeFor(
  period: PeriodId,
  date: string | null,
  tz: string,
  nowMs?: number,
): { anchor: string; start: string; end: string } {
  const today = todayCivilDate(tz, nowMs);
  const anchor = date !== null && parseCivilDate(date) !== null ? date : today;
  if (period === 'week') {
    const range = weekRangeOf(anchor) || { start: anchor, end: anchor };
    return { anchor, start: range.start, end: range.end };
  }
  return { anchor, start: anchor, end: anchor };
}

/**
 * 由 enabledAt 推出「最早能回看到的自然日」（同一浏览器时区）。
 * 缺失/非法一律返回 null：没有下界时导航保持可用，绝不因为一条未知的
 * 元数据把控件锁死或让控件消失。
 */
function enableBoundDay(enabledAt: unknown, tz: string): string | null {
  if (typeof enabledAt !== 'string') return null;
  const ms = Date.parse(enabledAt);
  if (!Number.isFinite(ms)) return null;
  return todayCivilDate(tz, ms);
}

interface HistoryNavStep {
  /** false = 这个方向已经到头：按钮仍然渲染，只是禁用。 */
  enabled: boolean;
  /** 目标锚点日期；null = 回到实时（当前）窗口，请求里不带 date。 */
  value: string | null;
}

interface HistoryNavPlan {
  /** 当前是否就是实时窗口（未选历史日期）。 */
  live: boolean;
  /** 实时窗口的锚点：day=今天，week=本周周一。 */
  liveAnchor: string;
  /** 生效锚点：day=所选自然日，week=所在周周一；实时时等于 liveAnchor。 */
  anchor: string;
  today: string;
  /** 日期框显示值：实时显示今天，历史显示所选自然日。 */
  inputValue: string;
  earliest: string | null;
  prev: HistoryNavStep;
  next: HistoryNavStep;
}

/**
 * 日/周页脚导航的纯计算：往前/往后一步落在哪天（或回到实时），以及两步是否可用。
 * - 下一步越过或到达实时窗口 → value=null（回到当前），到当前窗口后禁用；
 * - 上一步整段都早于启用日 → 禁用；enabledAt 未知时保持可用；
 * - 空账本 / timeline 缺失同样给出可用计划，控件永不消失。
 */
function planHistoryNav(
  period: 'day' | 'week',
  date: string | null,
  tz: string,
  enabledAt?: string | null,
  nowMs?: number,
): HistoryNavPlan {
  const today = todayCivilDate(tz, nowMs);
  const liveAnchor = period === 'week' ? (weekStartOf(today) || today) : today;
  const selected = date !== null && parseCivilDate(date) !== null ? date : null;
  const live = selected === null;
  const base = live ? today : (selected as string);
  const anchor = period === 'week' ? (weekStartOf(base) || base) : base;
  const stepDays = period === 'week' ? 7 : 1;
  const earliest = enableBoundDay(enabledAt === undefined ? null : enabledAt, tz);

  const prevTarget = shiftCivilDate(anchor, -stepDays);
  let prevEnabled = prevTarget !== null;
  if (prevEnabled && prevTarget !== null && earliest !== null) {
    // 整段都早于启用日才禁用：启用当天所在的周同样有数据可看。
    const prevTail = period === 'week' ? shiftCivilDate(prevTarget, stepDays - 1) : prevTarget;
    prevEnabled = prevTail !== null && prevTail >= earliest;
  }
  const nextTarget = shiftCivilDate(anchor, stepDays);
  const atLive = anchor >= liveAnchor;
  const nextEnabled = !live && !atLive && nextTarget !== null;
  const nextValue = nextEnabled && nextTarget !== null && nextTarget < liveAnchor ? nextTarget : null;

  return {
    live,
    liveAnchor,
    anchor,
    today,
    inputValue: live ? today : (selected as string),
    earliest,
    prev: { enabled: prevEnabled, value: prevTarget },
    next: { enabled: nextEnabled, value: nextValue },
  };
}

/**
 * 日期框 / 上下步的落点归一化：今天与未来一律回到实时窗口，
 * 周内任意一天等价于该周，落在当前周同样回到实时。
 */
function normalizeHistoryDate(
  period: 'day' | 'week',
  raw: string | null,
  tz: string,
  nowMs?: number,
): string | null {
  if (raw === null) return null;
  const civil = parseCivilDate(raw);
  if (civil === null) return null;
  const value = formatCivilDate(civil);
  const today = todayCivilDate(tz, nowMs);
  if (value >= today) return null;
  if (period === 'week') {
    const start = weekStartOf(value);
    const liveStart = weekStartOf(today);
    if (start === null || liveStart === null) return null;
    if (start >= liveStart) return null;
  }
  return value;
}

/** 粒度容错：未知/缺失一律回到默认 month（0.2.7 的行为，也是 Host 的默认）。 */
function normalizeGrain(value: unknown): GrainId {
  return typeof value === 'string' && GRAIN_SET[value] ? value as GrainId : DEFAULT_GRAIN;
}

/**
 * 构造统计 URL：chart=1 恒开；date 仅用于 day/week；page 只在显式回看旧页时出现。
 * 为兼容既有调用，第 4 个参数既可以是 page（0.2.2 用法），也可以是日期字符串。
 * 0.2.8：第 6 个参数 granularity 只对 total 有效，并且**默认 month 时省略**，
 * 所以总窗口默认的首屏 URL 与 0.2.7 逐字一致（Host 的默认也就是 month）。
 */
function buildSummaryUrl(
  endpoint: string,
  period: PeriodId,
  tz: string,
  pageOrDate?: number | string | null,
  dateOrPage?: number | string | null,
  granularity?: GrainId | null,
): string {
  let page: number | string | null | undefined = pageOrDate;
  let date: string | null = null;
  if (typeof pageOrDate === 'string') {
    date = pageOrDate;
    page = typeof dateOrPage === 'number' ? dateOrPage : null;
  } else if (typeof dateOrPage === 'string') {
    date = dateOrPage;
  }
  const params = new URLSearchParams();
  params.set('period', period);
  params.set('tz', tz);
  if (date !== null && (period === 'day' || period === 'week')) {
    const civil = parseCivilDate(date);
    if (civil !== null) params.set('date', formatCivilDate(civil));
  }
  params.set('chart', '1');
  if (typeof page === 'number' && Number.isFinite(page) && page >= 1) {
    params.set('page', String(Math.floor(page)));
  }
  if (period === 'total') {
    const grain = normalizeGrain(granularity);
    if (grain !== DEFAULT_GRAIN) params.set('granularity', grain);
  }
  return endpoint + '?' + params.toString();
}

/* ------------------------------------------------------------------ *
 * 时区 / 时间节点工具
 * ------------------------------------------------------------------ */

interface ZoneParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const zoneFormatterCache = new Map<string, Intl.DateTimeFormat | null>();

function zoneFormatter(tz: string): Intl.DateTimeFormat | null {
  const key = tz || 'UTC';
  if (zoneFormatterCache.has(key)) return zoneFormatterCache.get(key) ?? null;
  let formatter: Intl.DateTimeFormat | null = null;
  try {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: key,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
  } catch {
    try {
      formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: 'UTC',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      });
    } catch {
      formatter = null;
    }
  }
  zoneFormatterCache.set(key, formatter);
  return formatter;
}

function zoneParts(ms: number, tz: string): ZoneParts {
  const formatter = zoneFormatter(tz);
  if (!formatter) {
    const date = new Date(ms);
    return {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
      hour: date.getUTCHours(),
      minute: date.getUTCMinutes(),
      second: date.getUTCSeconds(),
    };
  }
  const parts = formatter.formatToParts(new Date(ms));
  const out: ZoneParts = { year: 1970, month: 1, day: 1, hour: 0, minute: 0, second: 0 };
  for (const part of parts) {
    if (part.type === 'year') out.year = Number(part.value);
    else if (part.type === 'month') out.month = Number(part.value);
    else if (part.type === 'day') out.day = Number(part.value);
    else if (part.type === 'hour') out.hour = Number(part.value) % 24;
    else if (part.type === 'minute') out.minute = Number(part.value);
    else if (part.type === 'second') out.second = Number(part.value);
  }
  return out;
}

function zoneOffsetMs(ms: number, tz: string): number {
  const p = zoneParts(ms, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - ms;
}

/** 本地墙钟时间 → UTC 毫秒（迭代校正，支持非整小时偏移与 DST）。 */
function zonedTimeToUtc(parts: ZoneParts, tz: string): number {
  const guess = Date.UTC(
    parts.year, parts.month - 1, parts.day,
    parts.hour, parts.minute, parts.second,
  );
  let ts = guess - zoneOffsetMs(guess, tz);
  ts = guess - zoneOffsetMs(ts, tz);
  ts = guess - zoneOffsetMs(ts, tz);
  return ts;
}

function pad2(value: number): string {
  return value < 10 ? '0' + value : String(value);
}

/**
 * 轴刻度文案：月 YYYY-MM、日 MM-DD、小时 HH:mm（用返回 tz 的实际分钟）；
 * 0.2.8 起 week / month-segment 给「首末两端」的区间短文案。
 */
function formatTickLabel(iso: string, unit: TimelineUnit, tz: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  if (SPAN_UNITS[unit]) {
    const span = bucketSpanOf(iso, unit, tz);
    if (span !== null) return bucketSpanLabel(span);
  }
  const p = zoneParts(ms, tz);
  if (unit === 'month') return p.year + '-' + pad2(p.month);
  if (unit === 'day') return pad2(p.month) + '-' + pad2(p.day);
  return pad2(p.hour) + ':' + pad2(p.minute);
}

/**
 * 完整刻度文案（title/aria/tooltip 用）：
 * - month/day/hour 与 0.2.7 逐字相同；
 * - week/month-segment 是**含两端**的完整区间，例：`2026-11-02 ~ 2026-11-08`。
 */
function formatTickTitle(iso: string, unit: TimelineUnit, tz: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  if (SPAN_UNITS[unit]) {
    const span = bucketSpanOf(iso, unit, tz);
    if (span !== null) return bucketSpanTitle(span);
  }
  const p = zoneParts(ms, tz);
  const date = p.year + '-' + pad2(p.month) + '-' + pad2(p.day);
  if (unit === 'month') return date.slice(0, 7);
  if (unit === 'day') return date;
  return date + ' ' + pad2(p.hour) + ':' + pad2(p.minute);
}

/**
 * 下一时间节点（UTC 毫秒）。
 * - hour：下一本地整点（用实际分钟，兼容 :30/:45 偏移与 DST）；
 * - day：下一本地自然日 00:00（DST 日可能是 23/25 小时）；
 * - week：+7 个本地日； month-segment：1→8→15→22→次月 1 日（月末之后不存在的段自然消失）；
 * - month：下一自然月 1 日 00:00。
 */
function computeNextBoundaryMs(iso: string, unit: TimelineUnit, tz: string): number | null {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  // 小时桶按实际时间每 1 小时一个：+1h 自动跨过 DST 的 23/25 小时日与重复小时，
  // 也不依赖 :00/:15/:30/:45 的本地偏移（格式化时才按 tz 显示实际分钟）。
  if (unit === 'hour') return ms + 60 * 60 * 1000;
  const p = zoneParts(ms, tz);
  let year = p.year;
  let month = p.month;
  let day = p.day;
  if (unit === 'day') {
    const rolled = new Date(Date.UTC(p.year, p.month - 1, p.day + 1));
    year = rolled.getUTCFullYear();
    month = rolled.getUTCMonth() + 1;
    day = rolled.getUTCDate();
  } else if (unit === 'week') {
    const rolled = new Date(Date.UTC(p.year, p.month - 1, p.day + WEEK_BUCKET_DAYS));
    year = rolled.getUTCFullYear();
    month = rolled.getUTCMonth() + 1;
    day = rolled.getUTCDate();
  } else if (unit === 'month-segment') {
    const index = monthSegmentIndex(p.day);
    if (index < MONTH_SEGMENT_COUNT - 1) {
      day = MONTH_SEGMENT_DAYS[index + 1];
    } else {
      // 第四段（22 日 ~ 月末）之后就是下月 1 日：月末那几天不会被算两次。
      day = 1;
      month = p.month + 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
    }
  } else {
    month = p.month + 1;
    day = 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  let next = zonedTimeToUtc({ year, month, day, hour: 0, minute: 0, second: 0 }, tz);
  if (!(next > ms)) {
    const fallbackDays = unit === 'day' ? 1 : unit === 'week' ? WEEK_BUCKET_DAYS : 28;
    next = ms + fallbackDays * 24 * 60 * 60 * 1000;
  }
  return next;
}

/** 自动刷新延时：临近边界时短，平时最长 5 分钟检查一次；已过边界则 30s 轮询。 */
function nextAutoRefreshDelay(timeline: UsageTimeline | null, tz: string, nowMs: number): number {
  if (!timeline || timeline.points.length === 0) return AUTO_REFRESH_MIN_DELAY * 15;
  const last = timeline.points[timeline.points.length - 1];
  const next = computeNextBoundaryMs(last.start, timeline.unit, tz);
  if (next === null) return AUTO_REFRESH_MAX_DELAY;
  const delta = next - nowMs;
  if (delta <= 0) return AUTO_REFRESH_DUE_POLL;
  return Math.max(AUTO_REFRESH_MIN_DELAY, Math.min(delta + 1000, AUTO_REFRESH_MAX_DELAY));
}

function pageIsVisible(): boolean {
  if (typeof document === 'undefined' || !document) return true;
  const state = (document as Document & { visibilityState?: string }).visibilityState;
  return state === undefined || state === 'visible';
}

/* ------------------------------------------------------------------ *
 * 图表几何 / 序列 / 配色
 * ------------------------------------------------------------------ */

/** X 坐标：1 居中、2 两端、3 左中右、更多在绘图区内均匀重排（最多 24 个）。 */
function xPositions(count: number): number[] {
  const n = Math.max(0, Math.min(PAGE_SIZE, Math.floor(Number.isFinite(count) ? count : 0)));
  const left = CHART.left;
  const right = CHART.width - CHART.right;
  if (n === 0) return [];
  if (n === 1) return [(left + right) / 2];
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(left + ((right - left) * i) / (n - 1));
  return out;
}

/**
 * 每种 unit 的刻度文案最长有多少个字符（保守的最坏值）：
 * hour「23:00」5、day「11-30」5、month「2026-11」7、
 * month-segment「11-08~14」8、week「11-30~12-06」11。
 */
function tickLabelChars(unit: TimelineUnit): number {
  if (unit === 'week') return 11;
  if (unit === 'month-segment') return 8;
  if (unit === 'month') return 7;
  return 5;
}

/** 一条刻度文案的保守宽度（SVG 用户单位，与 viewBox 同一坐标系）。 */
function tickLabelWidth(unit: TimelineUnit, chars?: number): number {
  const count = typeof chars === 'number' && chars > 0 ? chars : tickLabelChars(unit);
  return count * AXIS_CHAR_WIDTH;
}

/**
 * 选出要画 X 轴刻度的下标 —— 0.2.8 修掉「24 小时轴上 22:00 与 23:00 压在一起」：
 * - 先算一个步长 stride：相邻两个下标之间的像素距离必须 >= 最宽文案 + 空隙
 *   （stride=1 表示每点都画；12 点/24 点/31 点/4 段都用同一条规则，窄画布同理）；
 * - 末位刻度（最后一个数据点）**永远保留**，与它挤在同一空隙里的那一个让位，
 *   必要时连续让位，首位 0 不让；
 * - **锚点是不对称的**：首位 text-anchor=start（文案整体推向右），末位 text-anchor=end
 *   （推向左），中间才是 middle。所以贴着两端的那一对实际占位是 `w + w/2`，比中间的
 *   `w/2 + w/2` 多出半个文案宽 —— 只按 pitch 取样时，`week`（11 字）/`month-segment`
 *   这种宽文案在 24 桶页上仍会让首（末）两条真实相交。于是再对**最外侧两对**按
 *   edgePitch 各让位一次；被让位的永远不是 0 号也不是末位，数据点/折线/热区不受影响；
 * - 只决定「画哪几条文字」：数据点、折线、光环、透明热区、tooltip 一个都不减。
 */
function pickTickIndices(count: number, unit: TimelineUnit, labelWidth?: number): number[] {
  const n = Math.max(0, Math.min(PAGE_SIZE, Math.floor(Number.isFinite(count) ? count : 0)));
  if (n === 0) return [];
  if (n === 1) return [0];
  const left = CHART.left;
  const right = CHART.width - CHART.right;
  const step = (right - left) / (n - 1);
  const width = typeof labelWidth === 'number' && labelWidth > 0
    ? labelWidth
    : tickLabelWidth(unit);
  const pitch = width + AXIS_LABEL_GAP;
  const stride = Math.max(1, Math.min(n - 1, Math.ceil(pitch / step)));
  const out: number[] = [];
  for (let i = 0; i < n; i += stride) out.push(i);
  const last = n - 1;
  if (out[out.length - 1] !== last) {
    out.push(last);
    // 末位优先：把与它间距不足 stride 的前一个刻度让位（正常情况下只会让一次）。
    while (out.length > 2 && last - out[out.length - 2] < stride) out.splice(out.length - 2, 1);
  }
  // 外侧两对按「start/end 锚点」的真实占位再让位一次。out.length <= 2 时无处可让，
  // 而 n <= 3 的 step >= 320 远大于任何 edgePitch，永远走不到重叠。
  const edgePitch = width * 1.5;
  const edgeStride = Math.max(stride, Math.ceil(edgePitch / step));
  while (out.length > 2 && out[1] - out[0] < edgeStride) out.splice(1, 1);
  while (out.length > 2 && last - out[out.length - 2] < edgeStride) out.splice(out.length - 2, 1);
  return out;
}

function niceStep(raw: number): number {
  if (!(raw > 0)) return 1;
  // Token 数是整数：小量级时步长至少为 1，避免 0.5 之类的轴刻度。
  if (raw < 1) return 1;
  const exponent = Math.pow(10, Math.floor(Math.log10(raw)));
  const fraction = raw / exponent;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * exponent;
}

/** Y 轴：0 起、四等分、向上取整到 1/2/5×10^n。 */
function buildYAxis(maxValue: number): { max: number; ticks: number[] } {
  const safe = typeof maxValue === 'number' && Number.isFinite(maxValue) && maxValue > 0 ? maxValue : 1;
  const step = niceStep(safe / 4);
  const max = Math.max(step, Math.round(Math.ceil(safe / step) * step * 1e6) / 1e6);
  const ticks: number[] = [];
  for (let value = 0; value <= max + step / 2; value += step) {
    ticks.push(Math.round(value * 1000) / 1000);
  }
  return { max, ticks };
}

/** 稳定配色：同一 provider×model 任何时候都得到同一颜色。 */
const SERIES_COLORS: string[] = [
  '#3966d6', '#d4552f', '#2f9e69', '#b07b16', '#8a4bd1', '#0f8fa8',
  '#c03a73', '#6a7f2a', '#4c5bd4', '#a34d1f', '#17876f', '#8b5a2b',
];

/**
 * 0.2.13：总量线的身份。这个 key 是任何真实 provider×model 都拼不出来的形状——
 * seriesKey 的结果必定恰好含一个 U+001F 分隔符，而它一个都没有，因此永远不会撞车。
 * 它只用于图例的 hidden 映射与 data-dshmu-total，不参与任何请求或表格口径。
 * 0.2.16 起它还多一个用途：当作总量序列在 12 色板里的稳定取色种子（见 totalSeriesColor），
 * 也就是说它在**颜色**上也被当成一条普通序列对待，不再有专属色。
 */
const TOTAL_SERIES_KEY = '\u0000total';

function seriesKey(provider: string | null, model: string | null): string {
  return (provider === null ? '\u0000' : provider) + '\u001f' + (model === null ? '\u0000' : model);
}

/**
 * 稳定的色板下标（FNV-1a）。普通序列与总量序列走**同一个**哈希：
 * 同一个 key 任何时候都得到同一个起点，与出现顺序、分页、图例状态都无关。
 */
function paletteIndexForKey(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % SERIES_COLORS.length;
}

function colorForSeries(provider: string | null, model: string | null): string {
  return SERIES_COLORS[paletteIndexForKey(seriesKey(provider, model))];
}

/**
 * 0.2.16：总量线的取色 —— 和普通序列**同一个来源**（12 色板 `SERIES_COLORS`），
 * 不再有任何专属色：原先那支压过色板的主题中性色 `TOTAL_COLOR` 已删除。
 * 起点是 `TOTAL_SERIES_KEY` 自己的稳定哈希（等价于「把总量也当成一条序列」），
 * 然后从起点开始逐色向后让位，返回第一个 `usedColors` 里没有的颜色，尽量不与当前模型线重色；
 * 12 色全被占满时无色可让，退回稳定起点 —— 结果与传入顺序无关，也不会抛错。
 * `usedColors` 必须是**本页全部模型序列**的色（不按图例 hidden 过滤）：
 * 只有这样取消/勾选图例才不会让总量线当场换色。
 */
function totalSeriesColor(usedColors: string[] = []): string {
  const start = paletteIndexForKey(TOTAL_SERIES_KEY);
  const taken = new Set(usedColors);
  for (let offset = 0; offset < SERIES_COLORS.length; offset++) {
    const index = (start + offset) % SERIES_COLORS.length;
    if (!taken.has(SERIES_COLORS[index])) return SERIES_COLORS[index];
  }
  return SERIES_COLORS[start];
}

interface ChartSeries {
  key: string;
  provider: string | null;
  model: string | null;
  color: string;
  values: Array<Count | undefined>;
  knownTotal: number;
  unknownCount: number;
  requests: number;
}

/**
 * 0.2.13：折线的一个顶点。
 * `synthetic` 为真的顶点是「桶已被观测、但该序列没有上报」推出来的确认 0：
 * 它只参与走线，不生成圆点/热区/tooltip，也不进小计（见 splitSeriesValues）。
 */
interface SeriesVertex {
  index: number;
  value: number;
  synthetic?: boolean;
}

/**
 * 0.2.13：总量线。逐桶把所有 provider×model 已上报的 Token 求和，与图例 hidden 无关。
 * values 与 timeline.points 等长，每项只有两种取值：
 * - number：该桶已知值的和（桶里一条上报都没有 = 确认的 0）；
 * - null：该桶每条上报都是「未知」，没有可加的东西 —— 断开，绝不画成 0。
 * partial[i] 为真表示该桶既有已知也有未知 ⇒ 数值只是下界（不完整）。
 */
interface TotalSeries {
  key: string;
  /**
   * 0.2.16：普通 12 色板里的一种（见 `totalSeriesColor`），不再是主题中性色。
   * 折线描边、节点填充、光环、图例色块全都读这一个值。
   */
  color: string;
  values: Array<Count>;
  partial: boolean[];
  /**
   * 0.2.15：这一桶**至少有一条模型上报**（已知或未知都算）。
   * 它是「可查询」与「只是走线」的分界：一条上报都没有的空桶在数值上确实是 0，
   * 总量线照旧贴着 0 走过去（0.2.13 口径一字不改），但它没有东西可查 ⇒
   * 不画节点、不建热区、不进 tooltip、不进 Tab 顺序；而「报了 0」的桶是**真实 0**，
   * 节点必须可以点开。见 totalBucketIsNode。
   */
  reported: boolean[];
  partialCount: number;
  unknownCount: number;
  hasKnown: boolean;
  max: number;
}

interface ChartModel {
  series: ChartSeries[];
  /**
   * 0.2.13：叠在同一坐标系上的总量线。0.2.15 起它还带着一串自己的节点：
   * 数值不参与图例隐藏（隐藏任何模型都不改它），但可见性参与总量那条图例开关 ——
   * `collectPointHitTargets(model, series, total)` 只在调用方把 total 传进来时才进热区列表。
   */
  total: TotalSeries;
  pointCount: number;
  x: number[];
  y: { max: number; ticks: number[] };
}

function missingSlots(count: number): Array<Count | undefined> {
  const out: Array<Count | undefined> = [];
  for (let i = 0; i < count; i++) out.push(undefined);
  return out;
}

/**
 * 从 timeline 建立序列：缺失 = undefined（该桶没有这个序列的上报），
 * 显式 null = 未知（不画且不计 0）。0.2.13：undefined 不再一律断线——
 * 被两个已知点夹住的缺席在折线上按 0 走（splitSeriesValues），
 * null 依旧断开；同时产出与图例无关的总量线 model.total。
 */
function buildChartModel(timeline: UsageTimeline): ChartModel {
  const pointCount = timeline.points.length;
  const map = new Map<string, ChartSeries>();
  timeline.points.forEach((point, index) => {
    for (const value of point.values) {
      const key = seriesKey(value.provider, value.model);
      let series = map.get(key);
      if (!series) {
        series = {
          key,
          provider: value.provider,
          model: value.model,
          color: colorForSeries(value.provider, value.model),
          values: missingSlots(pointCount),
          knownTotal: 0,
          unknownCount: 0,
          requests: 0,
        };
        map.set(key, series);
      }
      if (value.totalTokens === null) {
        series.values[index] = null;
        series.unknownCount += 1;
      } else {
        series.values[index] = value.totalTokens;
        series.knownTotal += value.totalTokens;
      }
      if (value.requests !== null) series.requests += value.requests;
    }
  });
  // 图例顺序按 provider/model 稳定排列，翻页/切周期时不会因本页小计变化而重排。
  const series = Array.from(map.values()).sort((a, b) =>
    compareText(a.provider, b.provider) || compareText(a.model, b.model) || compareText(a.key, b.key));
  // 折线是相互独立的模型序列：单点峰值取各序列的最大值；0.2.13 起纵轴还必须容得下
  // 总量线——它按定义就是同一节点各序列之和，比任何单条线都高，不纳入 max 的话
  // 上线即被裁到画布外。max 与图例 hidden 无关，所以勾选/取消不会让纵轴跳变。
  let max = 0;
  for (const item of series) {
    for (const value of item.values) {
      if (typeof value === 'number' && Number.isFinite(value) && value > max) max = value;
    }
  }
  /*
   * 0.2.16：总量线取色时把**未被图例过滤**的整份序列色交给它，尽量挑一个本页没人用的。
   * 这里刻意用 `series` 而不是 `visibleSeries`：总量线的颜色是建模期决定的，
   * 不随图例开关变化（隐藏某条模型不会让总量线「忽然不重色了」而换色）。
   * 唯一会让它换色的是**数据本身**：翻到另一页、如果那一页多出一条序列正好占了它原本那一支，
   * 它就会让到下一支 —— 这是「不与当前模型重色」的必然代价，与图例状态无关，也不影响任何数值。
   */
  const total = buildTotalSeries(timeline, series.map((item) => item.color));
  if (total.max > max) max = total.max;
  return { series, total, pointCount, x: xPositions(pointCount), y: buildYAxis(max) };
}

/** 图表 y 坐标；单点序列与图表使用同一个非堆叠纵轴。 */
function chartYFor(model: ChartModel, value: number): number {
  const plotHeight = CHART.height - CHART.top - CHART.bottom;
  return CHART.top + (1 - value / model.y.max) * plotHeight;
}

/** 一个可命中的已知点（不可见 series / null / 缺失值不会进入列表）。 */
interface PointHitTarget {
  seriesKey: string;
  index: number;
  x: number;
  y: number;
  value: number;
}

/**
 * 收集当前可见 series 的所有已知点，供最近点裁决。
 * 0.2.15：可选的第三个参数把**总量点**也放进来，并且一律排在最后 ——
 * 与 `nearestPointAt` 的「等距先普通点」一起，保证总量点不会吞掉模型点。
 */
function collectPointHitTargets(
  model: ChartModel,
  seriesList: ChartSeries[],
  total?: TotalSeries | null,
): PointHitTarget[] {
  const targets: PointHitTarget[] = [];
  for (const series of seriesList) {
    for (let index = 0; index < series.values.length; index++) {
      const value = series.values[index];
      if (typeof value !== 'number' || !Number.isFinite(value)) continue;
      const x = model.x[index];
      if (typeof x !== 'number' || !Number.isFinite(x)) continue;
      targets.push({ seriesKey: series.key, index, x, y: chartYFor(model, value), value });
    }
  }
  if (total) {
    for (let index = 0; index < total.values.length; index++) {
      const value = total.values[index];
      // null（整桶全未知）永远不是命中目标：未知不当 0，也不该有可命中的点。
      if (typeof value !== 'number' || !Number.isFinite(value)) continue;
      // 一条上报都没有的空桶只是走线上的 0，不是可命中的节点（0.2.15）。
      if (!totalBucketIsNode(total, index)) continue;
      const x = model.x[index];
      if (typeof x !== 'number' || !Number.isFinite(x)) continue;
      targets.push({ seriesKey: total.key, index, x, y: chartYFor(model, value), value });
    }
  }
  return targets;
}

/**
 * 最近点裁决：只接受半径内的点；严格取距离最小者。
 * 等距（完全重合的边界情况）按传入顺序稳定取第一个，避免指针抖动时来回跳；
 * 0.2.15 在此之上再加一条明确的偏好：等距时永远先要**非总量**目标，
 * 于是总量点与模型点画在同一个位置时普通点不会被吞掉（总量点离得更近才轮到它）。
 */
function nearestPointAt(
  targets: PointHitTarget[],
  x: number,
  y: number,
  radius: number,
): PointHitTarget | null {
  const limit = typeof radius === 'number' && Number.isFinite(radius) && radius > 0
    ? radius
    : POINT_HIT_RADIUS;
  const maxDistanceSq = limit * limit;
  let best: PointHitTarget | null = null;
  let bestDistanceSq = Infinity;
  for (const target of targets) {
    const dx = target.x - x;
    const dy = target.y - y;
    const distanceSq = dx * dx + dy * dy;
    if (distanceSq > maxDistanceSq) continue;
    if (distanceSq < bestDistanceSq) {
      best = target;
      bestDistanceSq = distanceSq;
      continue;
    }
    if (distanceSq === bestDistanceSq && best && best.seriesKey === TOTAL_SERIES_KEY
      && target.seriesKey !== TOTAL_SERIES_KEY) {
      best = target;
    }
  }
  return best;
}

/** 0.2.15：这个 seriesKey 是不是总量序列（等距偏好、命中分段、渲染都看它）。 */
function isTotalSeriesKey(key: string): boolean {
  return key === TOTAL_SERIES_KEY;
}

/**
 * 0.2.15：这一桶的总量值不值得有一个可查询的节点。两个条件缺一不可：
 * - 数值已知（null = 整桶全未知；未知不补 0，也就没有点可查）；
 * - 这一桶**至少有一条上报**（`total.reported`）。一条上报都没有的空桶在数值上是 0，
 *   总量线贴着 0 走过去是事实，但把它做成节点等于凭空造一个「可查询的伪节点」。
 * 反过来，报了 0 的桶（有上报、已知和为 0）是**真实 0**：节点照旧画、照旧可点可聚焦。
 * 缺少 `reported` 数组的历史形状（例如测试里手搓的 total）按宽松处理，不误伤。
 */
function totalBucketIsNode(total: TotalSeries, index: number): boolean {
  const value = total.values[index];
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  if (Array.isArray(total.reported) && total.reported[index] !== true) return false;
  return true;
}

/**
 * 0.2.15：一次交互真正指向的那个点。模型点与总量点解析成同一个形状，
 * 于是 hover / focus / pin / tooltip / 键盘五条路径共用一套代码，不存在第二条流程。
 */
interface ActivePointTarget {
  /** tooltip 与 aria-label 开头的序列名。 */
  label: string;
  color: string;
  value: number;
  /** 只有总量桶会为真：该桶混有未知上报 ⇒ 数值只是下界。 */
  partial: boolean;
  isTotal: boolean;
  point: TimelinePoint;
  tooltipText: string;
}

/**
 * 0.2.15：交互引用 → 目标点。总量走 `totalVisible`（它自己的图例开关）+ 已知数值判定，
 * 模型走 `visibleSeries`；任何一条不满足就返回 null，隐藏的序列与换页后的旧引用
 * 都留不下 tooltip。
 */
function resolvePointTarget(
  ref: PointRef | null,
  ctx: {
    timeline: UsageTimeline;
    visibleSeries: ChartSeries[];
    total: TotalSeries;
    totalVisible: boolean;
    t: Translate;
    tz: string;
  },
): ActivePointTarget | null {
  if (!ref || ref.timeline !== ctx.timeline) return null;
  const point = ctx.timeline.points[ref.index];
  if (!point) return null;
  if (isTotalSeriesKey(ref.seriesKey)) {
    if (!ctx.totalVisible) return null;
    // null（整桶未知）与「一条上报都没有」的空桶都解析不出目标：未知不补 0，
    // 无请求的 0 也不是可查询节点 ⇒ 隐藏/翻页之后它留不下任何幽灵提示。
    if (!totalBucketIsNode(ctx.total, ref.index)) return null;
    const value = ctx.total.values[ref.index] as number;
    // partial = 该桶既有已知也有未知：数值只是下界，提示里必须说出来。
    const partial = ctx.total.partial[ref.index] === true;
    return {
      label: ctx.t('chart.totalSeries'),
      color: ctx.total.color,
      value,
      partial,
      isTotal: true,
      point,
      tooltipText: totalPointTooltipText(point, value, partial, ctx.timeline.unit, ctx.t, ctx.tz),
    };
  }
  const series = ctx.visibleSeries.find((item) => item.key === ref.seriesKey);
  if (!series) return null;
  const value = series.values[ref.index];
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return {
    label: seriesLabel(series, ctx.t),
    color: series.color,
    value,
    partial: false,
    isTotal: false,
    point,
    tooltipText: pointTooltipText(series, point, value, ctx.timeline.unit, ctx.t, ctx.tz),
  };
}

/** 交互引用：seriesKey + index + 产生该数据的 timeline 对象身份。 */
interface PointRef {
  seriesKey: string;
  index: number;
  timeline: UsageTimeline;
}

function pointRefKey(ref: PointRef | { seriesKey: string; index: number } | null): string {
  if (!ref) return '';
  return ref.seriesKey + '\u0000' + ref.index;
}

function samePointRef(a: PointRef | null, b: PointRef | null): boolean {
  if (!a || !b) return a === b;
  return a.timeline === b.timeline && a.seriesKey === b.seriesKey && a.index === b.index;
}

/**
 * 节点 tooltip / aria-label 的公共骨架：`序列名 · 桶时间 · 三位分组精确值 tokens`。
 * 0.2.15 把它从 pointTooltipText 里提出来，让总量点用同一个形状、同一个千分位，
 * 而不是另写一份容易漂移的文案。
 */
function pointTooltipLabelText(
  label: string,
  point: TimelinePoint,
  value: number,
  unit: TimelineUnit,
  t: Translate,
  tz: string,
): string {
  return label + ' · '
    + formatTickTitle(point.start, unit, tz) + ' · '
    + formatExactGrouped(value) + UI_CONTRACT.tooltipSuffix;
}

/** 模型点 aria-label / tooltip 共用的完整文案（精确数三位分组）。 */
function pointTooltipText(
  series: ChartSeries,
  point: TimelinePoint,
  value: number,
  unit: TimelineUnit,
  t: Translate,
  tz: string,
): string {
  return pointTooltipLabelText(seriesLabel(series, t), point, value, unit, t, tz);
}

/**
 * 0.2.15：总量点的同一份文案。唯一多出来的尾巴是「这个桶含未知上报」——
 * 数值只是下界，不能让人把环的高度读成确定的数。
 */
function totalPointTooltipText(
  point: TimelinePoint,
  value: number,
  partial: boolean,
  unit: TimelineUnit,
  t: Translate,
  tz: string,
): string {
  const base = pointTooltipLabelText(t('chart.totalSeries'), point, value, unit, t, tz);
  return partial ? base + ' · ' + t('chart.totalPointPartial') : base;
}

interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}
interface SvgNodeLike {
  ownerSVGElement?: SvgNodeLike | null;
  getBoundingClientRect?(): RectLike;
}
interface ChartPointerEventLike {
  clientX?: number;
  clientY?: number;
  currentTarget?: SvgNodeLike | null;
  key?: string;
  dshmuX?: number;
  dshmuY?: number;
  viewX?: number;
  viewY?: number;
  preventDefault?(): void;
  stopPropagation?(): void;
}

/**
 * 事件坐标 → viewBox 坐标。
 * 真实 DOM 用 SVG 的 getBoundingClientRect（兼容响应式缩放与 letterbox）；
 * 测试也可直接给 dshmuX/dshmuY（viewBox 坐标）。
 */
function eventViewBoxPoint(event: ChartPointerEventLike | null | undefined): { x: number; y: number } | null {
  if (!event) return null;
  const viewX = typeof event.dshmuX === 'number' ? event.dshmuX : event.viewX;
  const viewY = typeof event.dshmuY === 'number' ? event.dshmuY : event.viewY;
  if (typeof viewX === 'number' && Number.isFinite(viewX)
    && typeof viewY === 'number' && Number.isFinite(viewY)) {
    return { x: viewX, y: viewY };
  }
  const clientX = event.clientX;
  const clientY = event.clientY;
  if (typeof clientX !== 'number' || !Number.isFinite(clientX)
    || typeof clientY !== 'number' || !Number.isFinite(clientY)) return null;
  const current = event.currentTarget;
  if (!current) return null;
  const svg = current.ownerSVGElement ? current.ownerSVGElement : current;
  if (!svg || typeof svg.getBoundingClientRect !== 'function') return null;
  let rect: RectLike;
  try {
    rect = svg.getBoundingClientRect();
  } catch {
    return null;
  }
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
  // 与 SVG 默认 preserveAspectRatio="xMidYMid meet" 对齐：先扣掉 letterbox，
  // 再按统一缩放换算；页面较宽时不会把画布左右留白算进坐标。
  const scale = Math.min(rect.width / CHART.width, rect.height / CHART.height);
  if (!(scale > 0)) return null;
  const offsetX = (rect.width - CHART.width * scale) / 2;
  const offsetY = (rect.height - CHART.height * scale) / 2;
  return {
    x: (clientX - rect.left - offsetX) / scale,
    y: (clientY - rect.top - offsetY) / scale,
  };
}

/** tooltip 始终留在 viewBox 内，不扩大画布、不盖住指针。 */
function tooltipBoxFor(x: number, y: number): { x: number; y: number; width: number; height: number } {
  const width = 260;
  const height = 84;
  const gap = 10;
  let left = x - width / 2;
  if (left < 4) left = 4;
  if (left + width > CHART.width - 4) left = CHART.width - 4 - width;
  let top = y - height - gap;
  if (top < 4) top = y + gap;
  if (top + height > CHART.height - 4) top = CHART.height - 4 - height;
  return { x: left, y: top, width, height };
}

/**
 * 把序列拆成折线段（0.2.13 改了「缺席」这一档，其余逐字保留）：
 * - 显式 null = 未知 ⇒ 硬断开，绝不跨越它把两侧连起来，也绝不当 0；
 * - 夹在两个已知数值点之间的缺席（undefined）= 该桶已被观测但这个 provider×model
 *   没有上报 ⇒ 确认的 0，折线按 0 走过去，补出来的是 `synthetic` 顶点：
 *   不画圆点、不进热区、不进 tooltip/小计，Tab 顺序与节点计数因此不变；
 * - 段首/段尾的缺席没有另一端的已知点 ⇒ 不补、不外推（启用前、未来、页外的桶
 *   根本不在 values 里，同样不会被连接）；
 * - 单个已知点仍然只有一段（调用方按 length>=2 才画 path，圆点照旧）。
 */
function splitSeriesValues(values: Array<Count | undefined>): SeriesVertex[][] {
  const segments: SeriesVertex[][] = [];
  let current: SeriesVertex[] = [];
  let absent: number[] = [];
  values.forEach((value, index) => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      if (current.length > 0) {
        for (const gapIndex of absent) current.push({ index: gapIndex, value: 0, synthetic: true });
      }
      absent = [];
      current.push({ index, value });
      return;
    }
    if (value === undefined) {
      absent.push(index);
      return;
    }
    // null 与任何非法值：断开，并丢掉手头这段缺席——段尾缺席没有右端点，不补 0。
    if (current.length > 0) segments.push(current);
    current = [];
    absent = [];
  });
  if (current.length > 0) segments.push(current);
  return segments;
}

/**
 * 0.2.13：总量线。逐桶把所有 provider×model **已上报**的 Token 相加。
 * 口径与图表本页小计（summarizeTimelinePage）同源，只是拆到了每个桶上：
 * - 只加已知值，未知绝不按 0 计入；
 * - 桶里既有已知又有未知 ⇒ 记为 partial（数值是不完整的下界），由词典明说；
 * - 整桶只有未知 ⇒ null（断开）；
 * - 桶被观测但一条上报都没有 ⇒ 0（确实没有请求）。
 * 这里完全不读图例状态：隐藏任意模型都不会改变总量。
 * `usedColors`（0.2.16，可选）只影响**颜色**这一个字段，不参与任何数值口径：
 * 传入本页全部模型序列的色，总量线就会尽量挑一个不重色的常规色；省略时取稳定起点色。
 * 数值、partial、reported、max 与它逐字节无关 —— 独立调用 `buildTotalSeries(timeline)`
 * 的老用例不需要改一个字。
 */
function buildTotalSeries(timeline: UsageTimeline, usedColors: string[] = []): TotalSeries {
  const values: Array<Count> = [];
  const partial: boolean[] = [];
  const reported: boolean[] = [];
  let partialCount = 0;
  let unknownCount = 0;
  let hasKnown = false;
  let max = 0;
  for (const point of timeline.points) {
    let sum = 0;
    let known = 0;
    let unknown = 0;
    for (const value of point.values) {
      const tokens = value.totalTokens;
      if (tokens === null || typeof tokens !== 'number' || !Number.isFinite(tokens)) {
        unknown += 1;
      } else {
        sum += tokens;
        known += 1;
      }
    }
    const incomplete = known > 0 && unknown > 0;
    const bucket: Count = known > 0 ? sum : (point.values.length > 0 ? null : 0);
    values.push(bucket);
    partial.push(incomplete);
    // 0.2.15：上报标记 = 这一桶里有没有任何一条模型上报。无请求的空桶留在数值里（=0），
    // 但不许变成一个能被点开的「伪节点」。
    reported.push(point.values.length > 0);
    if (incomplete) partialCount += 1;
    if (bucket === null) {
      unknownCount += 1;
      continue;
    }
    hasKnown = true;
    if (bucket > max) max = bucket;
  }
  return {
    key: TOTAL_SERIES_KEY,
    color: totalSeriesColor(usedColors),
    values,
    partial,
    reported,
    partialCount,
    unknownCount,
    hasKnown,
    max,
  };
}

interface TimelinePageSummary {
  total: number | null;
  knownCount: number;
  unknownCount: number;
  requests: number;
  knownRequestCount: number;
  unknownRequests: number;
  missingRequests: number;
}

/** 图表本页小计：只汇总已知值；未知单列，不按 0 计入。 */
function summarizeTimelinePage(timeline: UsageTimeline): TimelinePageSummary {
  let total = 0;
  let knownCount = 0;
  let unknownCount = 0;
  let requests = 0;
  let knownRequestCount = 0;
  let unknownRequests = 0;
  let missingRequests = 0;
  for (const point of timeline.points) {
    for (const value of point.values) {
      if (value.totalTokens === null) {
        unknownCount += 1;
      } else {
        total += value.totalTokens;
        knownCount += 1;
      }
      if (value.requests === null) missingRequests += 1;
      else {
        requests += value.requests;
        knownRequestCount += 1;
      }
      if (value.unknownRequests !== null) unknownRequests += value.unknownRequests;
    }
  }
  return {
    total: knownCount > 0 ? total : null,
    knownCount,
    unknownCount,
    requests,
    knownRequestCount,
    unknownRequests,
    missingRequests,
  };
}

function seriesLabel(series: ChartSeries, t: Translate): string {
  const provider = series.provider === null ? t('cell.unknown') : series.provider;
  const model = series.model === null ? t('cell.unknown') : series.model;
  return provider + ' · ' + model;
}

/* ------------------------------------------------------------------ *
 * 数据源：按 period+page 缓存、请求竞态防串台、组件收尾清理
 * ------------------------------------------------------------------ */

interface AbortLike {
  abort(): void;
  signal: { aborted: boolean };
}
interface FetchLike {
  (url: string, init?: { signal?: AbortLike['signal'] }): Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
}

interface SummarySourceOptions {
  endpoint: string;
  getTz?: () => string;
  fetchImpl?: FetchLike;
}

function defaultFetch(url: string, init?: { signal?: AbortLike['signal'] }): Promise<{ ok: boolean; status: number; text(): Promise<string> }> {
  if (typeof fetch !== 'function') {
    return Promise.reject(new Error('fetch is unavailable'));
  }
  return fetch(url, init);
}

function httpError(status: number): Error & { kind: FetchProblem; status: number } {
  const err = new Error('HTTP ' + status) as Error & { kind: FetchProblem; status: number };
  err.kind = 'http';
  err.status = status;
  return err;
}

function taggedError(kind: FetchProblem, message: string): Error & { kind: FetchProblem } {
  const err = new Error(message) as Error & { kind: FetchProblem };
  err.kind = kind;
  return err;
}

function errorInfo(error: unknown): { problem: FetchProblem; status?: number; message: string } {
  if (isPlainObject(error)) {
    if (typeof error.kind === 'string') {
      return {
        problem: error.kind as FetchProblem,
        status: typeof error.status === 'number' ? error.status : undefined,
        message: typeof error.message === 'string' ? error.message : '',
      };
    }
    if (typeof error.message === 'string') return { problem: 'network', message: error.message };
  }
  return { problem: 'network', message: String(error) };
}

/* ------------------------------------------------------------------ *
 * 本地更新的预览、控制器与 UI
 * ------------------------------------------------------------------ */

interface PreviewFetchLike {
  (url: string, init: {
    method: string;
    headers: Record<string, string>;
    body: string;
  }): Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
}

/** 0.2.6：新版检查是 GET，没有请求体；与 preview 的 POST 形状分开定义。 */
interface ReadFetchLike {
  (url: string, init: {
    method: string;
    headers: Record<string, string>;
  }): Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
}

interface PreviewFailure extends Error {
  code: string;
  status?: number;
}

function previewFailure(code: string, status?: number): PreviewFailure {
  const error = new Error(code) as PreviewFailure;
  error.code = code;
  if (typeof status === 'number') error.status = status;
  return error;
}

/** 只接受 Host 的受限错误码；未知/超长内容不进入 DOM。 */
function safePreviewCode(value: unknown): string {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value) ? value : 'unknown';
}

function isSemver(value: string): boolean {
  return /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(value);
}

function defaultPreviewFetch(url: string, init: {
  method: string;
  headers: Record<string, string>;
  body: string;
}): Promise<{ ok: boolean; status: number; text(): Promise<string> }> {
  if (typeof fetch !== 'function') return Promise.reject(new Error('fetch is unavailable'));
  return fetch(url, init);
}

/**
 * 请 Host 预览一个宿主机 tgz。客户端只读取 Host 返回的 spec/name/version；
 * 不自行拼 spec，也不在预览阶段安装。
 * @param path - 用户在统计页输入的 DSH 宿主机绝对路径。
 * @param fetchImpl - 测试注入；生产为同源 fetch。
 * @returns Host 确认的安装目标。
 */
async function previewLocalUpdate(path: string, fetchImpl?: PreviewFetchLike): Promise<LocalUpdatePreview> {
  const request = fetchImpl || defaultPreviewFetch;
  let response: { ok: boolean; status: number; text(): Promise<string> };
  try {
    response = await request(PREVIEW_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ path }),
    });
  } catch (_error) {
    throw previewFailure('network');
  }
  let text: string;
  try {
    text = await response.text();
  } catch (_error) {
    throw previewFailure('network');
  }
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch (_error) {
    body = null;
  }
  if (!response.ok) {
    const rawCode = isPlainObject(body)
      ? (typeof body.error === 'string' ? body.error : typeof body.code === 'string' ? body.code : '')
      : '';
    const code = rawCode !== ''
      ? safePreviewCode(rawCode)
      : response.status === 404 ? 'unavailable'
        : response.status === 401 || response.status === 403 ? 'unauthorized'
          : response.status === 405 ? 'method-not-allowed'
            : response.status === 415 ? 'unsupported-media-type' : 'server';
    throw previewFailure(code, response.status);
  }
  if (!isPlainObject(body)) throw previewFailure('protocol');
  const spec = typeof body.spec === 'string' ? body.spec : '';
  const name = typeof body.name === 'string' ? body.name : '';
  const version = typeof body.version === 'string' ? body.version : '';
  if (name !== UPDATE_PACKAGE) throw previewFailure('wrong-package');
  if (!isSemver(version)) throw previewFailure('protocol');
  if (spec.trim() === '' || spec.startsWith('-') || spec.includes('\u0000')
    || !/^(?:\/|file:)/i.test(spec) || !/\.(?:tgz|tar\.gz)(?:#.*)?$/i.test(spec)) {
    throw previewFailure('protocol');
  }
  return { spec, name: UPDATE_PACKAGE, version };
}

function previewErrorInfo(error: unknown, origin?: SourceLinkKind): LocalUpdateError {
  if (isPlainObject(error) && typeof error.code === 'string') {
    const retryAfter = (error as { retryAfterSeconds?: unknown }).retryAfterSeconds;
    const resetAt = (error as { resetAtIso?: unknown }).resetAtIso;
    return {
      code: safePreviewCode(error.code),
      ...(typeof error.status === 'number' ? { status: error.status } : {}),
      ...(typeof error.message === 'string' ? { detail: error.message } : {}),
      ...(origin === undefined ? {} : { origin }),
      // 0.2.13：只有 rate-limited 会带这两个字段；非整数 / 非 ISO 的值一律当「不知道」。
      ...(retryAfter === undefined ? {} : {
        retryAfter: typeof retryAfter === 'number' && Number.isInteger(retryAfter) && retryAfter >= 0
          ? retryAfter : null,
      }),
      ...(resetAt === undefined ? {} : { resetAt: typeof resetAt === 'string' ? resetAt : null }),
    };
  }
  return { code: 'network' };
}

/** 宿主机绝对路径：只接受以 / 开头、无 NUL/换行、长度受限的字符串。 */
function isHostAbsolutePath(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 4096
    && value.charAt(0) === '/'
    && value.indexOf('\u0000') === -1
    && value.indexOf('\n') === -1
    && value.indexOf('\r') === -1;
}

/** 安装规格必须是绝对路径或 file: URL，且指向 .tgz/.tar.gz；与 preview 的口径一致。 */
function isInstallSpec(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && !value.startsWith('-')
    && value.indexOf('\u0000') === -1
    && /^(?:\/|file:)/i.test(value)
    && /\.(?:tgz|tar\.gz)(?:#.*)?$/i.test(value);
}

/** 0.2.9：远程预检回执里的来源 kind；Host 只可能回答这一种。 */
const REMOTE_SOURCE_KIND = 'remote';

/**
 * 0.2.9：Host 暂存并校验过的那份本机存档规格：file: 前缀或绝对路径，
 * 剥离协议头之后必须仍是绝对路径、仍落在 .tgz/.tar.gz 上。
 * 远程 URL 永远不可能通过这一关 —— 安装 RPC 只收本机暂存件。
 */
function isStagedArchiveSpec(value: unknown): value is string {
  if (!isInstallSpec(value)) return false;
  let bare = value;
  if (/^file:/i.test(bare)) bare = bare.slice(5);
  if (bare.startsWith('//')) bare = bare.slice(2);
  return bare.charAt(0) === '/'
    && bare.indexOf('\u0000') === -1
    && LOCAL_ARCHIVE_RE.test(bare);
}

/** 0.2.9：截出 https URL 的主机名（去端口、去凭据）；形状不合法返回 null。 */
function urlHostnameOf(value: string): string | null {
  const match = URL_AUTHORITY_RE.exec(value);
  if (!match) return null;
  const authority = match[1];
  if (authority.indexOf('@') !== -1) return null;
  const colon = authority.lastIndexOf(':');
  const host = colon === -1 ? authority : authority.slice(0, colon);
  if (host === '' || !URL_HOSTNAME_RE.test(host)) return null;
  return host.toLowerCase();
}

/** 0.2.11：归档/URL 之外的第二段协议头（例如 /c:/x）绝不当作目录来源。 */
const PATH_SCHEME_RE = /^[A-Za-z][A-Za-z0-9+.-]*:/;
/** 0.2.11：路径里出现任何控制字符（含 NUL/CR/LF）都不接受；空格仍然允许。 */
const PATH_CONTROL_RE = /[\u0000-\u001f\u007f]/;

/**
 * 0.2.11：把一串宿主机路径规范成「目录」形态，不合法返回 null。
 * 纯字符串判断：不发请求、不 stat、不读目录、不排定时器。
 * 条件：以 / 开头、不是根目录、不以 .tgz/.tar.gz 结尾、没有 ?query/#fragment、
 * 没有第二段协议头、没有控制字符；尾部斜杠被剥掉（Host 自己也会规范化）。
 */
function normalizeHostDirectory(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (raw === '' || raw === '/' || raw.length > UPDATE_PATH_MAX_LENGTH) return null;
  if (!isHostAbsolutePath(raw)) return null;
  if (LOCAL_ARCHIVE_RE.test(raw)) return null;
  if (raw.indexOf('?') !== -1 || raw.indexOf('#') !== -1) return null;
  if (PATH_CONTROL_RE.test(raw)) return null;
  if (PATH_SCHEME_RE.test(raw.slice(1))) return null;
  let bare = raw;
  while (bare.length > 1 && bare.charAt(bare.length - 1) === '/') bare = bare.slice(0, -1);
  if (bare === '/' || bare.length > UPDATE_PATH_MAX_LENGTH) return null;
  return bare;
}

/**
 * 0.2.13：把一串输入规范成 canonical `owner/repo` slug；不是仓库形态就返回 null。
 * 纯字符串判断：零请求、零文件访问、零状态改动。与 Host 的 §2 语法一字不差
 * （`^[A-Za-z0-9._-]{1,100}/[A-Za-z0-9._-]{1,100}$`，canonical 一律小写）。
 * 接受且只接受这三种写法：
 *   · `https://github.com/owner/repo` —— 不多一段路径、无 query、无 fragment、无凭据、仅默认端口；
 *   · `github.com/owner/repo`（可带 www.、`.git` 尾巴、结尾斜杠）—— 同一个仓库的裸写法；
 *   · `owner/repo` —— 仅在**无歧义**时：两段都过仓库名字法、首段不含 `.`（否则像主机名）、
 *     尾段不是归档后缀（`.tgz`/`.tar.gz`/`.zip`/`.gz`，那更像相对路径而不是仓库）。
 * @param value - 输入框里的原文或存储里的一串。
 * @returns canonical 小写 slug；不是仓库时 null。
 */
function normalizeRepoSlug(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (raw === '' || raw.length > RELEASE_REPO_MAX_LENGTH) return null;
  if (PATH_CONTROL_RE.test(raw)) return null;
  if (raw.indexOf('@') !== -1 || raw.indexOf('?') !== -1 || raw.indexOf('#') !== -1) return null;
  // 写法一：canonical https 形态。锚死在「恰好两段」上，多一段就还是归档 URL。
  // 结尾那一个斜杠不参与判定（Host 的 canonical 形态没有它，用户手写常有）。
  const noSlash = raw.endsWith('/') ? raw.slice(0, -1) : raw;
  const noGit = noSlash.endsWith('.git') ? noSlash.slice(0, -4) : noSlash;
  const asUrl = GITHUB_REPO_URL_RE.exec(noGit);
  if (asUrl !== null) {
    const slug = (asUrl[1] + '/' + asUrl[2]).toLowerCase();
    return GITHUB_REPO_SLUG_RE.test(slug) ? slug : null;
  }
  const asBare = GITHUB_REPO_BARE_RE.exec(noGit);
  if (asBare !== null) {
    const slug = (asBare[1] + '/' + asBare[2]).toLowerCase();
    return GITHUB_REPO_SLUG_RE.test(slug) ? slug : null;
  }
  // 写法三：裸 owner/repo，且只在没有歧义时。
  if (raw.indexOf(':') !== -1 || raw.indexOf('\\') !== -1) return null;
  if (raw.charAt(0) === '/' || raw.charAt(0) === '.' || raw.charAt(0) === '-') return null;
  const slash = raw.indexOf('/');
  if (slash <= 0 || slash !== raw.lastIndexOf('/') || raw.indexOf('/', slash + 1) !== -1) return null;
  const owner = raw.slice(0, slash);
  // `.git` 尾巴是克隆地址的写法，不是仓库名的一部分；归档后缀的裸串则一律不当仓库。
  const name = raw.slice(slash + 1).replace(/\.git$/i, '');
  if (!REPO_SEGMENT_RE.test(owner) || !REPO_SEGMENT_RE.test(name)) return null;
  // 首段带 `.` 更像主机名（x.test/a、github.com/owner），不当仓库 slug；www 同理。
  if (owner.indexOf('.') !== -1 || owner === 'www') return null;
  // 尾段是归档后缀 → 那是一个相对路径/文件名，不是仓库名（宁可 invalid，也不猜）。
  if (/\.(?:tgz|tar\.gz|zip|gz)$/i.test(name)) return null;
  const slug = (owner + '/' + name).toLowerCase();
  return GITHUB_REPO_SLUG_RE.test(slug) ? slug : null;
}

/** 0.2.13：仓库 tag → 那一个版本串（`v1.2.3` 与 `1.2.3` 两种拼写都接受）。 */
function releaseTagVersionOf(tag: unknown): string | null {
  if (typeof tag !== 'string' || !RELEASE_TAG_RE.test(tag) || !RELEASE_TAG_VERSION_RE.test(tag)) {
    return null;
  }
  return tag.charAt(0) === 'v' || tag.charAt(0) === 'V' ? tag.slice(1) : tag;
}

/**
 * 0.2.13：Host 列出的行里哪些原因**挡住安装**（hard），哪些只是标签（soft）。
 * 口径以宿主 lane 冻结的集合为准：校验和旁文件（SHA256SUMS.txt）缺失是 hard，
 * 完全没有任何摘要佐证是 `digest-unavailable`（也是 hard），只有「有旁文件、没 API digest」
 * 才是 soft 的 `digest-missing`。客户端不靠这个集合替 Host 判定可安装性（那是 `installable`），
 * 它只作为**第二道闸**：Host 说可以但这里看到 hard 码时，一律不给安装入口。
 */
const RELEASE_HARD_REASONS: Record<string, boolean> = {
  'tag-name-not-semver': true,
  'version-not-newer': true,
  'no-tgz-asset': true,
  'asset-name-mismatch': true,
  'asset-state-not-uploaded': true,
  'sums-missing': true,
  'digest-unavailable': true,
};
const RELEASE_SOFT_REASONS: Record<string, boolean> = {
  'prerelease': true,
  'draft': true,
  'digest-missing': true,
};

/** 0.2.13：一行是否真的有安装入口 —— Host 的 installable 与我这一侧的 hard 码闸同时成立，且确实更新。 */
function releaseRowInstallable(row: RepoReleaseRow | null): boolean {
  if (row === null || typeof row !== 'object') return false;
  if (row.installable !== true || row.newer !== true) return false;
  if (!RELEASE_TAG_RE.test(row.tag) || releaseTagVersionOf(row.tag) === null) return false;
  if (typeof row.version !== 'string' || !isSemver(row.version)) return false;
  for (let index = 0; index < row.reasons.length; index += 1) {
    if (RELEASE_HARD_REASONS[row.reasons[index]] === true) return false;
  }
  return true;
}

/**
 * 0.2.11：把一条输入判成五种之一 —— 宿主机目录 / 宿主机归档 / 远程归档 / GitHub 仓库 / 不可提交。
 * 纯字符串判断：不发请求、不读文件、不排定时器、不改任何状态。
 * - archive = 宿主机绝对路径且以 .tgz 结尾（含 #fragment）→ POST /local-update/preview {path}；
 *             宿主机 .tar.gz 拼写不在 Host 的严格布局里，按 invalid 看待：不保存、不提交；
 * - dir     = 宿主机绝对目录路径（无归档后缀、无 query/fragment）→ GET /local-update/versions?dir=…；
 * - repo    = 0.2.13：canonical `owner/repo`（也接受 https://github.com/owner/repo 与无歧义裸 slug）
 *            → POST /remote-update/releases {repo[,page]}；这一类**永不**是归档预检的输入，
 *              也永不因为被识别就发请求：只有显式「检查」/「加载更多」才会；
 * - remote  = https **归档** URL（含 …/releases/download/<tag>/<file>.tgz）
 *            → POST /remote-update/preview {url}；裸 github.com/owner/repo 已归入 repo 一类；
 * - invalid = 其它任何值：不提交、不写 error 通道，只由短提示说明接受哪四种格式。
 * 只有 archive 与 remote 会被送进归档预览路由；dir 永远只走带 dir 参数的只读列表路由；
 * repo 永远只走那两条 releases/release-preview 路由，且必须经用户点击。
 * @param value - 输入框里的原文或存储里的一串（首尾空白会被忽略）。
 */
function classifyUpdateSource(value: unknown): UpdateSourceInfo {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (raw === '' || raw.length > UPDATE_PATH_MAX_LENGTH) {
    return { kind: 'invalid', value: raw, url: null };
  }
  // 宿主机存档优先：绝对路径 + .tgz 后缀（#fragment 与 isInstallSpec 同口径）。
  if (isHostAbsolutePath(raw) && LOCAL_ARCHIVE_ROW_RE.test(raw)) {
    return { kind: 'archive', value: raw, url: null };
  }
  // 0.2.13：仓库形态优先于「归档 URL」判定 —— 恰好两段的 github.com 地址是仓库，
  // 带 /releases/download/… 的才是归档；canonical slug 一律小写。
  const repo = normalizeRepoSlug(raw);
  if (repo !== null) return { kind: 'repo', value: repo, url: null, repo };
  if (raw.length <= UPDATE_REMOTE_MAX_LENGTH && HTTPS_URL_RE.test(raw)
    && !URL_UNSAFE_CHARS_RE.test(raw)) {
    const host = urlHostnameOf(raw);
    if (host === null) return { kind: 'invalid', value: raw, url: null };
    return {
      kind: 'remote',
      value: raw,
      url: raw,
      remote: host === 'github.com' ? REMOTE_HOST_GITHUB : REMOTE_HOST_HTTPS,
      host,
    };
  }
  // 最后是显式目录：只有绝对路径才可能被列出来。
  const dir = normalizeHostDirectory(raw);
  if (dir !== null) return { kind: 'dir', value: dir, url: null };
  return { kind: 'invalid', value: raw, url: null };
}

/* ------------------------------------------------------------------ *
 * 0.2.10：来源地址的持久化 / 规范化 / 合并（纯函数层，零网络、零定时器）
 * ------------------------------------------------------------------ */

/** 浏览器本机存储的最小形状（测试注入替身；生产读 localStorage）。 */
interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** 0.2.10：整份存储文本的读取上限；超过就当没有读过（畸形/超大 blob 绝不进 DOM）。 */
const SOURCE_STORE_MAX_TEXT = 65536;

/** localStorage 是否可用；隐私模式/禁用存储时它会抛，这里一律当不可用处理。 */
function defaultStorage(): StorageLike | null {
  const globalAny: Record<string, unknown> = typeof globalThis === 'object' && globalThis !== null
    ? globalThis as Record<string, unknown> : {};
  const candidate = globalAny.localStorage;
  if (!candidate || typeof candidate !== 'object') return null;
  const store = candidate as StorageLike;
  if (typeof store.getItem !== 'function' || typeof store.setItem !== 'function') return null;
  return store;
}

/**
 * 0.2.11：一条地址能不能持久化。纯字符串判断：不发请求、不读文件、不改状态。
 * 形状先过 classifyUpdateSource（宿主机目录 / 宿主机 .tgz 绝对路径 / https 存档地址），
 * 再叠加「持久化专用」的更严边界：
 *   · 任何 fragment（#…）都拒 —— npm 的 #fragment 尾巴没有保存价值，且是 token 的常见藏身处；
 *   · 远程地址带 query（?…）或任何 @（凭据）都拒 —— 预签名 URL 与 user:pass 都不得落盘；
 *   · 远程地址仍受 2048、宿主机路径仍受 4096 的既有上限（由 classify 把关）。
 * 注意：宿主机路径里允许出现空格与 @（目录名如 @scope 很常见），远程地址里才禁 @。
 * 存进去的是「提交时会用的那一形态」：裸 github.com/owner/repo 归一为 https:// URL，
 * 目录尾部斜杠被剥掉，于是清单里显示的串与真正交给 Host 的串永远一致。
 * @param value - 输入框里的原文或存储里的一串。
 * @returns 规范地址；不可持久化时 null。
 */
function normalizeSourceLink(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (raw === '') return null;
  const info = classifyUpdateSource(raw);
  if (info.kind === 'invalid') return null;
  if (raw.indexOf('#') !== -1) return null;
  if (info.kind === 'remote') {
    if (raw.indexOf('?') !== -1) return null;
    if (raw.indexOf('@') !== -1) return null;
    if (info.url === null || info.url.length > UPDATE_REMOTE_MAX_LENGTH) return null;
    return info.url;
  }
  return info.value;
}

/** 0.2.11：一条地址的通道归属；不可识别时 null（与 normalizeSourceLink 同一口径）。 */
function sourceKindOf(value: string): SourceLinkKind | null {
  const kind = classifyUpdateSource(value).kind;
  return kind === 'invalid' ? null : kind;
}

/**
 * 0.2.10：解码存储文本。逐条重新过 normalizeSourceLink：存储是用户的，
 * 可能被别的标签页或旧版本写过 —— 形状不对的一律丢弃并计数，
 * dropped 是纯数字，被丢掉的原文绝不进 DOM。信封形状不对（含版本不认识）整份忽略。
 */
function decodeSourceStore(text: unknown): { items: string[]; dropped: number; truncated: boolean } {
  const items: string[] = [];
  let dropped = 0;
  let truncated = false;
  if (typeof text !== 'string' || text === '' || text.length > SOURCE_STORE_MAX_TEXT) {
    return { items, dropped, truncated };
  }
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch (_error) {
    return { items, dropped, truncated };
  }
  if (!isPlainObject(body) || body.version !== SOURCE_STORE_VERSION) return { items, dropped, truncated };
  const list = body.items;
  if (!Array.isArray(list)) return { items, dropped, truncated };
  const seen: Record<string, boolean> = {};
  for (let index = 0; index < list.length; index += 1) {
    const value = normalizeSourceLink(list[index]);
    if (value === null || seen[value] === true) {
      dropped += 1;
      continue;
    }
    if (items.length >= SOURCE_MAX_ITEMS) {
      truncated = true;
      dropped += 1;
      continue;
    }
    seen[value] = true;
    items.push(value);
  }
  return { items, dropped, truncated };
}

/** 0.2.10：写盘形状 —— 只有 {version,items}，除地址原文外没有任何字段。 */
function encodeSourceStore(items: string[]): string {
  return JSON.stringify({ version: SOURCE_STORE_VERSION, items });
}

/** 0.2.10：读取持久化列表；存储不可用/读取抛错时返回空列表并标出原因。 */
function readSourceLinks(storage: StorageLike | null): UpdateSourcesState {
  if (storage === null) {
    return { items: [], dropped: 0, truncated: false, error: null, available: false };
  }
  let text: string | null = null;
  try {
    text = storage.getItem(SOURCE_STORAGE_KEY);
  } catch (_error) {
    return { items: [], dropped: 0, truncated: false, error: 'storage-failed', available: false };
  }
  const decoded = decodeSourceStore(text);
  return {
    items: decoded.items, dropped: decoded.dropped, truncated: decoded.truncated,
    error: null, available: true,
  };
}

/** 0.2.10：写一次持久化列表；返回 null = 成功，否则是受限错误码。 */
function writeSourceLinks(storage: StorageLike | null, items: string[]): string | null {
  if (storage === null) return 'storage-unavailable';
  try {
    storage.setItem(SOURCE_STORAGE_KEY, encodeSourceStore(items));
    return null;
  } catch (_error) {
    return 'storage-failed';
  }
}

/** 0.2.10：spec → 显示与去重用的本机绝对路径（剥 file:/ 与 #fragment，与 isStagedArchiveSpec 同口径）。 */
function bareArchivePath(spec: string): string {
  let bare = spec;
  if (/^file:/i.test(bare)) bare = bare.slice(5);
  if (bare.startsWith('//')) bare = bare.slice(2);
  const hash = bare.indexOf('#');
  if (hash !== -1) bare = bare.slice(0, hash);
  return bare;
}

/**
 * 0.2.11：Host 预览回执（archive / remote）→ 可以显示、也可以安装的一行。
 * 三道校验缺一不可：name 必须是本包、版本必须严格 SemVer、spec 必须是
 * 「宿主机存档 / Host 暂存件」规格（远程 URL 永远过不了 isStagedArchiveSpec）。
 * 任一项不合法 → null：调用方只计数，这一行绝不进 DOM，也绝不进安装 RPC。
 * @param preview - face.preview / face.previewRemote 的返回值。
 * @param currentVersion - 参照版本：不扫描的元数据，或同一次检查里目录回显的 currentVersion。
 * @param sourceValue - 产生这一行的**那条已保存来源原文**；来源被编辑/删除时按它剔除。
 */
function mergedEntryFromPreview(
  preview: LocalUpdatePreview | null,
  currentVersion: unknown,
  sourceValue: string,
): MergedVersionEntry | null {
  if (!preview || typeof preview !== 'object') return null;
  if (preview.name !== UPDATE_PACKAGE) return null;
  if (!isSemver(preview.version)) return null;
  if (!isStagedArchiveSpec(preview.spec)) return null;
  if (typeof sourceValue !== 'string' || sourceValue === '') return null;
  const path = bareArchivePath(preview.spec);
  if (!isHostAbsolutePath(path) || !LOCAL_ARCHIVE_RE.test(path)) return null;
  return {
    path,
    spec: preview.spec,
    name: UPDATE_PACKAGE,
    version: preview.version,
    status: classifyLocalVersion(preview.version, currentVersion),
    origin: preview.origin === 'remote' ? 'remote'
      : (preview.origin === 'repo' ? 'repo' : 'archive'),
    sourceValue,
  };
}

/**
 * 0.2.11：Host 目录列表回执（GET versions?dir=…）→ 若干行。
 * 每一行单独过与预览同一道闸：name 是本包、spec 是宿主机归档规格、
 * version 严格 SemVer、path 宿主机绝对路径；不合法的只计数（dropped），绝不进 DOM。
 * @param info - parseVersionsEnvelope 的产出。
 * @param sourceValue - 被显式检查的那条目录来源原文。
 * @param currentVersion - 参照版本；缺省时退回这份回执自带的 currentVersion。
 */
function mergedEntriesFromListing(
  info: LocalVersionsInfo | null,
  sourceValue: string,
  currentVersion: unknown,
): { entries: MergedVersionEntry[]; dropped: number } {
  const entries: MergedVersionEntry[] = [];
  if (info === null || typeof sourceValue !== 'string' || sourceValue === '') {
    return { entries, dropped: 0 };
  }
  const reference = currentVersion === null || currentVersion === undefined
    ? info.currentVersion
    : currentVersion;
  let dropped = info.dropped;
  for (let index = 0; index < info.versions.length; index += 1) {
    const row = info.versions[index];
    if (row.name !== UPDATE_PACKAGE || !isStagedArchiveSpec(row.spec)
      || !isSemver(row.version) || !isHostAbsolutePath(row.path)) {
      dropped += 1;
      continue;
    }
    entries.push({
      path: row.path,
      spec: row.spec,
      name: UPDATE_PACKAGE,
      version: row.version,
      status: classifyLocalVersion(row.version, reference),
      origin: 'dir',
      sourceValue,
    });
  }
  return { entries, dropped };
}

/** 0.2.11：来源管理里那条受限错误码 → 文案 key。 */
const SOURCE_ERROR_KEYS: Record<string, string> = {
  'invalid': 'update.sourceErrorInvalid',
  'duplicate': 'update.sourceErrorDuplicate',
  'limit': 'update.sourceErrorLimit',
  'not-found': 'update.sourceErrorNotFound',
  'storage-unavailable': 'update.sourceErrorStorage',
  'storage-failed': 'update.sourceErrorStorage',
};

function sourceErrorText(code: string | null, t: Translate): string {
  if (code === null || code === '') return '';
  const key = SOURCE_ERROR_KEYS[code];
  return key === undefined ? t('update.sourceErrorInvalid') : t(key);
}

/** 0.2.11：一行在显示与操作上的判定；'unknown' = 没有可用的运行版本作参照。 */
type DisplayVersionState = LocalVersionStatus | 'unknown';

/** 显示用的一行：来源标签 + 可点的那条通道，绝不携带任何未校验字段。 */
interface DisplayVersionRow {
  key: string;
  version: string;
  path: string;
  state: DisplayVersionState;
  /** 这一行来自哪一类显式来源：宿主机目录 / 宿主机存档 / 远程地址 / GitHub 仓库。 */
  origin: SourceLinkKind;
  /** 产生这一行的那条已保存来源原文（安装闸与陈旧剔除都看它）。 */
  sourceValue: string;
  /**
   * 0.2.11 起唯一的「已经拿到 Host 权威 spec」载体。
   * 0.2.13：GitHub Releases 的列表行**没有** spec（列表里永远不该出现），所以那一类行这里是 null。
   */
  entry: MergedVersionEntry | null;
  /** 0.2.13：来自某条仓库来源的一行已发布 Release；不是 release 行时为 null。 */
  release: RepoReleaseRow | null;
  /** 0.2.13：这一格到底给不给安装入口（Host 的 installable + 客户端 hard 码闸 + 确实更新）。 */
  installable: boolean;
  /** 0.2.13：release 行的展示用「路径」替代串（`owner/repo@tag`），绝不是一个宿主机路径。 */
  label: string;
}

/** 0.2.13：一行 release 在路径那一列里显示的身份串（无协议头、无 URL，只是 repo@tag）。 */
function releaseRowLabel(row: RepoReleaseRow): string {
  return row.sourceValue + '@' + row.tag;
}

/**
 * 0.2.11/0.2.13：把「这次检查的成功项」排成一张表。
 * 行序 = 版本降序（同版本按路径稳定）；同路径或同 spec 只留第一条。
 * 0.2.13 加进 GitHub Releases 的列表行：它们没有 spec、没有下载过任何资产，
 * 因此永远只能以「带原因的标签行」出现，安装入口只给真正合格的 tag。
 * 版本解析不出来的行排在最后（保持 Host 给出的相对顺序），绝不因为不可解析就消失。
 * 0.2.10 的「默认本机列表永远在前」随隐式扫描一起删除：这里没有任何一行不是显式检查来的。
 */
function buildDisplayRows(
  run: SourceCheckRun | null,
  currentVersion: unknown,
): DisplayVersionRow[] {
  const rows: DisplayVersionRow[] = [];
  const seen: Record<string, boolean> = {};
  const merged = run === null ? [] : run.results;
  const listings = run === null || run.listings === undefined ? [] : run.listings;
  const knownReference = typeof currentVersion === 'string' && STRICT_SEMVER_RE.test(currentVersion);
  const extra: MergedVersionEntry[] = [];
  for (let index = 0; index < merged.length; index += 1) {
    const entry = merged[index];
    if (seen[entry.path] === true || seen[entry.spec] === true) continue;
    seen[entry.path] = true;
    seen[entry.spec] = true;
    extra.push(entry);
  }
  extra.sort((a, b) => {
    const order = compareSemverText(b.version, a.version);
    if (!Number.isNaN(order) && order !== 0) return order;
    if (a.path === b.path) return 0;
    return a.path < b.path ? -1 : 1;
  });
  // 0.2.13：release 行按 tag 去重（同一条仓库来源多页读取时同一 tag 只出现一次）。
  const releaseRows: RepoReleaseRow[] = [];
  for (let index = 0; index < listings.length; index += 1) {
    const listing = listings[index];
    if (listing === null || listing === undefined) continue;
    for (let row = 0; row < listing.rows.length; row += 1) {
      const item = listing.rows[row];
      const identity = 'repo:' + item.sourceValue + ':' + item.tag;
      if (seen[identity] === true) continue;
      seen[identity] = true;
      releaseRows.push(item);
    }
  }
  releaseRows.sort((a, b) => {
    const order = compareSemverText(b.version, a.version);
    if (!Number.isNaN(order) && order !== 0) return order;
    // 不可比较的行（版本解析不出来）留在尾部，并保持 repo/tag 的稳定次序。
    const left = releaseRowLabel(a);
    const right = releaseRowLabel(b);
    if (left === right) return 0;
    return left < right ? -1 : 1;
  });
  for (let index = 0; index < extra.length; index += 1) {
    const entry = extra[index];
    rows.push({
      key: entry.origin + ':' + entry.spec,
      version: entry.version,
      path: entry.path,
      state: knownReference ? classifyLocalVersion(entry.version, currentVersion) : 'unknown',
      origin: entry.origin,
      sourceValue: entry.sourceValue,
      entry,
      release: null,
      installable: true,
      label: entry.path,
    });
  }
  for (let index = 0; index < releaseRows.length; index += 1) {
    const item = releaseRows[index];
    const state = knownReference ? releaseRowState(item, currentVersion) : 'unknown';
    rows.push({
      key: 'release:' + item.sourceValue + ':' + item.tag,
      version: item.version === null ? item.tag : item.version,
      path: releaseRowLabel(item),
      state,
      origin: 'repo',
      sourceValue: item.sourceValue,
      entry: null,
      release: item,
      installable: releaseRowInstallable(item) && state === 'newer',
      label: releaseRowLabel(item),
    });
  }
  return rows;
}

/**
 * 0.2.13：显示上限是「界面」的事，历史可读性是「Host 分页」的事，两件事分开说。
 * 这一函数是**唯一**一处施加 VERSIONS_MAX_ROWS 的地方，并且把被界面藏掉的行数还回去：
 * 界面说的永远是「还有 N 行没显示」，而不是假装这就是全部（旧的行仍然在 listing 里，
 * 要靠「加载更多」/删除别的来源把它们带到可见区间，不是靠一个静默的数组上限）。
 */
function displayRowBudget(
  run: SourceCheckRun | null,
  currentVersion: unknown,
): { rows: DisplayVersionRow[]; hidden: number } {
  const all = buildDisplayRows(run, currentVersion);
  const rows = all.length <= VERSIONS_MAX_ROWS ? all : all.slice(0, VERSIONS_MAX_ROWS);
  return { rows, hidden: all.length - rows.length };
}

/**
 * 0.2.11：来源被删除或就地改掉之后重算这一份检查结果。
 * 该来源产生的行与失败一并消失（按 sourceValue 精确匹配），汇总数字跟着收敛；
 * 其它来源的行保持原样，绝不因为一条改动而整表清空。
 */
function dropSourceFromRun(run: SourceCheckRun, sourceValue: string): SourceCheckRun {
  if (run === null || run.status === 'idle') return run;
  const results = run.results.filter((entry) => entry.sourceValue !== sourceValue);
  const failures = run.failures.filter((item) => item.sourceValue !== sourceValue);
  // 0.2.13：仓库来源被删/被改时，它那份多页累加的列表一起消失（按 canonical slug 精确匹配）。
  const listings = (run.listings === undefined ? [] : run.listings)
    .filter((listing) => listing.repo !== sourceValue);
  const candidates = run.candidateValues.filter((value) => value !== sourceValue);
  const removed = run.candidateValues.length - candidates.length;
  const listedFailures = run.failures.length - failures.length;
  return {
    ...run,
    candidates: candidates.length,
    checked: Math.max(0, run.checked - removed),
    succeeded: results.length,
    results,
    failures,
    listings,
    failuresHidden: Math.max(0, run.failuresHidden - (removed - listedFailures)),
  };
}

/**
 * 0.2.11：一次串行检查的候选 = **只有**已保存的来源行，规范 + 去重 + 有界。
 * 这里刻意不再有「当前默认路径」这一项：0.2.10 把它排在最前，0.2.11 起任何隐式
 * 目录都不存在，没保存过地址就没有候选（canRunCheck 返回 false，按钮 disabled）。
 */
function sourceCandidatesOf(items: string[]): { values: string[]; truncated: boolean } {
  const values: string[] = [];
  const seen: Record<string, boolean> = {};
  let overflow = 0;
  for (let index = 0; index < items.length; index += 1) {
    const value = normalizeSourceLink(items[index]);
    if (value === null || seen[value] === true) continue;
    seen[value] = true;
    if (values.length >= SOURCE_CHECK_MAX_CANDIDATES) {
      overflow += 1;
      continue;
    }
    values.push(value);
  }
  return { values, truncated: overflow > 0 };
}

/**
 * 0.2.9：请求 Host 预检一个远程存档地址（同源 POST {url}）。
 * 浏览器只发这一笔同源请求，绝不直连远程主机；Host 自己下载、自己校验，
 * 200 回答的 spec 是「本机暂存好的那份已校验存档」——客户端只把它透传给
 * 既有的显式确认 → 官方 pluginManager.installBundle 流程，永不拼 spec。
 * @param url - classifyUpdateSource 归一化后的 https 地址。
 * @param fetchImpl - 测试注入；生产为同源 fetch。
 * @returns Host 确认的安装目标（origin 固定为 'remote'）。
 */
async function previewRemoteUpdate(url: string, fetchImpl?: PreviewFetchLike): Promise<LocalUpdatePreview> {
  if (typeof url !== 'string' || url === '' || url.length > UPDATE_REMOTE_MAX_LENGTH
    || URL_UNSAFE_CHARS_RE.test(url) || !HTTPS_URL_RE.test(url)) {
    throw previewFailure('invalid-url');
  }
  const request = fetchImpl || defaultPreviewFetch;
  let response: { ok: boolean; status: number; text(): Promise<string> };
  try {
    response = await request(REMOTE_PREVIEW_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ [REMOTE_PREVIEW_FIELD]: url }),
    });
  } catch (_error) {
    throw previewFailure('network');
  }
  let text: string;
  try {
    text = await response.text();
  } catch (_error) {
    throw previewFailure('network');
  }
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch (_error) {
    body = null;
  }
  if (!response.ok) {
    const rawCode = isPlainObject(body)
      ? (typeof body.error === 'string' ? body.error : typeof body.code === 'string' ? body.code : '')
      : '';
    const code = rawCode !== ''
      ? safePreviewCode(rawCode)
      : response.status === 401 || response.status === 403 ? 'unauthorized'
        : response.status === 405 ? 'method-not-allowed'
          : response.status === 409 ? 'busy'
            : response.status === 413 ? 'too-large'
              : response.status === 415 ? 'unsupported-media-type'
                : response.status === 502 ? 'remote-unreachable'
                  : response.status === 404 ? 'unavailable' : 'server';
    throw previewFailure(code, response.status);
  }
  if (!isPlainObject(body)) throw previewFailure('protocol');
  const spec = typeof body.spec === 'string' ? body.spec : '';
  const name = typeof body.name === 'string' ? body.name : '';
  const version = typeof body.version === 'string' ? body.version : '';
  if (name !== UPDATE_PACKAGE) throw previewFailure('wrong-package');
  if (!isSemver(version)) throw previewFailure('protocol');
  // 唯一可以进安装 RPC 的值：Host 暂存好的本机 file:/绝对路径 归档，绝不是 URL。
  if (!isStagedArchiveSpec(spec)) throw previewFailure('protocol');
  // 来源/归档摘要只是可选的展示值：形状不合法就丢掉，绝不因此拦住一次合法安装。
  let source: RemotePreviewSource | undefined;
  if (isPlainObject(body.source) && body.source.kind === REMOTE_SOURCE_KIND) {
    const host = typeof body.source.host === 'string' ? body.source.host.toLowerCase() : '';
    const path = typeof body.source.path === 'string' ? body.source.path : '';
    if (SAFE_HOSTNAME_RE.test(host) && SAFE_REMOTE_PATH_RE.test(path)) source = { host, path };
  }
  let archive: RemotePreviewArchive | undefined;
  if (isPlainObject(body.archive)) {
    const filename = typeof body.archive.filename === 'string' ? body.archive.filename : '';
    const bytes = typeof body.archive.bytes === 'number' && Number.isFinite(body.archive.bytes)
      && body.archive.bytes >= 0 ? body.archive.bytes : -1;
    const sha256 = typeof body.archive.sha256 === 'string' ? body.archive.sha256 : '';
    if (SAFE_FILENAME_RE.test(filename) && bytes >= 0 && SHA256_HEX_RE.test(sha256)) {
      archive = { filename, bytes, sha256 };
    }
  }
  return {
    spec, name: UPDATE_PACKAGE, version, origin: 'remote',
    ...(source === undefined ? {} : { source }),
    ...(archive === undefined ? {} : { archive }),
  };
}

/** 0.2.11：同源只读 GET；不带请求体（GET + body 会被 fetch 直接拒绝）。 */
function defaultReadFetch(url: string, init: {
  method: string;
  headers: Record<string, string>;
}): Promise<{ ok: boolean; status: number; text(): Promise<string> }> {
  if (typeof fetch !== 'function') return Promise.reject(new Error('fetch is unavailable'));
  return fetch(url, init);
}

/** 把一次非 200 回答折成受限 code：绝不带出响应体原文。 */
function readFailureCode(
  body: unknown,
  status: number,
  prefix: string,
  fallback: string,
): string {
  const rawCode = isPlainObject(body)
    ? (typeof body.error === 'string' ? body.error : typeof body.code === 'string' ? body.code : '')
    : '';
  if (rawCode !== '') return safePreviewCode(rawCode);
  if (status === 401 || status === 403) return prefix + '-unauthorized';
  if (status === 405) return prefix + '-method';
  if (status === 404) return prefix + '-unavailable';
  return fallback;
}

/**
 * 0.2.11：向 Host 只读地取「不扫描的元数据」（GET local-update/metadata）。
 * Host 侧零文件系统访问：不 readdir、不 stat、不读归档，因此它替代了 0.2.6/0.2.7
 * 那两条会被当成「默认本机目录检查」的通道。契约（与 src/host 的实现冻结一致）：
 *   200 {package, currentVersion, discovery:'explicit', localUpdateCheck, allowedRoots:[{path,origin}]}
 *   非 200 {error, message}（405 Allow: GET；401/403 空体；500 metadata-failed）。
 * 逐字段严格校验：package 必须是本包、currentVersion 必须严格 Semver、
 * discovery 必须是 'explicit'、allowedRoots 必须是数组，条目 path 必须宿主机绝对路径且
 * origin ∈ {config,env,workspace}；不合法的**单条**被丢弃并计入 dropped，绝不进 DOM。
 * 信封本身不合法才抛 metadata-protocol。客户端绝不把 allowedRoots 自动写进来源列表。
 * @param fetchImpl - 测试注入；生产为同源 fetch。
 */
async function fetchUpdateMetadata(fetchImpl?: ReadFetchLike): Promise<UpdateMetadata> {
  const request: ReadFetchLike = fetchImpl || defaultReadFetch;
  let response: { ok: boolean; status: number; text(): Promise<string> };
  try {
    response = await request(METADATA_ENDPOINT, {
      method: 'GET',
      headers: { accept: 'application/json' },
    });
  } catch (_error) {
    throw previewFailure('metadata-network');
  }
  let text: string;
  try {
    text = await response.text();
  } catch (_error) {
    throw previewFailure('metadata-network');
  }
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch (_error) {
    body = null;
  }
  if (!response.ok) {
    throw previewFailure(readFailureCode(
      body, response.status, 'metadata', 'metadata-server',
    ), response.status);
  }
  if (!isPlainObject(body)) throw previewFailure('metadata-protocol');
  if (body.package !== UPDATE_PACKAGE) throw previewFailure('metadata-protocol');
  if (body.discovery !== 'explicit') throw previewFailure('metadata-protocol');
  const currentVersion = body.currentVersion;
  if (typeof currentVersion !== 'string' || !STRICT_SEMVER_RE.test(currentVersion)) {
    throw previewFailure('metadata-protocol');
  }
  if (typeof body.localUpdateCheck !== 'boolean') throw previewFailure('metadata-protocol');
  const rawRoots = body.allowedRoots;
  if (!Array.isArray(rawRoots)) throw previewFailure('metadata-protocol');
  const allowedRoots: AllowedRoot[] = [];
  let dropped = 0;
  const seen: Record<string, boolean> = {};
  for (let index = 0; index < rawRoots.length; index += 1) {
    const raw = rawRoots[index];
    const path = isPlainObject(raw) ? normalizeHostDirectory(raw.path) : null;
    const origin = isPlainObject(raw) && typeof raw.origin === 'string' ? raw.origin : '';
    if (path === null || ALLOWED_ORIGIN_SET[origin] !== true || seen[path] === true) {
      dropped += 1;
      continue;
    }
    if (allowedRoots.length >= ALLOWED_ROOTS_MAX) {
      dropped += 1;
      continue;
    }
    seen[path] = true;
    allowedRoots.push({ path, origin });
  }
  return {
    currentVersion,
    localUpdateCheck: body.localUpdateCheck,
    allowedRoots,
    dropped,
  };
}

/* ------------------------------------------------------------------ *
 * 0.2.7：本机版本列表的协议层（只读 GET + 逐字段消毒 + 客户端 SemVer 判定）
 * ------------------------------------------------------------------ */

/**
 * 严格 SemVer：数字段不许前导零，预发布标识按 semver §11 的构成，
 * 构建元数据只许出现一次且非空。口径与 Host 的 SEMVER_PATTERN 一致。
 */
const STRICT_SEMVER_RE
  = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+(?:[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

/** 列表最多渲染的行数；超过就同样标记 truncated（Host 的上限只会更大区间内生效）。 */
const VERSIONS_MAX_ROWS = 200;

interface SemverParts {
  major: number;
  minor: number;
  patch: number;
  /** 预发布标识（已按 '.' 拆段）；空数组 = 没有预发布。构建元数据被丢弃。 */
  pre: string[];
}

/** 解析严格 SemVer；不合法返回 null（构建元数据一律忽略，不参与比较）。 */
function parseSemverParts(value: unknown): SemverParts | null {
  if (typeof value !== 'string' || !STRICT_SEMVER_RE.test(value)) return null;
  const withoutBuild = value.split('+')[0];
  const dash = withoutBuild.indexOf('-');
  const core = dash === -1 ? withoutBuild : withoutBuild.slice(0, dash);
  const pre = dash === -1 ? [] : withoutBuild.slice(dash + 1).split('.');
  const bits = core.split('.');
  return {
    major: Number(bits[0]),
    minor: Number(bits[1]),
    patch: Number(bits[2]),
    pre,
  };
}

/** 预发布标识比较：纯数字按数值、数字 < 字母数字、字母数字按 ASCII 字典序。 */
function comparePreIdentifier(left: string, right: string): number {
  const leftNumeric = /^\d+$/.test(left);
  const rightNumeric = /^\d+$/.test(right);
  if (leftNumeric && rightNumeric) {
    const a = Number(left);
    const b = Number(right);
    return a === b ? 0 : (a < b ? -1 : 1);
  }
  if (leftNumeric) return -1;
  if (rightNumeric) return 1;
  return left === right ? 0 : (left < right ? -1 : 1);
}

/**
 * 按 SemVer 优先级比较两个版本串：先 major/minor/patch，再预发布（有预发布 < 无预发布，
 * 逐段比较，段少者小），构建元数据忽略。任一串不合法时返回 NaN（调用方不得据此排序）。
 */
function compareSemverText(left: unknown, right: unknown): number {
  const a = parseSemverParts(left);
  const b = parseSemverParts(right);
  if (a === null || b === null) return Number.NaN;
  if (a.major !== b.major) return a.major < b.major ? -1 : 1;
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1;
  if (a.patch !== b.patch) return a.patch < b.patch ? -1 : 1;
  if (a.pre.length === 0 && b.pre.length === 0) return 0;
  if (a.pre.length === 0) return 1;
  if (b.pre.length === 0) return -1;
  const shared = Math.min(a.pre.length, b.pre.length);
  for (let index = 0; index < shared; index += 1) {
    const result = comparePreIdentifier(a.pre[index], b.pre[index]);
    if (result !== 0) return result;
  }
  if (a.pre.length === b.pre.length) return 0;
  return a.pre.length < b.pre.length ? -1 : 1;
}

/**
 * 0.2.7：一行相对「正在运行的版本」的位置。两侧都应先过 STRICT_SEMVER_RE，
 * 所以这里正常情况下永不遇到 NaN；万一拿到了不可解析的串，宁可判成 older ——
 * older 只给官方回滚说明，绝不预览、绝不安装，是安全的方向。
 * @param version - 列表里的版本。
 * @param currentVersion - Host 报告的正在运行的版本。
 * @returns 'newer' | 'current' | 'older'。
 */
function classifyLocalVersion(version: unknown, currentVersion: unknown): LocalVersionStatus {
  const order = compareSemverText(version, currentVersion);
  if (Number.isNaN(order)) return 'older';
  if (order === 0) return 'current';
  return order > 0 ? 'newer' : 'older';
}

/** 列表行的消毒：四字段逐字来自 Host，任一不合规格 → 丢弃这一行（绝不进入 DOM）。 */
function parseVersionsEntry(raw: unknown, currentVersion: string): LocalVersionEntry | null {
  if (!isPlainObject(raw)) return null;
  if (raw.name !== UPDATE_PACKAGE) return null;
  if (!isHostAbsolutePath(raw.path)) return null;
  if (!isInstallSpec(raw.spec)) return null;
  const version = raw.version;
  if (typeof version !== 'string' || !STRICT_SEMVER_RE.test(version)) return null;
  // 两侧都通过了严格校验，所以这里不可能是 NaN；0=当前、>0=可更新、<0=较旧。
  return {
    path: raw.path,
    spec: raw.spec,
    name: UPDATE_PACKAGE,
    version,
    status: classifyLocalVersion(version, currentVersion),
  };
}

/**
 * 0.2.11：目录列表信封校验。结构本身不合法才抛 versions-protocol；
 * 单行不合法只计数（dropped 是纯数字，绝不带出被丢弃的原始内容）。
 * Host 的键集合：{source,currentVersion,latest,versions,truncated,reason}。
 */
function parseVersionsEnvelope(body: unknown): LocalVersionsInfo {
  if (!isPlainObject(body)) throw previewFailure('versions-protocol');
  const source = body.source;
  if (!isPlainObject(source) || source.kind !== UPDATE_SOURCE_KIND) {
    throw previewFailure('versions-protocol');
  }
  const rootPath = source.path;
  if (rootPath !== null && !isHostAbsolutePath(rootPath)) throw previewFailure('versions-protocol');
  const currentVersion = body.currentVersion;
  if (typeof currentVersion !== 'string' || !STRICT_SEMVER_RE.test(currentVersion)) {
    throw previewFailure('versions-protocol');
  }
  if (!Array.isArray(body.versions)) throw previewFailure('versions-protocol');
  if (typeof body.truncated !== 'boolean') throw previewFailure('versions-protocol');
  // reason：null = 正常；'disabled' = 运维关掉本机检查（此时 path 为 null、versions 为空）。
  const reason = body.reason;
  if (reason !== null && reason !== undefined && typeof reason !== 'string') {
    throw previewFailure('versions-protocol');
  }
  // latest：可选的第 4 个字段；形状不合法只丢弃这一项，绝不拦住整份列表。
  let latest: LocalVersionEntry | null = null;
  if (body.latest !== null && body.latest !== undefined) {
    latest = parseVersionsEntry(body.latest, currentVersion);
  }
  let dropped = 0;
  let capped = 0;
  const rows: LocalVersionEntry[] = [];
  for (const raw of body.versions) {
    const entry = parseVersionsEntry(raw, currentVersion);
    if (entry === null) {
      dropped += 1;
      continue;
    }
    if (rows.length >= VERSIONS_MAX_ROWS) {
      // 合法的行也仍要受渲染上限约束：它计入 truncated，而不是 dropped。
      capped += 1;
      continue;
    }
    rows.push(entry);
  }
  return {
    source: { kind: UPDATE_SOURCE_KIND, path: rootPath },
    currentVersion,
    latest,
    versions: rows,
    truncated: body.truncated === true || capped > 0,
    dropped,
    reason: reason === undefined ? null : reason,
  };
}

/**
 * 0.2.11：向 Host 只读地列出**一个显式目录**里全部可校验的包。
 * 唯一形状：GET /api/dsh-model-usage/local-update/versions?dir=<宿主机绝对目录>。
 * 没有 dir 就不发请求（Host 那边是 400 dir-required，客户端自己先拦下来），
 * 因此不存在「无参 = 扫默认目录」这条退路；也没有请求体、没有包名参数。
 * @param dir - 用户显式保存并点「检查」的那条目录来源（已经过 normalizeHostDirectory）。
 * @param fetchImpl - 测试注入；生产为同源 fetch。
 * @returns 已通过逐字段消毒的列表。
 */
async function fetchLocalVersions(dir: unknown, fetchImpl?: ReadFetchLike): Promise<LocalVersionsInfo> {
  const value = normalizeHostDirectory(dir);
  if (value === null) throw previewFailure('dir-invalid');
  const request: ReadFetchLike = fetchImpl || defaultReadFetch;
  const url = VERSIONS_ENDPOINT + '?' + VERSIONS_DIR_PARAM + '=' + encodeURIComponent(value);
  let response: { ok: boolean; status: number; text(): Promise<string> };
  try {
    response = await request(url, {
      method: 'GET',
      headers: { accept: 'application/json' },
    });
  } catch (_error) {
    throw previewFailure('versions-network');
  }
  let text: string;
  try {
    text = await response.text();
  } catch (_error) {
    throw previewFailure('versions-network');
  }
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch (_error) {
    body = null;
  }
  if (!response.ok) {
    // Host 的受限 code（dir-required/dir-invalid/dir-not-allowed/dir-unavailable/versions-failed）
    // 过滤后只作为 code 显示；响应里的 message 原文绝不进 DOM，也绝不回显路径。
    throw previewFailure(readFailureCode(body, response.status, 'versions', 'versions-server'), response.status);
  }
  return parseVersionsEnvelope(body);
}

/** 目录列表自己的文案 key；与预览/安装/元数据三处文案互不复用。 */
const VERSIONS_ERROR_KEYS: Record<string, string> = {
  'versions-network': 'update.listFailedNetwork',
  'versions-unauthorized': 'update.listFailedAuth',
  'versions-unavailable': 'update.listFailedUnavailable',
  'versions-method': 'update.listFailedUnavailable',
  'versions-server': 'update.listFailedServer',
  'versions-failed': 'update.listFailedServer',
  'versions-protocol': 'update.listFailedProtocol',
  'dir-required': 'update.listFailedDirRequired',
  'dir-invalid': 'update.listFailedDirInvalid',
  'dir-not-allowed': 'update.listFailedDirNotAllowed',
  'dir-unavailable': 'update.listFailedDirUnavailable',
  'disabled': 'update.listFailedDisabled',
  network: 'update.listFailedNetwork',
  unauthorized: 'update.listFailedAuth',
  unavailable: 'update.listFailedUnavailable',
  'method-not-allowed': 'update.listFailedUnavailable',
  server: 'update.listFailedServer',
  protocol: 'update.listFailedProtocol',
};

function versionsErrorText(error: LocalUpdateError | null, t: Translate): string {
  if (!error) return t('update.listError');
  // 二次消毒：任意来源的 code 都必须先过白名单正则才允许进文案参数。
  const code = safePreviewCode(error.code);
  const key = VERSIONS_ERROR_KEYS[code];
  if (key !== undefined) return t(key);
  return t('update.listFailedCode', { code });
}

/** 0.2.11：元数据通道自己的文案 key；与列表/预览/安装互不复用。 */
const METADATA_ERROR_KEYS: Record<string, string> = {
  'metadata-network': 'update.metadataUnavailable',
  'metadata-unauthorized': 'update.metadataUnavailable',
  'metadata-unavailable': 'update.metadataUnavailable',
  'metadata-method': 'update.metadataUnavailable',
  'metadata-server': 'update.metadataUnavailable',
  'metadata-failed': 'update.metadataUnavailable',
  'metadata-protocol': 'update.metadataUnavailable',
};

function metadataErrorText(error: LocalUpdateError | null, t: Translate): string {
  if (!error) return t('update.metadataUnavailable');
  const code = safePreviewCode(error.code);
  const key = METADATA_ERROR_KEYS[code];
  if (key !== undefined) return t(key);
  return t('update.metadataUnavailable');
}

/**
 * 0.2.13：GitHub Releases 的协议层（contract §4/§5/§7 + 宿主 lane 冻结口径）。
 * 三条铁律在这一层里可断言：
 *   1) 形状不对的单行被丢弃并计数（dropped 是纯数字，被丢的原文绝不进 DOM）；
 *      信封本身不对才抛 releases-protocol；
 *   2) 客户端只保留**整数页码**：Host 回显的任何 URL（Link、browser_download_url、nextUrl）
 *      都不读、不存、不渲染 —— 这一层的输出里没有 URL 字段；
 *   3) 列表里永远没有 spec：可安装性只是 Host 的判定 + 客户端的 hard 码第二道闸，
 *      真正的安装目标只能来自一次显式 release-preview 回执。
 */

/** 0.2.13：列表回执里 Host 唯一可能回答的来源 kind 与 host。 */
const RELEASE_SOURCE_KIND = 'repo';
const RELEASE_SOURCE_HOST = 'api.github.com';
/** 0.2.13：预览回执里 Host 唯一可能回答的来源 kind 与 host（资产在 github.com 那一侧）。 */
const RELEASE_PREVIEW_HOST = 'github.com';
/** 0.2.13：release 展示字段的长度上界（消毒用，不是业务判定）。 */
const RELEASE_NAME_MAX = 200;
const RELEASE_STATE_MAX = 32;
/** 0.2.13：可显示的发布时间形状（Host 已按 ISO-8601 回显；不合法只丢这一项）。 */
const RELEASE_ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

/** 0.2.13：一段可安全展示的短文本：无控制字符、有长度上界；不合法返回 null。 */
function releaseText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (text === '' || text.length > max || PATH_CONTROL_RE.test(text)) return null;
  return text;
}

/** 0.2.13：非负安全整数（大小/id 一类）；不合法返回 null。 */
function releaseCountOr(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

/** 0.2.13：64 位小写十六进制摘要；null 是合法值（表示这一侧没有佐证）。 */
function releaseDigestOr(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return typeof value === 'string' && SHA256_HEX_RE.test(value) ? value : null;
}

/** 列表行里的资产摘要；形状不对只丢这一项，不丢整行。 */
function parseReleaseAsset(raw: unknown): RepoReleaseAsset | null {
  if (!isPlainObject(raw)) return null;
  const name = releaseText(raw.name, RELEASE_NAME_MAX);
  const state = releaseText(raw.state, RELEASE_STATE_MAX);
  if (name === null || !RELEASE_ASSET_NAME_RE.test(name)) return null;
  if (state === null) return null;
  const size = releaseCountOr(raw.size);
  if (size === null) return null;
  if (typeof raw.sums !== 'boolean') return null;
  return { name, size, state, digest: releaseDigestOr(raw.digest), sums: raw.sums === true };
}

/** 0.2.13：一行 Release 的消毒。返回 null = 这一行形状不对，只计数，绝不进 DOM。 */
function parseReleaseRow(raw: unknown, sourceValue: string): RepoReleaseRow | null {
  if (!isPlainObject(raw)) return null;
  const tag = raw.tag;
  if (typeof tag !== 'string' || !RELEASE_TAG_RE.test(tag)) return null;
  if (typeof raw.installable !== 'boolean') return null;
  if (typeof raw.prerelease !== 'boolean' || typeof raw.draft !== 'boolean') return null;
  const version = typeof raw.version === 'string' && isSemver(raw.version) ? raw.version : null;
  if (raw.version !== null && raw.version !== undefined && version === null) return null;
  const newer = raw.newer;
  // 缺键按「Host 没能判定」对待（null），不是把整行丢掉：行仍然要看得见。
  if (newer !== undefined && newer !== true && newer !== false && newer !== null) return null;
  const reasons: string[] = [];
  if (Array.isArray(raw.reasons)) {
    for (let index = 0; index < raw.reasons.length && reasons.length < RELEASE_REASONS_MAX; index += 1) {
      const item = raw.reasons[index];
      if (typeof item !== 'string') continue;
      const code = safePreviewCode(item);
      if (code === 'unknown' || reasons.indexOf(code) !== -1) continue;
      reasons.push(code);
    }
  }
  return {
    id: releaseCountOr(raw.id),
    tag,
    version,
    name: releaseText(raw.name, RELEASE_NAME_MAX),
    prerelease: raw.prerelease === true,
    draft: raw.draft === true,
    publishedAt: typeof raw.publishedAt === 'string' && RELEASE_ISO_RE.test(raw.publishedAt)
      ? raw.publishedAt : null,
    createdAt: typeof raw.createdAt === 'string' && RELEASE_ISO_RE.test(raw.createdAt)
      ? raw.createdAt : null,
    newer: newer === true ? true : (newer === false ? false : null),
    installable: raw.installable === true,
    reasons,
    asset: parseReleaseAsset(raw.asset),
    sourceValue,
  };
}

/** 0.2.13：分页回执里的 rate 段；任何一项不合法就整段丢弃（宁可不显示，也不显示假的配额）。 */
function parseReleaseRate(raw: unknown): ReleaseRate | null {
  if (!isPlainObject(raw)) return null;
  const resetAt = typeof raw.resetAt === 'string' && RELEASE_ISO_RE.test(raw.resetAt) ? raw.resetAt : null;
  const rate: ReleaseRate = {
    limit: releaseCountOr(raw.limit),
    remaining: releaseCountOr(raw.remaining),
    used: releaseCountOr(raw.used),
    resetAt,
  };
  if (rate.limit === null && rate.remaining === null && rate.used === null && resetAt === null) return null;
  return rate;
}

/** 0.2.13：Host 回显的 next 只接受「一个比本页更大的整数页码」，别的一律当作没有下一页。 */
function parseReleaseNext(raw: unknown, page: number, maxPages: number): number | null {
  if (raw === null || raw === undefined) return null;
  if (!isPlainObject(raw)) return null;
  const next = raw.page;
  if (typeof next !== 'number' || !Number.isInteger(next)) return null;
  if (next <= page || next > maxPages) return null;
  return next;
}

/** 0.2.13：列表信封的逐字段消毒。 */
function parseReleasesEnvelope(body: unknown, repo: string): RemoteReleasesInfo {
  if (!isPlainObject(body)) throw previewFailure('releases-protocol');
  const source = body.source;
  if (!isPlainObject(source) || source.kind !== RELEASE_SOURCE_KIND
    || source.host !== RELEASE_SOURCE_HOST || source.repo !== repo) {
    throw previewFailure('releases-protocol');
  }
  const currentVersion = body.currentVersion;
  if (typeof currentVersion !== 'string' || !STRICT_SEMVER_RE.test(currentVersion)) {
    throw previewFailure('releases-protocol');
  }
  if (!Array.isArray(body.releases)) throw previewFailure('releases-protocol');
  if (typeof body.truncated !== 'boolean') throw previewFailure('releases-protocol');
  const page = releaseCountOr(body.page);
  const perPage = releaseCountOr(body.perPage);
  if (page === null || page < 1 || perPage === null || perPage < 1) {
    throw previewFailure('releases-protocol');
  }
  // limits 是宿主 lane 新加的那段「把上界说清楚」的数据：有就用，没有就用客户端硬上限。
  let maxPages = RELEASE_PAGE_HARD_MAX;
  if (isPlainObject(body.limits)) {
    const declared = releaseCountOr(body.limits.maxPages);
    if (declared !== null && declared >= 1 && declared <= RELEASE_PAGE_HARD_MAX) maxPages = declared;
  }
  let dropped = 0;
  const rows: RepoReleaseRow[] = [];
  for (let index = 0; index < body.releases.length; index += 1) {
    const row = parseReleaseRow(body.releases[index], repo);
    if (row === null) {
      dropped += 1;
      continue;
    }
    if (rows.length >= RELEASE_ROWS_PER_SOURCE_MAX) {
      // 合法行也要受本页显示上界约束：计入 dropped 并由 truncated 说话，绝不静默。
      dropped += 1;
      continue;
    }
    rows.push(row);
  }
  const latest = parseReleaseRow(body.latest, repo);
  const paginationRaw = body.pagination;
  const pagination = typeof paginationRaw === 'string'
    && RELEASE_PAGINATION_SET[paginationRaw] === true ? paginationRaw : 'link-invalid';
  const next = parseReleaseNext(body.next, page, maxPages);
  const reasonRaw = typeof body.reason === 'string' ? safePreviewCode(body.reason) : null;
  return {
    repo,
    currentVersion,
    page,
    perPage,
    maxPages,
    rows,
    latestTag: latest === null ? null : latest.tag,
    truncated: body.truncated === true,
    next,
    pagination,
    reason: reasonRaw === null || reasonRaw === 'unknown' ? null : reasonRaw,
    rate: parseReleaseRate(body.rate),
    dropped,
  };
}

/** 0.2.13：把一次非 200 的回答折成受限 code；绝不带出响应体原文。 */
function releaseFailureCode(body: unknown, status: number): string {
  const rawCode = isPlainObject(body)
    ? (typeof body.error === 'string' ? body.error : typeof body.code === 'string' ? body.code : '')
    : '';
  if (rawCode !== '') return safePreviewCode(rawCode);
  if (status === 401 || status === 403) return 'unauthorized';
  if (status === 405) return 'releases-method';
  if (status === 409) return 'busy';
  if (status === 413) return 'releases-too-large';
  if (status === 415) return 'unsupported-media-type';
  if (status === 429) return 'rate-limited';
  if (status === 404) return 'releases-unavailable';
  return 'releases-server';
}

/** 0.2.13：受限失败对象；rate-limited 额外带上整数秒（Host 给 null 时界面就不报数字）。 */
/** 0.2.13：失败对象上可能挂的两个配额字段（都经过消毒；Host 的 message 原文永不参与）。 */
interface PreviewFailure extends Error {
  code: string;
  status?: number;
  retryAfterSeconds?: number | null;
  resetAtIso?: string | null;
}

function releaseFailure(body: unknown, status: number): PreviewFailure {
  const code = releaseFailureCode(body, status);
  const failure = previewFailure(code, status) as PreviewFailure;
  if ((code === 'rate-limited' || code === 'unauthorized' || code === 'releases-server')
    && isPlainObject(body)) {
    if (code === 'rate-limited') {
      failure.retryAfterSeconds = releaseCountOr(body.retryAfterSeconds);
    }
    // resetAt 只在形状合法时才带出去；null / 不合法 = 界面不提恢复时刻。
    failure.resetAtIso = typeof body.resetAt === 'string' && RELEASE_ISO_RE.test(body.resetAt)
      ? body.resetAt : null;
  }
  return failure;
}

/**
 * 0.2.13：读一页已发布的 Releases（同源 POST {repo[,page]}）。
 * 语法不对就**不发请求**（repo-invalid / page-invalid 都在本地判掉）；
 * 浏览器永不直连 api.github.com，也从不提交任何 URL —— 只有 canonical slug 与页码。
 * @param repo - 已保存的那条仓库来源（canonical owner/repo）。
 * @param page - 省略 = 第 1 页；只有显式「加载更多」才会带上 >1 的页码。
 * @param fetchImpl - 测试注入；生产为同源 fetch。
 */
async function fetchRemoteReleases(
  repo: unknown,
  page?: unknown,
  fetchImpl?: PreviewFetchLike,
): Promise<RemoteReleasesInfo> {
  const slug = normalizeRepoSlug(repo);
  if (slug === null) throw previewFailure('repo-invalid');
  let pageNo: number | undefined;
  if (page !== undefined && page !== null) {
    if (typeof page !== 'number' || !Number.isInteger(page) || page < 1
      || page > RELEASE_PAGE_HARD_MAX) {
      throw previewFailure('page-invalid');
    }
    pageNo = page;
  }
  const request = fetchImpl || defaultPreviewFetch;
  const payload: Record<string, unknown> = { [REMOTE_RELEASES_REPO_FIELD]: slug };
  if (pageNo !== undefined) payload[REMOTE_RELEASES_PAGE_FIELD] = pageNo;
  let response: { ok: boolean; status: number; text(): Promise<string> };
  try {
    response = await request(REMOTE_RELEASES_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (_error) {
    throw previewFailure('releases-network');
  }
  let text: string;
  try {
    text = await response.text();
  } catch (_error) {
    throw previewFailure('releases-network');
  }
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch (_error) {
    body = null;
  }
  if (!response.ok) throw releaseFailure(body, response.status);
  const info = parseReleasesEnvelope(body, slug);
  // 回显的仓库必须就是我提交的那一个：一条仓库来源永远读不到另一个仓库的行。
  if (info.repo !== slug) throw previewFailure('releases-protocol');
  return info;
}

/**
 * 0.2.13：仓库 tag 的权威预览回执消毒。六道闸缺一不可（比归档预览多两道，
 * 因为用户确认的是「某个仓库的某个 tag」）：本包名、严格 SemVer、spec 是本机暂存件、
 * version 必须等于 tag 里的那个版本、回显的 repo/tag 必须等于我提交的那一对。
 * 任何一项不对 → 受限 code；这一份回执永远进不了确认层，也永远进不了安装 RPC。
 */
function parseRepoPreview(body: unknown, repo: string, tag: string): LocalUpdatePreview {
  if (!isPlainObject(body)) throw previewFailure('releases-protocol');
  const spec = typeof body.spec === 'string' ? body.spec : '';
  if (!isStagedArchiveSpec(spec)) throw previewFailure('releases-protocol');
  if (body.name !== UPDATE_PACKAGE) throw previewFailure('wrong-package');
  const version = typeof body.version === 'string' ? body.version : '';
  if (!isSemver(version)) throw previewFailure('invalid-version');
  const tagVersion = releaseTagVersionOf(tag);
  if (tagVersion === null) throw previewFailure('tag-invalid');
  // tag 才是用户确认的那一件事：清单版本与它对不上就是 release-preview 的 version-mismatch。
  if (version !== tagVersion) throw previewFailure('version-mismatch');
  const source = body.source;
  if (!isPlainObject(source) || source.kind !== RELEASE_SOURCE_KIND
    || source.host !== RELEASE_PREVIEW_HOST || source.repo !== repo || source.tag !== tag) {
    throw previewFailure('releases-protocol');
  }
  const path = typeof source.path === 'string' && SAFE_REMOTE_PATH_RE.test(source.path)
    ? source.path : '';
  let archive: RemotePreviewArchive | undefined;
  if (isPlainObject(body.archive)) {
    const filename = releaseText(body.archive.filename, RELEASE_NAME_MAX);
    const bytes = releaseCountOr(body.archive.bytes);
    const sha256 = typeof body.archive.sha256 === 'string' && SHA256_HEX_RE.test(body.archive.sha256)
      ? body.archive.sha256 : '';
    if (filename !== null && RELEASE_ASSET_NAME_RE.test(filename) && bytes !== null && sha256 !== '') {
      archive = { filename, bytes, sha256 };
    }
  }
  let digest: RepoPreviewDigest | undefined;
  if (isPlainObject(body.digest) && typeof body.digest.computed === 'string'
    && SHA256_HEX_RE.test(body.digest.computed)
    && RELEASE_DIGEST_BASIS_SET[String(body.digest.basis)] === true) {
    digest = {
      computed: body.digest.computed,
      api: releaseDigestOr(body.digest.api),
      sums: releaseDigestOr(body.digest.sums),
      basis: String(body.digest.basis),
    };
  }
  const repoSource: RepoPreviewSource = { host: RELEASE_PREVIEW_HOST, repo, tag, path };
  return {
    spec,
    name: UPDATE_PACKAGE,
    version,
    origin: 'repo',
    repoSource,
    ...(archive === undefined ? {} : { archive }),
    ...(digest === undefined ? {} : { digest }),
  };
}

/**
 * 0.2.13：POST …/release-preview {repo,tag}。只有这一笔同源请求之后 Host 才会去取
 * 那一笔资产（≤2 笔有界的资产 GET）；在此之前界面里没有任何下载。
 * @param fetchImpl - 测试注入；生产为同源 fetch。
 */
async function fetchReleasePreview(
  repo: unknown,
  tag: unknown,
  fetchImpl?: PreviewFetchLike,
): Promise<LocalUpdatePreview> {
  const slug = normalizeRepoSlug(repo);
  if (slug === null) throw previewFailure('repo-invalid');
  if (typeof tag !== 'string' || !RELEASE_TAG_RE.test(tag)
    || releaseTagVersionOf(tag) === null) {
    throw previewFailure('tag-invalid');
  }
  const request = fetchImpl || defaultPreviewFetch;
  let response: { ok: boolean; status: number; text(): Promise<string> };
  try {
    response = await request(REMOTE_RELEASE_PREVIEW_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        [REMOTE_RELEASES_REPO_FIELD]: slug,
        [REMOTE_RELEASE_PREVIEW_TAG_FIELD]: tag,
      }),
    });
  } catch (_error) {
    throw previewFailure('releases-network');
  }
  let text: string;
  try {
    text = await response.text();
  } catch (_error) {
    throw previewFailure('releases-network');
  }
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch (_error) {
    body = null;
  }
  if (!response.ok) throw releaseFailure(body, response.status);
  return parseRepoPreview(body, slug, tag);
}

/** 0.2.13：仓库通道的受限码 → 自己的短句；表里没有的走既有预览/安装文案表兜底。 */
const RELEASES_ERROR_KEYS: Record<string, string> = {
  'releases-network': 'update.releasesFailedNetwork',
  'releases-unavailable': 'update.releasesFailedUnavailable',
  'releases-method': 'update.releasesFailedUnavailable',
  'releases-server': 'update.releasesFailedServer',
  'releases-failed': 'update.releaseFailedNoRequest',
  'releases-protocol': 'update.releasesFailedProtocol',
  'releases-malformed': 'update.releaseMalformed',
  'unauthorized': 'update.releasesFailedAuth',
  'repo-invalid': 'update.releasesFailedRepoInvalid',
  'repo-not-allowed': 'update.releasesFailedRepoNotAllowed',
  'page-invalid': 'update.releasesFailedPageInvalid',
  'tag-invalid': 'update.releasesFailedTagInvalid',
  'releases-too-large': 'update.releasesFailedTooLarge',
  'sums-too-large': 'update.releaseSumsTooLarge',
  'too-large': 'update.releaseBodyTooLarge',
  'remote-disabled': 'update.releaseRemoteDisabled',
  'rate-limited': 'update.releaseRateLimited',
  'busy': 'update.releaseBusy',
  'release-not-found': 'update.releaseNotFound',
  'release-tag-mismatch': 'update.releaseVersionMismatch',
  'version-mismatch': 'update.releaseVersionMismatch',
  'asset-url-mismatch': 'update.releaseAssetUrlMismatch',
  'sums-entry-missing': 'update.releaseSumsEntryMissing',
  'sums-malformed': 'update.releaseSumsMalformed',
  'staging-unavailable': 'update.previewStagingUnavailable',
  'proxy-unsupported': 'update.previewProxyUnsupported',
  'remote-unreachable': 'update.releaseUnreachable',
  'upstream-error': 'update.releaseUpstreamError',
  'upstream-redirect': 'update.releaseUpstreamRedirect',
  'unsupported-media-type': 'update.previewUnsupported',
  'invalid-request': 'update.previewInvalidRequest',
  'invalid-archive': 'update.releaseInvalidArchive',
  'wrong-package': 'update.previewWrongPackage',
  'invalid-version': 'update.previewInvalidVersion',
  'not-bundle': 'update.previewNotBundle',
  'not-newer': 'update.previewNotNewer',
  'digest-mismatch': 'update.releaseDigestMismatch',
  'address-blocked': 'update.previewAddressBlocked',
  'no-tgz-asset': 'update.reasonNoTgzAsset',
  'sums-missing': 'update.reasonSumsMissing',
  'digest-unavailable': 'update.reasonDigestUnavailable',
  'digest-missing': 'update.reasonDigestMissing',
  'tag-name-not-semver': 'update.reasonTagNameNotSemver',
  'version-not-newer': 'update.reasonVersionNotNewer',
  'asset-name-mismatch': 'update.reasonAssetNameMismatch',
  'asset-state-not-uploaded': 'update.reasonAssetState',
  // 同一个 code 在预览那侧是一次 400 拒绝，不是「仅供参考」的标签：两句分开（copy sheet §E.1）。
  'tag-name-not-semver': 'update.releaseTagNameNotComparable',
};

/** 0.2.13：一行 Release 的 reason 短码 → 短句 key（hard 与 soft 共用一张表，语气由界面决定）。 */
const RELEASE_REASON_KEYS: Record<string, string> = {
  'tag-name-not-semver': 'update.reasonTagNameNotSemver',
  'version-not-newer': 'update.reasonVersionNotNewer',
  'no-tgz-asset': 'update.reasonNoTgzAsset',
  'asset-name-mismatch': 'update.reasonAssetNameMismatch',
  'asset-state-not-uploaded': 'update.reasonAssetState',
  'sums-missing': 'update.reasonSumsMissing',
  'digest-unavailable': 'update.reasonDigestUnavailable',
  'prerelease': 'update.reasonPrerelease',
  'draft': 'update.reasonDraft',
  'digest-missing': 'update.reasonDigestMissing',
};

/** 0.2.13：一笔仓库通道失败的短句。速率那条只渲染整数秒，永不渲染 Host 的 message。 */
function releaseFailureText(error: LocalUpdateError | null, t: Translate): string {
  if (error === null) return t('update.releasesFailedServer');
  if (error.code === 'rate-limited') {
    // 倒计时可能整个拿不到（retryAfterSeconds 与 resetAt 都可能是 null）：
    // 这时换成「请稍后再试」，绝不渲染空的或 0 的倒计时。
    if (error.retryAfter === null || error.retryAfter === undefined) {
      return t('update.releaseRateUnknown');
    }
    const reset = typeof error.resetAt === 'string' && error.resetAt !== ''
      ? t('update.releaseRateWithReset', { resetAt: error.resetAt }) : '';
    return t('update.releaseRateLimited', { seconds: error.retryAfter, reset });
  }
  const key = RELEASES_ERROR_KEYS[error.code];
  if (key !== undefined) return t(key);
  return updateErrorText(error, t);
}

/** 0.2.13：一行的原因短句（最多 RELEASE_REASONS_MAX 条；未知码只回显受限 code）。 */
function releaseReasonText(reasons: string[], t: Translate): string {
  const parts: string[] = [];
  for (let index = 0; index < reasons.length && parts.length < RELEASE_REASONS_MAX; index += 1) {
    const code = safePreviewCode(reasons[index]);
    if (code === 'unknown') continue;
    const key = RELEASE_REASON_KEYS[code];
    parts.push(key === undefined ? t('update.reasonOther', { code }) : t(key));
  }
  return parts.join(' · ');
}

/** 0.2.13：一行的软标签（预览版/草稿）——只作标记，绝不冒充安装判定。 */
function releaseSoftLabels(row: RepoReleaseRow, t: Translate): string[] {
  const labels: string[] = [];
  if (row.prerelease === true) labels.push(t('update.reasonPrerelease'));
  if (row.draft === true) labels.push(t('update.reasonDraft'));
  return labels;
}

/** 0.2.13：把一份列表回执变成某条仓库来源的读取结果（页码累加、只显示已读到的那些页）。 */
function repoListingFromInfo(info: RemoteReleasesInfo): RepoListing {
  return {
    repo: info.repo,
    status: 'done',
    rows: info.rows.slice(),
    loadedPages: [info.page],
    next: info.next,
    maxPages: info.maxPages,
    perPage: info.perPage,
    truncated: info.truncated,
    pagination: info.pagination,
    reason: info.reason,
    rate: info.rate,
    error: null,
    dropped: info.dropped,
    currentVersion: info.currentVersion,
  };
}

/**
 * 0.2.13：把下一页并进同一条仓库来源的读取结果。
 * 只按 tag 去重（同一 tag 不重复出现两行），保留既有顺序，绝不整表清空。
 */
function mergeRepoListing(current: RepoListing, info: RemoteReleasesInfo): RepoListing {
  const rows: RepoReleaseRow[] = current.rows.slice();
  const known: Record<string, boolean> = {};
  for (let index = 0; index < rows.length; index += 1) known[rows[index].tag] = true;
  let dropped = current.dropped + info.dropped;
  for (let index = 0; index < info.rows.length; index += 1) {
    const row = info.rows[index];
    if (known[row.tag] === true || rows.length >= RELEASE_ROWS_PER_SOURCE_MAX) {
      dropped += 1;
      continue;
    }
    known[row.tag] = true;
    rows.push(row);
  }
  const loadedPages = current.loadedPages.indexOf(info.page) === -1
    ? current.loadedPages.concat([info.page]).sort((a, b) => a - b)
    : current.loadedPages.slice();
  return {
    ...current,
    status: 'done',
    rows,
    loadedPages,
    next: info.next,
    maxPages: Math.max(current.maxPages, info.maxPages),
    perPage: info.perPage,
    truncated: current.truncated === true || info.truncated === true,
    pagination: info.pagination,
    reason: info.reason,
    rate: info.rate,
    error: null,
    dropped,
    currentVersion: info.currentVersion,
  };
}

/** 0.2.13：在本轮检查结果里按 canonical slug 找那条仓库来源的读取结果。 */
function findRepoListing(run: SourceCheckRun | null, repo: string): RepoListing | null {
  if (run === null || run.listings === undefined) return null;
  for (let index = 0; index < run.listings.length; index += 1) {
    if (run.listings[index].repo === repo) return run.listings[index];
  }
  return null;
}

/** 0.2.13：就地替换那一条仓库来源的读取结果（别的来源一行都不动，也不重排）。 */
function replaceRepoListing(run: SourceCheckRun | null, listing: RepoListing): RepoListing[] {
  const listings = run === null || run.listings === undefined ? [] : run.listings;
  const next: RepoListing[] = [];
  let replaced = false;
  for (let index = 0; index < listings.length; index += 1) {
    if (listings[index].repo === listing.repo) {
      next.push(listing);
      replaced = true;
      continue;
    }
    next.push(listings[index]);
  }
  if (replaced !== true) next.push(listing);
  return next;
}

/** 0.2.13：一行 Release 相对「正在运行的版本」的位置；与本机列表同一套 SemVer 判定。 */
function releaseRowState(row: RepoReleaseRow, currentVersion: unknown): DisplayVersionState {
  if (row.version === null) return 'unknown';
  if (typeof currentVersion !== 'string' || !STRICT_SEMVER_RE.test(currentVersion)) return 'unknown';
  return classifyLocalVersion(row.version, currentVersion);
}

/** 0.2.13：选择层的初始值；idle = 一次都没列过（不是错误，也不发任何请求）。 */
function emptyBrowseState(): SourceBrowseState {
  return {
    status: 'idle', root: '', rows: [], truncated: false, dropped: 0, reason: null, error: null,
  };
}

/**
 * 0.2.13：这一条仓库来源读到头了没有 —— 三种情形分开说，绝不把「被上限截住」讲成「已全部列出」：
 *   · 已到 Host 声明的最后一页 → 说清是第几页 / 上限几页，更早的没被读取；
 *   · 被截但没有可验证的下一页 → 说不完整；
 *   · 既没截也没有下一页 → 才可以讲「已全部列出」。
 */
function releaseEndState(listing: RepoListing): string {
  const last = listing.loadedPages.length > 0
    ? Math.max.apply(null, listing.loadedPages) : 0;
  if (listing.truncated === true && last >= listing.maxPages) return 'ceiling';
  if (listing.truncated === true || listing.pagination === 'link-invalid') return 'incomplete';
  return 'complete';
}

function releaseEndText(listing: RepoListing, t: Translate): string {
  const last = listing.loadedPages.length > 0
    ? Math.max.apply(null, listing.loadedPages) : 0;
  const state = releaseEndState(listing);
  if (state === 'ceiling') {
    return t('update.releaseCeiling', { page: String(last), max: String(listing.maxPages) });
  }
  if (state === 'incomplete') return t('update.releaseNoNext');
  return t('update.releaseComplete');
}

/** 0.2.13：一条仓库来源是否还值得再点「加载更多」：Host 给了可验证的下一页才算。永不自动。 */
function repoListingCanLoadMore(listing: RepoListing | null): boolean {
  if (listing === null) return false;
  return listing.next !== null && listing.next >= 1 && listing.next <= listing.maxPages;
}

/** 0.2.13：合格 release 行的安装目标（repo + tag 一对，绝没有别的形态）。 */
function releaseInstallTarget(row: RepoReleaseRow | null): { repo: string; tag: string } | null {
  if (!releaseRowInstallable(row) || row === null) return null;
  const repo = normalizeRepoSlug(row.sourceValue);
  if (repo === null) return null;
  return { repo, tag: row.tag };
}

/** 按 path 找到列表里已经校验过的那一行（只有这一份数据可以驱动预览/回滚）。 */
function findLocalVersionEntry(info: LocalVersionsInfo | null, path: string): LocalVersionEntry | null {
  if (!info) return null;
  for (const entry of info.versions) {
    if (entry.path === path) return entry;
  }
  return null;
}

function makeRequestId(): string {
  const maybeCrypto = typeof crypto !== 'undefined' ? crypto : null;
  if (maybeCrypto && typeof maybeCrypto.randomUUID === 'function') {
    try {
      return maybeCrypto.randomUUID();
    } catch (_error) {
      /* fall through */
    }
  }
  return 'dshmu-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

/** 官方 Remote 直接带回的、可安全展示的安装拒绝码；其余 ok:false 视为结果未知。 */
const OFFICIAL_INSTALL_ERRORS: Record<string, boolean> = {
  'already-installed': true,
  'invalid-spec': true,
  'not-bundle': true,
  'unexpected-package': true,
  'incompatible-version': true,
  'operation-error': true,
  'ambiguous-install': true,
  'unsupported-platform': true,
  'not-removable': true,
  'stop-profile': true,
  'bundle-in-use': true,
  'stale-approval': true,
  'management-required': true,
  'unknown-plugin': true,
};

/** 可选服务：没有插件管理时统计页照常渲染，只是不能确认安装。 */
function createLocalUpdateFace(
  ctx: ClientContextLike | undefined,
  fetchImpl?: PreviewFetchLike,
  metadataFetchImpl?: ReadFetchLike,
  versionsFetchImpl?: ReadFetchLike,
  /** 0.2.13：两条 releases 通道各自的 fetch 替身（测试注入；生产同源 fetch）。 */
  releasesFetchImpl?: PreviewFetchLike,
  releasePreviewFetchImpl?: PreviewFetchLike,
): LocalUpdateFace {
  const listeners = new Set<() => void>();
  let remote: RemoteLike | null = null;
  const setRemote = (next: RemoteLike | null): void => {
    if (remote === next) return;
    remote = next;
    face.remote = next;
    for (const listener of Array.from(listeners)) listener();
  };
  const face: LocalUpdateFace = {
    remote: null,
    available(): boolean {
      return Boolean(remote && remote.pluginManager
        && typeof remote.pluginManager.installBundle === 'function');
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    preview(path: string): Promise<LocalUpdatePreview> {
      return previewLocalUpdate(path, fetchImpl);
    },
    previewRemote(url: string): Promise<LocalUpdatePreview> {
      return previewRemoteUpdate(url, fetchImpl);
    },
    metadata(): Promise<UpdateMetadata> {
      return fetchUpdateMetadata(metadataFetchImpl);
    },
    versions(dir: string): Promise<LocalVersionsInfo> {
      return fetchLocalVersions(dir, versionsFetchImpl);
    },
    // 0.2.13：GitHub Releases 的两条窄通道（同源 POST；浏览器永不直连 api.github.com）。
    releases(repo: string, page?: number): Promise<RemoteReleasesInfo> {
      return fetchRemoteReleases(repo, page, releasesFetchImpl);
    },
    releasePreview(repo: string, tag: string): Promise<LocalUpdatePreview> {
      return fetchReleasePreview(repo, tag, releasePreviewFetchImpl);
    },
    canOpenPlugins(): boolean {
      const navigation = ctx && typeof ctx.get === 'function' ? ctx.get('pluginNavigation') : null;
      return Boolean(navigation && typeof navigation === 'object'
        && typeof (navigation as { openBundle?: unknown }).openBundle === 'function');
    },
    openPlugins(): void {
      const navigation = ctx && typeof ctx.get === 'function' ? ctx.get('pluginNavigation') : null;
      if (navigation && typeof navigation === 'object'
        && typeof (navigation as { openBundle?: unknown }).openBundle === 'function') {
        (navigation as { openBundle(name: string): void }).openBundle(UPDATE_PACKAGE);
      }
    },
  };
  const initial = ctx && typeof ctx.get === 'function' ? ctx.get('remote') : null;
  if (initial) setRemote(initial as RemoteLike);
  if (ctx && typeof ctx.inject === 'function') {
    ctx.inject(['remote', 'remote.pluginManager'], (scope) => {
      const scoped = scope && typeof scope.get === 'function' ? scope.get('remote') : null;
      if (scoped) setRemote(scoped as RemoteLike);
      return () => { setRemote(null); };
    });
  }
  return face;
}

interface LocalUpdateController {
  getState(): LocalUpdateState;
  subscribe(listener: () => void): () => void;
  dispose(): void;
  open(): void;
  close(): void;
  setPath(value: string): void;
  preview(): Promise<void>;
  confirm(): Promise<void>;
  cancel(): Promise<void>;
  retry(): void;
  edit(): void;
  reset(): void;
  available(): boolean;
  canOpenPlugins(): boolean;
  openPlugins(): void;
  /**
   * 0.2.11：取一次**不扫描的**运行版本元数据（GET local-update/metadata）。
   * 单条在途、不排定时器、绝不轮询；只在第一次打开弹窗与安装成功后各取一次。
   * @param force - 安装成功后的重取；缺省时「取过一次就不再取」。
   */
  loadMetadata(force?: boolean): Promise<void>;
  /** 当前 Host 是否提供元数据路由（旧 Host 上安静降级为 unknown）。 */
  canLoadMetadata(): boolean;
  /**
   * 0.2.11：目录行（origin 'dir'）的安装入口 —— 走 0.2.2 起完全不变的链：
   * setPath(该行 path) → POST preview → phase 'confirm'（显式确认）。
   * 本方法自身绝不安装；older/current/unknown 行调用它直接被拒绝。
   */
  installVersion(entry: MergedVersionEntry): Promise<void>;
  /** 0.2.7： older 行只打开官方回滚说明；不发预览、不发 RPC、不降级。 */
  showRollback(entry: MergedVersionEntry): void;
  /** 0.2.7：关掉官方回滚说明。 */
  dismissRollback(): void;
  /* ---- 0.2.10/0.2.11：来源管理 + 串行检查 + 分层子弹窗（全部零自动网络、零安装） ---- */
  /**
   * 0.2.10：打开来源管理子弹窗。只读 localStorage（构造时已经读过一次），
   * 本方法自身不发任何请求、不排任何定时器。
   */
  openSources(): void;
  /** 0.2.10：关闭来源管理子弹窗（主弹窗保持打开、焦点归还给它）。 */
  closeSources(): void;
  /**
   * 0.2.10：添加一条地址。校验 -> 去重 -> 上限 -> 写 localStorage；
   * 全程零网络。返回 null = 成功，否则受限错误码（invalid/duplicate/limit/storage-*）。
   * 0.2.11 起还接受宿主机目录；但**永不**自动添加任何默认目录。
   */
  addSource(value: string): string | null;
  /**
   * 0.2.11：按下标删除一条地址并写回；零网络，也绝不碰磁盘上的存档文件。
   * 该来源这次检查到的行与失败同步剔除（dropSourceFromRun）。
   */
  removeSource(index: number): string | null;
  /** 0.2.11：把第 index 行就地改成另一条地址；旧值检查到的行随之剔除。零网络。 */
  updateSource(index: number, value: string): string | null;
  /** 0.2.11：进入/退出某一行的就地编辑（纯 UI 状态，零网络、零写盘）。 */
  startEditSource(index: number): void;
  /** 0.2.11：取消某一行的就地编辑，原值不变。 */
  cancelEditSource(): void;
  /**
   * 0.2.11：手动「检查」。**只**逐条访问已保存的来源（无任何默认目录、无任何隐式路径），
   * 严格串行、一次一笔，成功项经校验后成为显示列表的行，失败逐条报告；
   * 绝不安装、绝不并发、绝不自动重试。
   */
  runCheck(): Promise<void>;
  /** 此刻能不能跑一次检查：至少有一条已保存来源，且没有在安装/取消/别的检查在途。 */
  canRunCheck(): boolean;
  /**
   * 0.2.10：archive/remote 行的安装入口 —— 不再重复请求：这一行的 spec 本来就是同一次
   * 检查里 Host 权威回执并经 isStagedArchiveSpec 校验；这里只打开确认子弹窗，等用户显式确认。
   * 0.2.11 额外要求：产生这一行的那条来源仍然在已保存列表里。
   */
  installMerged(entry: MergedVersionEntry): boolean;
  /** 0.2.10：older 行（含检查行）打开官方回滚说明子弹窗；不预览、不 RPC、不降级。 */
  showRollbackEntry(entry: { version: string; path: string }): void;
  /** 0.2.10：关掉此刻最上层的子弹窗（确认/回滚/来源管理）。 */
  closeSubDialog(): void;
  /** 0.2.10：当前叠在哪一层子弹窗上；null = 只有主弹窗。 */
  subDialogKind(): SubDialogKind | null;
  /* ---------------- 0.2.13：本地浏览选择层 + GitHub 仓库来源（零默认、零自动） ---------------- */
  /** 0.2.13：写输入框草稿。纯内存、零网络、零写盘；绝不因为打字而提交任何东西。 */
  setDraft(value: string): void;
  /**
   * 0.2.13：打开「本地浏览」这一层（叠在来源管理之上）。
   * 本身零请求：可选目录只来自已经取到的 metadata.allowedRoots；不扫描、不列目录。
   */
  openBrowse(): void;
  /**
   * 0.2.13：关掉这一层回到来源管理：草稿一字不改、任何在途读取作废、
   * 焦点由模态壳归还给打开它的「本地浏览」按钮。
   */
  closeBrowse(): void;
  /**
   * 0.2.13：显式列出**一个允许目录**（必须是 metadata.allowedRoots 里的那一条），
   * 走既有的 GET local-update/versions?dir=…。一次一笔、迟到丢弃、不重试、不排定时器。
   * 返回 null = 已接受并发出请求；否则是受限错误码（invalid/busy/not-allowed）。
   */
  listBrowseRoot(dir: string): string | null;
  /**
   * 0.2.13：把选中的那一条已校验归档**回填**进输入框并收起这一层。
   * 它绝不 addSource、绝不预览、绝不安装 —— 用户仍然必须自己点「添加」。
   */
  useBrowseArchive(path: string): boolean;
  /** 0.2.13：仓库 tag 的安装入口：POST …/release-preview {repo,tag} → 校验回执 → 既有显式确认层。本方法自身绝不安装。 */
  installRelease(row: RepoReleaseRow): Promise<boolean>;
  /** 0.2.13：显式「加载更多」：只读那一页，一次一笔；next 为 null 时直接拒绝，绝不自动翻页。 */
  loadMoreReleases(repo: string): Promise<boolean>;
  /** 0.2.13：此刻能不能对这条仓库来源点「加载更多」（next 有值、没有别的在途、不在安装流程里）。 */
  canLoadMore(repo: string): boolean;
}

/** 0.2.11：元数据通道的初始值；idle = 一次都没取过（不是错误）。 */
function emptyMetadataChannel(): UpdateMetadataChannel {
  return { status: 'idle', info: null, error: null, attempted: false };
}

/** 0.2.11：串行检查通道的初始值；从没跑过就是 idle，界面上也不占位。 */
function emptySourceRun(): SourceCheckRun {
  return {
    status: 'idle', candidates: 0, checked: 0, succeeded: 0,
    results: [], failures: [], failuresHidden: 0, dropped: 0, duplicates: 0,
    truncated: false, listingTruncated: false, listings: [],
    candidateValues: [], reference: '', attempted: false, at: null,
  };
}

/** 0.2.10：来源列表的初始值；available 由控制器按注入的存储覆盖。 */
function emptyUpdateSources(): UpdateSourcesState {
  return { items: [], dropped: 0, truncated: false, error: null, available: true };
}

function emptyLocalUpdateState(): LocalUpdateState {
  return {
    open: false, path: '', phase: 'editing', preview: null, requestId: null,
    stage: null, result: null, error: null, logPath: null, note: null,
    // 0.2.11：不扫描的运行版本元数据；取不到就是 idle，列表行一律 unknown。
    metadata: emptyMetadataChannel(),
    // 0.2.11：弹窗里没有临时输入行，也没有「默认本机列表」通道：
    // 版本行只可能来自一次显式「检查」。选中行/回滚说明照旧，默认「没选、没说」。
    selectedPath: null, rollback: null,
    // 0.2.10：来源清单（持久化）、检查通道与子弹窗层，默认全空、全关。
    // 0.2.11：多一个「正在就地编辑的行下标」，默认没有。
    sources: emptyUpdateSources(), sourceManagerOpen: false, editingSource: null,
    run: emptySourceRun(), subdialog: null,
    // 0.2.13：新增输入框的草稿与「本地浏览」层，默认空、关、一次都没列过。
    draft: '', browse: emptyBrowseState(),
  };
}

/**
 * 本地更新状态机。预览与安装互斥；安装结果只来自官方 Remote 的
 * ChangeResult 或 waitForInstall；丢失结果时进入 unknown，不谎报成功/失败。
 * 0.2.11：只有三条通道 —— 不扫描的 metadata、显式来源的串行 run、预览/安装本身。
 * 0.2.6 的 latest 通道与「打开弹窗/刷新统计自动读列表」都不复存在。
 * @param face - 预览 + 只读 metadata + 只读 versions(dir) + 可选 pluginManager Remote。
 * @param options - 测试可注入 requestId / now / 存储替身。
 * @returns 可订阅的控制器。
 */
function createLocalUpdateController(
  face: LocalUpdateFace,
  options?: {
    requestId?: () => string;
    now?: () => number;
    cooldownMs?: number;
    versionsCooldownMs?: number;
    /** 0.2.10：注入浏览器存储替身；显式 null = 本机存储不可用。缺省读 localStorage。 */
    storage?: StorageLike | null;
  },
): LocalUpdateController {
  const initialStorage = options && Object.prototype.hasOwnProperty.call(options, 'storage')
    ? (options.storage === undefined ? defaultStorage() : options.storage)
    : defaultStorage();
  const storage: StorageLike | null = initialStorage === null ? null : initialStorage;
  let state = emptyLocalUpdateState();
  // 0.2.10：构造时读一次持久化清单（纯本地读，零网络、零定时器）。
  state = { ...state, sources: { ...readSourceLinks(storage), error: null } };
  const listeners = new Set<() => void>();
  const gate = {
    busy: false, disposed: false, cancelling: false,
    requestId: null as string | null, previewToken: 0,
    /** 0.2.11：元数据一笔在途；迟到结果按 token 丢弃，不排定时器、绝不轮询。 */
    metadataBusy: false, metadataToken: 0,
    /** 0.2.11：串行检查通道 —— 一次只允许一轮，迟到结果按 token 丢弃，不排定时器。 */
    runBusy: false, runToken: 0,
    /**
     * 0.2.13：两条新的窄通道各自一笔在途 —— 「本地浏览」列一个目录、
     * 「加载更多」读一页 Releases。都不排定时器、不轮询、不自动重试；
     * 迟到结果按各自的 token 丢弃。
     */
    browseBusy: false, browseToken: 0,
    moreBusy: false, moreToken: 0,
  };
  const makeId = options && typeof options.requestId === 'function' ? options.requestId : makeRequestId;
  const nowMs = options && typeof options.now === 'function' ? options.now : () => Date.now();
  let boundRemote: RemoteLike | null = null;
  let unbindRemote = (): void => undefined;

  const publish = (): void => {
    for (const listener of Array.from(listeners)) listener();
  };
  const set = (patch: Partial<LocalUpdateState>): void => {
    if (gate.disposed) return;
    state = { ...state, ...patch };
    // 0.2.10：subdialog 是唯一的分层事实，sourceManagerOpen 只是它的别名 ——
    // 任何一次改动都由这里同步，两者永远不会互相矛盾（背景 inert 只看一个真相）。
    // 0.2.13：'browse' 是叠在来源管理**之上**的一层，所以来源管理那层仍然算「开着」
    // （它保持挂载、只是随之 inert），别名照样只由 subdialog 派生，绝不各说各话。
    if (Object.prototype.hasOwnProperty.call(patch, 'subdialog')) {
      state = { ...state, sourceManagerOpen: state.subdialog === 'sources' || state.subdialog === 'browse' };
    } else if (Object.prototype.hasOwnProperty.call(patch, 'sourceManagerOpen')) {
      const open = patch.sourceManagerOpen === true;
      state = {
        ...state,
        sourceManagerOpen: open,
        subdialog: open
          ? (state.subdialog === 'browse' ? 'browse' : 'sources')
          : (state.subdialog === 'sources' || state.subdialog === 'browse' ? null : state.subdialog),
      };
    }
    publish();
  };

  const bindRemote = (): void => {
    const next = face.remote;
    if (next === boundRemote) return;
    unbindRemote();
    unbindRemote = () => undefined;
    boundRemote = next;
    if (!next || typeof next.$on !== 'function') return;
    let offState = (): void => undefined;
    let offLog = (): void => undefined;
    try {
      offState = next.$on('plugin-manager/install-state', (progress) => {
        if (gate.disposed || progress.requestId !== gate.requestId) return;
        if (state.phase !== 'installing' && state.phase !== 'cancelling') return;
        const phase = typeof progress.phase === 'string' ? progress.phase : '';
        if (phase === 'cancelling') set({ phase: 'cancelling', stage: 'cancelling' });
        else if (phase === 'applying') set({ phase: 'installing', stage: 'applying' });
        else if (phase === 'installing') set({ phase: 'installing', stage: 'installing' });
      });
      offLog = next.$on('plugin-manager/install-log', () => {
        // 进度由 install-state/最终结果表达；这里只确保订阅存在，不展示原始 pnpm 输出。
      });
    } catch (_error) {
      // 非 owner 页面可能无权订阅事件；最终结果仍由 installBundle 返回。
      offState();
      offLog();
      boundRemote = null;
      return;
    }
    unbindRemote = () => { offState(); offLog(); };
  };
  const offFace = face.subscribe(() => {
    bindRemote();
    publish();
  });
  bindRemote();

  const settle = (value: Record<string, unknown>): void => {
    const application = typeof value.application === 'string' ? value.application : 'failed';
    const version = typeof value.version === 'string' ? value.version : undefined;
    const restartReason = typeof value.restartReason === 'string' ? value.restartReason : undefined;
    const bundle = typeof value.bundle === 'string' ? value.bundle : undefined;
    const stage = typeof value.stage === 'string' ? value.stage : undefined;
    const error = isPlainObject(value.error) ? value.error : null;
    const code = error && typeof error.code === 'string' ? error.code : undefined;
    const detail = error && typeof error.diagnostic === 'string' ? error.diagnostic : undefined;
    const packageResult = isPlainObject(value.packageResult) ? value.packageResult : null;
    const logPath = packageResult && typeof packageResult.logPath === 'string' ? packageResult.logPath : null;
    gate.requestId = null;
    gate.cancelling = false;
    if (application === 'applied' || application === 'restart-required' || application === 'overridden') {
      set({
        phase: 'done', stage: null, logPath: null, note: null,
        result: { application, ...(version === undefined ? {} : { version }), ...(restartReason === undefined ? {} : { restartReason }), ...(bundle === undefined ? {} : { bundle }), ...(stage === undefined ? {} : { stage }) },
        error: null,
        selectedPath: null,
        rollback: null,
        // 0.2.10/0.2.11：装完这一轮的临时检查结果全部作废（运行版本已经变了），
        // 子弹窗层一并收掉；来源清单是用户资产，保留。
        subdialog: null, sourceManagerOpen: false, editingSource: null, run: emptySourceRun(),
        // 0.2.13：装完这一轮，草稿与选择层同样收干净（来源清单是用户资产，保留）。
        draft: '', browse: emptyBrowseState(),
        // 运行版本变了：元数据作废并立刻重取一次（不扫描，也仍然只此一处）。
        metadata: { ...emptyMetadataChannel() },
      });
      void controller.loadMetadata(true);
      return;
    }
    if (application === 'cancelled') {
      set({ phase: 'cancelled', stage: null, result: null, error: null, logPath: null, note: null, subdialog: null });
      return;
    }
    set({
      phase: 'failed', stage: null, logPath,
      result: { application, ...(version === undefined ? {} : { version }), ...(bundle === undefined ? {} : { bundle }), ...(stage === undefined ? {} : { stage }), ...(code === undefined ? {} : { code }), ...(detail === undefined ? {} : { detail }) },
      error: { code: code === undefined ? 'operation-error' : safePreviewCode(code), ...(detail === undefined ? {} : { detail }) },
      subdialog: null,
    });
  };

  const recoverLost = async (manager: PluginManagerRemoteLike, requestId: string): Promise<void> => {
    let recovered: Record<string, unknown> | null = null;
    if (typeof manager.waitForInstall === 'function') {
      try {
        const answer = await manager.waitForInstall(requestId);
        if (answer && answer.ok && answer.value) recovered = answer.value as Record<string, unknown>;
      } catch (_error) {
        recovered = null;
      }
    }
    if (gate.disposed) return;
    if (recovered) {
      settle(recovered);
      return;
    }
    gate.requestId = null;
    gate.cancelling = false;
    set({
      phase: 'unknown', stage: null, result: null, logPath: null,
      error: { code: 'unknown' }, note: null,
    });
  };

  /**
   * 0.2.11：某条来源此刻是否仍然保存在列表里。
   * 安装闸只认「显式检查出来的行 + 那条来源仍在列表」；删掉来源就同时删掉了它的行，
   * 这一层再校验是为了即使状态被别的通道改动也不可能装到过期条目。
   */
  const sourceStillSaved = (value: unknown): boolean => {
    if (typeof value !== 'string' || value === '') return false;
    const items = state.sources.items;
    for (let index = 0; index < items.length; index += 1) {
      if (items[index] === value) return true;
      const normalized = normalizeSourceLink(items[index]);
      if (normalized !== null && normalized === value) return true;
    }
    return false;
  };

  const controller: LocalUpdateController = {
    getState: () => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    dispose(): void {
      gate.disposed = true;
      gate.previewToken += 1;
      // 卸载后在途读取的迟到结果一律丢弃（set 本身也已被 disposed 拦住）。
      gate.metadataToken += 1;
      // 0.2.10：在途的那轮串行检查同样作废。
      gate.runToken += 1;
      gate.runBusy = false;
      // 0.2.13：选择层与「加载更多」那两条窄通道也跟着作废（迟到的目录/页结果不再落地）。
      gate.browseToken += 1;
      gate.browseBusy = false;
      gate.moreToken += 1;
      gate.moreBusy = false;
      unbindRemote();
      offFace();
      listeners.clear();
    },
    open(): void {
      if (gate.busy) return;
      // 0.2.10：打开的是主弹窗这一层；上一次遗留的子弹窗层与检查结果都不复活。
      set({
        open: true, error: state.phase === 'failed' ? state.error : null,
        subdialog: null, sourceManagerOpen: false, draft: '', browse: emptyBrowseState(),
      });
      // 0.2.11：打开弹窗**不**读任何目录、**不**问 latest（那条路由已 410 retired）。
      // 唯一可能发生的请求是不扫描的元数据，而且一个控制器生命周期里只取一次。
      void controller.loadMetadata();
    },
    close(): void {
      if (state.phase === 'installing' || state.phase === 'cancelling') return;
      // 关闭弹窗：回滚说明、选中行、子弹窗层与这次检查的结果都属于这一次弹窗，一起收掉。
      // 来源清单不跟着清：它是持久化的用户资产。
      // 在途的那轮检查随之作废（迟到结果按 token 丢弃，不重试、不补发）。
      gate.runToken += 1;
      gate.browseToken += 1;
      gate.browseBusy = false;
      gate.moreToken += 1;
      gate.moreBusy = false;
      set({
        open: false, rollback: null, selectedPath: null, editingSource: null,
        subdialog: null, sourceManagerOpen: false, run: emptySourceRun(),
        // 0.2.13：草稿与选择层属于这一次打开弹窗；关掉就收干净（存储里一个字都没写过）。
        draft: '', browse: emptyBrowseState(),
      });
    },
    setPath(value: string): void {
      if (gate.busy || state.phase === 'installing' || state.phase === 'cancelling') return;
      gate.previewToken += 1;
      set({
        path: value, phase: 'editing', preview: null, requestId: null,
        stage: null, result: null, error: null, logPath: null, note: null, open: true,
        // 0.2.10：预览都没了，确认子弹窗也没有存在的理由（回滚/来源层不受影响）。
        subdialog: state.subdialog === 'confirm' ? null : state.subdialog,
      });
    },
    async preview(): Promise<void> {
      if (gate.busy) return;
      // 0.2.9：来源由输入内容决定，不再由单选按钮决定；识别只读字符串，不发请求。
      const info = classifyUpdateSource(state.path);
      // 0.2.13：仓库来源不是归档 —— 它只能经 release-preview 那一窄条通道，
      // 永远不可能被塞进归档预览路由（那里只会 422 unsupported-form）。原地不动，零请求。
      if (info.kind === 'invalid' || info.kind === 'dir' || info.kind === 'repo') {
        // 目录不是归档，永远进不了预览路由；识别不出就原地不动，不写 error 通道。
        set({ phase: 'editing', preview: null, error: null, note: null });
        return;
      }
      const remotePreview = typeof face.previewRemote === 'function' ? face.previewRemote : null;
      let run: () => Promise<LocalUpdatePreview>;
      if (info.kind === 'archive') {
        run = () => face.preview(info.value);
      } else if (remotePreview === null || info.url === null) {
        // 旧 Host 没有远程预检路由：明确说不可用，绝不发半截请求。
        set({ phase: 'editing', preview: null, error: { code: 'remote-unavailable' }, note: null });
        return;
      } else {
        const target = info.url;
        run = () => remotePreview(target);
      }
      gate.busy = true;
      const token = ++gate.previewToken;
      set({ phase: 'checking', preview: null, error: null, result: null, logPath: null, note: null });
      try {
        const preview = await run();
        if (gate.disposed || token !== gate.previewToken) return;
        set({ phase: 'confirm', preview, subdialog: 'confirm' });
      } catch (error) {
        if (gate.disposed || token !== gate.previewToken) return;
        set({ phase: 'editing', error: previewErrorInfo(error, info.kind) });
      } finally {
        gate.busy = false;
      }
    },
    async confirm(): Promise<void> {
      if (gate.busy) return;
      const preview = state.preview;
      if (!preview) return;
      const manager = face.remote ? face.remote.pluginManager : undefined;
      if (!manager || typeof manager.installBundle !== 'function') {
        set({ phase: 'failed', error: { code: 'manager-unavailable' }, result: null, logPath: null });
        return;
      }
      gate.busy = true;
      const requestId = makeId();
      gate.requestId = requestId;
      gate.cancelling = false;
      set({
        phase: 'installing', stage: null, requestId, error: null, result: null,
        logPath: null, note: null,
        // 0.2.10：确认子弹窗使命完成，安装进度回到主弹窗里显示（背景随之可交互）。
        subdialog: null, sourceManagerOpen: false, selectedPath: null,
      });
      let answer: RemoteResultLike<Record<string, unknown>> | null = null;
      try {
        answer = await manager.installBundle(preview.spec, {
          enabled: true,
          requestId,
          expected: { name: preview.name, version: preview.version },
        });
      } catch (error) {
        answer = { ok: false, error: { message: String(error) } };
      }
      if (gate.disposed) return;
      if (answer && answer.ok && answer.value) {
        settle(answer.value);
      } else if (answer && answer.ok === false) {
        const code = answer.error && typeof answer.error.code === 'string' ? answer.error.code : '';
        if (code !== '' && OFFICIAL_INSTALL_ERRORS[code] === true) {
          // 官方 Remote 已明确拒绝（例如 HMR 下 spec 与已保存依赖相同）：
          // 不调用 waitForInstall，也不做 remove/install 补偿。
          gate.requestId = null;
          gate.cancelling = false;
          set({
            phase: 'failed', stage: null, result: null, logPath: null,
            error: { code: safePreviewCode(code), ...(typeof answer.error?.message === 'string' ? { detail: answer.error.message } : {}) },
          });
        } else {
          await recoverLost(manager, requestId);
        }
      } else {
        await recoverLost(manager, requestId);
      }
      gate.busy = false;
    },
    async cancel(): Promise<void> {
      const requestId = gate.requestId;
      if (!requestId || gate.cancelling) return;
      if (state.phase !== 'installing' && state.phase !== 'cancelling') return;
      const manager = face.remote ? face.remote.pluginManager : undefined;
      if (!manager || typeof manager.cancelInstall !== 'function') {
        set({ note: 'cancel-unavailable' });
        return;
      }
      gate.cancelling = true;
      set({ phase: 'cancelling', stage: 'cancelling', note: null });
      try {
        const answer = await manager.cancelInstall(requestId);
        if (gate.disposed) return;
        if (answer && answer.ok && answer.value) {
          const status = typeof answer.value.status === 'string' ? answer.value.status : '';
          if (status === 'too-late') {
            set({ phase: 'installing', stage: 'applying', note: 'too-late' });
          } else if (status === 'not-running') {
            set({ phase: 'unknown', stage: null, note: null, error: { code: 'unknown' } });
          }
        }
      } catch (_error) {
        if (!gate.disposed) set({ note: 'cancel-failed' });
      } finally {
        gate.cancelling = false;
      }
    },
    retry(): void {
      if (gate.busy) return;
      if (!state.preview) {
        set({ phase: 'editing', error: null, result: null, logPath: null, note: null, subdialog: null });
        return;
      }
      // 0.2.10：重试只是把同一份 Host 权威预览再拿回来一次，确认仍然在子弹窗里。
      set({ phase: 'confirm', error: null, result: null, logPath: null, note: null, subdialog: 'confirm' });
    },
    edit(): void {
      if (gate.busy || state.phase === 'installing' || state.phase === 'cancelling') return;
      gate.previewToken += 1;
      set({ phase: 'editing', preview: null, error: null, result: null, logPath: null, note: null, subdialog: null, sourceManagerOpen: false });
    },
    reset(): void {
      if (gate.busy || state.phase === 'installing' || state.phase === 'cancelling') return;
      gate.previewToken += 1;
      set({ phase: 'editing', preview: null, requestId: null, stage: null, result: null, error: null, logPath: null, note: null, subdialog: null, sourceManagerOpen: false });
    },
    available(): boolean {
      return face.available();
    },
    canLoadMetadata(): boolean {
      return typeof face.metadata === 'function';
    },
    /**
     * 0.2.11：取一次**不扫描**的运行版本元数据（Host 侧零文件系统访问）。
     * 触发点只有两个：第一次打开弹窗、一次安装成功之后。一笔在途、迟到丢弃、
     * 不排定时器、不在刷新统计/浏览/storage 变化时调用；旧 Host 上安静降级。
     */
    async loadMetadata(force?: boolean): Promise<void> {
      if (gate.disposed) return;
      if (typeof face.metadata !== 'function') return;
      if (gate.metadataBusy) return;
      const channel = state.metadata;
      // 已经拿到过可信值就不再重复（force = 安装完成后的那一次重取）。
      if (force !== true && channel.status === 'ready') return;
      gate.metadataBusy = true;
      const token = ++gate.metadataToken;
      set({ metadata: { status: 'loading', info: channel.info, error: null, attempted: true } });
      let info: UpdateMetadata | null = null;
      let failure: LocalUpdateError | null = null;
      try {
        info = await face.metadata();
      } catch (error) {
        failure = previewErrorInfo(error);
      }
      gate.metadataBusy = false;
      // 竞态与卸载：更晚的一次已经接管，或页面已经卸载 → 丢弃这份迟到结果。
      if (gate.disposed || token !== gate.metadataToken) return;
      if (failure !== null) {
        // 只写 metadata 通道：统计错误区、预览/安装 error 一概不碰。
        set({ metadata: { status: 'error', info: null, error: failure, attempted: true } });
        return;
      }
      set({ metadata: { status: 'ready', info, error: null, attempted: true } });
    },
    async installVersion(entry: MergedVersionEntry): Promise<void> {
      // 0.2.11：目录列表行才需要「再预览一次」的老链路（宿主机文件可能在列表之后变化）；
      // archive/remote 行的 spec 本来就是这一轮检查里 Host 的权威回执，走 installMerged。
      if (!entry || entry.origin !== 'dir') return;
      if (entry.status !== 'newer') return;
      if (gate.busy || state.phase === 'installing' || state.phase === 'cancelling') return;
      // 信任的前提：这一行来自一次显式「检查」，且那条来源仍然保存在列表里。
      if (!sourceStillSaved(entry.sourceValue)) return;
      // 标记选中的那一行，然后走 0.2.2 起完全不变的链路：
      // setPath（清旧预览）→ POST preview → phase 'confirm'。这里绝不安装。
      set({ selectedPath: entry.path, rollback: null });
      controller.setPath(entry.path);
      await controller.preview();
      // 预览失败时选中行作废，避免把错误高亮挂在没有预览的那一行上。
      if (state.phase !== 'confirm' && state.phase !== 'installing') {
        set({ selectedPath: null });
      }
    },
    showRollback(entry: MergedVersionEntry): void {
      if (!entry || entry.status !== 'older') return;
      if (state.phase === 'installing' || state.phase === 'cancelling') return;
      // 纯文案：不发预览、不发 RPC、不填路径、不清预览，也不启动任何流程。
      // 0.2.10：官方回滚说明是叠在主弹窗上的独立一层，不再嵌在列表下方。
      set({
        rollback: { version: entry.version, path: entry.path },
        selectedPath: null, subdialog: 'rollback',
      });
    },
    dismissRollback(): void {
      if (state.rollback === null) return;
      set({ rollback: null, subdialog: state.subdialog === 'rollback' ? null : state.subdialog });
    },
    /* ---------------- 0.2.11：来源管理（零网络；改动同步剔除陈旧结果行） ---------------- */
    openSources(): void {
      if (state.phase === 'installing' || state.phase === 'cancelling') return;
      set({ open: true, sourceManagerOpen: true, subdialog: 'sources', rollback: null });
      // 0.2.11：打开这一层只读已经取到的元数据（可能为 null）；绝不因此发任何请求。
    },
    closeSources(): void {
      // 0.2.13：关掉来源管理 = 选择层跟着收起（它是叠在来源管理之上的），
      // 但草稿留着：用户可能只是想看一眼列表就回来接着点「添加」。
      gate.browseToken += 1;
      gate.browseBusy = false;
      set({
        sourceManagerOpen: false, editingSource: null,
        subdialog: state.subdialog === 'sources' || state.subdialog === 'browse' ? null : state.subdialog,
        sources: { ...state.sources, error: null },
        browse: emptyBrowseState(),
      });
    },
    addSource(value: string): string | null {
      if (state.phase === 'installing' || state.phase === 'cancelling') return 'busy';
      const normalized = normalizeSourceLink(value);
      if (normalized === null) {
        set({ sources: { ...state.sources, error: 'invalid' } });
        return 'invalid';
      }
      if (state.sources.items.indexOf(normalized) !== -1) {
        set({ sources: { ...state.sources, error: 'duplicate' } });
        return 'duplicate';
      }
      if (state.sources.items.length >= SOURCE_MAX_ITEMS) {
        set({ sources: { ...state.sources, error: 'limit' } });
        return 'limit';
      }
      const items = state.sources.items.concat([normalized]);
      const failure = writeSourceLinks(storage, items);
      set({
        sources: {
          items, dropped: state.sources.dropped, truncated: state.sources.truncated,
          error: failure === null ? null : failure, available: storage !== null,
        },
        // 0.2.13：只有真的收进列表才清空输入框；被拒时草稿原样留着方便改。
        draft: failure === null ? '' : state.draft,
      });
      return failure;
    },
    removeSource(index: number): string | null {
      if (state.phase === 'installing' || state.phase === 'cancelling') return 'busy';
      const items = state.sources.items.slice();
      if (index < 0 || index >= items.length) return 'not-found';
      const removed = items[index];
      items.splice(index, 1);
      const failure = writeSourceLinks(storage, items);
      set({
        sources: {
          items, dropped: state.sources.dropped, truncated: state.sources.truncated,
          error: failure === null ? null : failure, available: storage !== null,
        },
        editingSource: null,
        // 0.2.11：这条来源这次检查到的行与失败一起消失；其它来源的行原样保留。
        run: dropSourceFromRun(state.run, removed),
      });
      return failure;
    },
    updateSource(index: number, value: string): string | null {
      if (state.phase === 'installing' || state.phase === 'cancelling') return 'busy';
      const items = state.sources.items.slice();
      if (index < 0 || index >= items.length) return 'not-found';
      const previous = items[index];
      const normalized = normalizeSourceLink(value);
      if (normalized === null) {
        set({ sources: { ...state.sources, error: 'invalid' } });
        return 'invalid';
      }
      if (normalized === previous) {
        set({ editingSource: null, sources: { ...state.sources, error: null } });
        return null;
      }
      if (items.indexOf(normalized) !== -1) {
        set({ sources: { ...state.sources, error: 'duplicate' } });
        return 'duplicate';
      }
      items[index] = normalized;
      const failure = writeSourceLinks(storage, items);
      set({
        sources: {
          items, dropped: state.sources.dropped, truncated: state.sources.truncated,
          error: failure === null ? null : failure, available: storage !== null,
        },
        editingSource: null,
        // 0.2.11：改掉一行 = 旧值那一行的检查结果立刻作废（新值要再点「检查」）。
        run: dropSourceFromRun(state.run, previous),
      });
      return failure;
    },
    startEditSource(index: number): void {
      if (state.phase === 'installing' || state.phase === 'cancelling') return;
      if (index < 0 || index >= state.sources.items.length) return;
      // 纯 UI 状态：不发请求、不写盘、不动列表内容。
      set({ editingSource: index, sources: { ...state.sources, error: null } });
    },
    cancelEditSource(): void {
      if (state.editingSource === null) return;
      set({ editingSource: null, sources: { ...state.sources, error: null } });
    },
    canRunCheck(): boolean {
      if (gate.runBusy || gate.busy) return false;
      if (state.phase === 'installing' || state.phase === 'cancelling' || state.phase === 'unknown') return false;
      // 0.2.11：唯一的门槛是「至少有一条已保存的显式来源」。
      // 0.2.10 那句「有默认本机列表可读就放行」随隐式扫描一起删除：
      // 零来源 ⇒ 没有候选 ⇒ 页脚那个唯一的「检查」disabled。
      return sourceCandidatesOf(state.sources.items).values.length > 0;
    },
    async runCheck(): Promise<void> {
      if (gate.disposed || gate.runBusy || gate.busy) return;
      if (!state.open) return;
      if (state.phase === 'installing' || state.phase === 'cancelling' || state.phase === 'unknown') return;
      if (!controller.canRunCheck()) return;
      // 候选 = 已保存的来源行，逐字规范 + 去重 + 有界；没有任何默认路径、没有默认目录。
      const queue = sourceCandidatesOf(state.sources.items);
      const candidates = queue.values;
      const token = ++gate.runToken;
      gate.runBusy = true;
      const started = nowMs();
      const meta = state.metadata.info;
      let reference = meta !== null && isSemver(meta.currentVersion) ? meta.currentVersion : '';
      const publishRun = (patch: Partial<SourceCheckRun>): void => {
        set({
          run: {
            status: 'running', candidates: candidates.length, checked: 0, succeeded: 0,
            results: [], failures: [], failuresHidden: 0, dropped: 0, duplicates: 0,
            truncated: queue.truncated, listingTruncated: false, listings: [],
            candidateValues: candidates.slice(), reference,
            attempted: true, at: started,
            ...patch,
          },
        });
      };
      publishRun({});
      const results: MergedVersionEntry[] = [];
      const failures: SourceCheckFailure[] = [];
      const listings: RepoListing[] = [];
      const knownPaths: Record<string, boolean> = {};
      const knownSpecs: Record<string, boolean> = {};
      let dropped = 0;
      let duplicates = 0;
      let failuresHidden = 0;
      let truncated = queue.truncated;
      let listingTruncated = false;
      // 逐条 await：一次只有一笔在途，串行、不并发、不重试、不排定时器。
      for (let index = 0; index < candidates.length; index += 1) {
        if (gate.disposed || token !== gate.runToken) {
          gate.runBusy = false;
          return;
        }
        const value = candidates[index];
        const kind: SourceLinkKind | 'invalid' = sourceKindOf(value) === null
          ? 'invalid' : (sourceKindOf(value) as SourceLinkKind);
        const batch: MergedVersionEntry[] = [];
        let failure: LocalUpdateError | null = null;
        try {
          if (kind === 'dir') {
            // 显式目录：只走带 dir 参数的只读列表路由（Host 逐个校验后列出）。
            if (typeof face.versions !== 'function') throw previewFailure('versions-unavailable');
            const listing = await face.versions(value);
            if (reference === '' && isSemver(listing.currentVersion)) {
              // 没有元数据参照时，用这份显式回执自带的 currentVersion，并回填已有的行。
              reference = listing.currentVersion;
              for (let i = 0; i < results.length; i += 1) {
                results[i] = { ...results[i], status: classifyLocalVersion(results[i].version, reference) };
              }
            }
            if (listing.reason === 'disabled') {
              // 运维关掉本机检查：这是一条要如实报告的状态，不是「目录里没有包」。
              throw previewFailure('disabled');
            }
            if (listing.truncated === true) listingTruncated = true;
            const merged = mergedEntriesFromListing(listing, value, reference);
            for (let i = 0; i < merged.entries.length; i += 1) {
              batch.push(merged.entries[i]);
            }
            dropped += merged.dropped;
          } else if (kind === 'repo') {
            // 0.2.13：仓库来源 → 只读地列一页已发布的 Releases。
            // 一次一笔、串行、不并发、不重试；这一页之外的旧版本只能由显式「加载更多」带来。
            if (typeof face.releases !== 'function') throw previewFailure('releases-unavailable');
            const info = await face.releases(value);
            const listing = repoListingFromInfo(info);
            listings.push(listing);
            if (reference === '' && isSemver(info.currentVersion)) {
              // 没有元数据参照时用这份回执自带的 currentVersion，并回填已经落下的行。
              reference = info.currentVersion;
              for (let i = 0; i < results.length; i += 1) {
                results[i] = { ...results[i], status: classifyLocalVersion(results[i].version, reference) };
              }
            }
            // 只有 Host 自己说「这一页被截了」才算不完整；「没有下一页」是 link-absent 的正常
            // 到底，两件事在界面上分开说（各自的短句见续读那一块）。
            if (listing.truncated === true) listingTruncated = true;
            dropped += listing.dropped;
          } else if (kind === 'archive') {
            const preview = await face.preview(value);
            const entry = mergedEntryFromPreview(preview, reference, value);
            if (entry === null) dropped += 1;
            else batch.push(entry);
          } else if (kind === 'remote') {
            const remotePreview = typeof face.previewRemote === 'function' ? face.previewRemote : null;
            const url = classifyUpdateSource(value).url;
            if (remotePreview === null || url === null) throw previewFailure('remote-unavailable');
            const preview = await remotePreview(url);
            const entry = mergedEntryFromPreview(preview, reference, value);
            if (entry === null) dropped += 1;
            else batch.push(entry);
          } else {
            throw previewFailure('invalid-address');
          }
        } catch (error) {
          failure = previewErrorInfo(error);
        }
        if (gate.disposed || token !== gate.runToken) {
          gate.runBusy = false;
          return;
        }
        if (failure !== null) {
          const item: SourceCheckFailure = {
            index: index + 1, kind, code: safePreviewCode(failure.code),
            ...(failure.status === undefined ? {} : { status: failure.status }),
            sourceValue: value,
          };
          if (failures.length < SOURCE_CHECK_MAX_FAILURES) failures.push(item);
          else failuresHidden += 1;
        } else {
          for (let i = 0; i < batch.length; i += 1) {
            const entry = batch[i];
            if (knownPaths[entry.path] === true || knownSpecs[entry.spec] === true) {
              // 同一次检查里同路径/同规格：Host 权威第一条留下，后面这条算重复。
              duplicates += 1;
              continue;
            }
            if (results.length >= VERSIONS_MAX_ROWS) {
              truncated = true;
              dropped += 1;
              continue;
            }
            knownPaths[entry.path] = true;
            knownSpecs[entry.spec] = true;
            results.push(entry);
          }
        }
        publishRun({
          status: 'running',
          checked: index + 1,
          succeeded: results.length + duplicates,
          results: results.slice(),
          failures: failures.slice(),
          failuresHidden,
          dropped,
          duplicates,
          truncated,
          listingTruncated,
          listings: listings.slice(),
          reference,
        });
      }
      gate.runBusy = false;
      if (gate.disposed || token !== gate.runToken) return;
      set({
        run: {
          status: 'done', candidates: candidates.length, checked: candidates.length,
          succeeded: results.length + duplicates, results: results.slice(),
          failures: failures.slice(), failuresHidden, dropped, duplicates,
          truncated, listingTruncated, listings: listings.slice(),
          candidateValues: candidates.slice(), reference,
          attempted: true, at: nowMs(),
        },
      });
    },
    installMerged(entry: MergedVersionEntry): boolean {
      if (!entry || entry.origin === undefined) return false;
      // 0.2.11：目录列表行必须再走一次预览（installVersion）；这一入口只服务
      // 本轮已经拿到 Host 权威回执的 archive / remote 行。
      if (entry.origin === 'dir') return false;
      // 与 installVersion 同一道闸：只有「可更新」的那一行可能进入确认区；
      // 较旧/当前/无法判定的行调用它直接被拒绝（无法判定的行 status 是 older，安全方向）。
      if (entry.status !== 'newer') return false;
      if (gate.busy || gate.runBusy) return false;
      if (state.phase === 'installing' || state.phase === 'cancelling') return false;
      // 安装信任闸：这一行必须来自一次显式「检查」，且它所属的来源仍然保存在列表里。
      if (!sourceStillSaved(entry.sourceValue)) return false;
      // 再校验一次：只有 name/version/spec 全部合规的那条 spec 才可能进安装 RPC。
      if (entry.name !== UPDATE_PACKAGE || !isSemver(entry.version) || !isStagedArchiveSpec(entry.spec)) {
        set({ error: { code: 'protocol' }, subdialog: null });
        return false;
      }
      // 不再重复请求：这一行的 spec 就是这次检查里 Host 的权威回执。
      // 这里只把它放进确认区并打开子弹窗，安装必须等用户显式点「确认更新」。
      gate.previewToken += 1;
      set({
        path: entry.path, phase: 'confirm',
        preview: {
          spec: entry.spec, name: UPDATE_PACKAGE, version: entry.version, origin: entry.origin,
        },
        requestId: null, stage: null, result: null, logPath: null, note: null, error: null,
        selectedPath: entry.path, rollback: null, subdialog: 'confirm',
      });
      return true;
    },
    showRollbackEntry(entry: { version: string; path: string }): void {
      if (!entry || typeof entry.version !== 'string' || typeof entry.path !== 'string') return;
      if (state.phase === 'installing' || state.phase === 'cancelling') return;
      set({
        rollback: { version: entry.version, path: entry.path },
        selectedPath: null, subdialog: 'rollback',
      });
    },
    closeSubDialog(): void {
      const kind = state.subdialog;
      if (kind === null) return;
      if (kind === 'sources') {
        controller.closeSources();
        return;
      }
      // 0.2.13：选择层收起后回到来源管理那一层（不是主弹窗），草稿一字不改。
      if (kind === 'browse') {
        controller.closeBrowse();
        return;
      }
      if (kind === 'rollback') {
        set({ subdialog: null, rollback: null });
        return;
      }
      // 确认层：只收起子弹窗，预览留在 state 里，用户可以从那一行再打开一次。
      set({ subdialog: null });
    },
    subDialogKind(): SubDialogKind | null {
      return state.subdialog;
    },
    /* ---------------- 0.2.13：草稿 + 本地浏览选择层（零默认、零扫描、零隐藏写入） ---------------- */
    setDraft(value: string): void {
      if (state.phase === 'installing' || state.phase === 'cancelling') return;
      const next = typeof value === 'string' ? value : '';
      if (next === state.draft) return;
      // 纯内存：不发请求、不写存储、不动列表，也不改任何提交目标。
      set({ draft: next });
    },
    openBrowse(): void {
      if (state.phase === 'installing' || state.phase === 'cancelling') return;
      // 打开这一层**零请求**：可选目录只来自已经取到的 metadata.allowedRoots；
      // 没取到就空着显示，客户端绝不为了「有点东西看」去扫目录或补取元数据。
      gate.browseToken += 1;
      gate.browseBusy = false;
      set({ open: true, subdialog: 'browse', browse: emptyBrowseState(), sources: { ...state.sources, error: null } });
    },
    closeBrowse(): void {
      // 在途的那一笔目录读取作废：迟到结果不再落地（不重试、不补发）。
      gate.browseToken += 1;
      gate.browseBusy = false;
      // 回到来源管理这一层；草稿与列表都不动 —— 选中/取消都不会添加一条来源。
      set({ subdialog: 'sources', browse: emptyBrowseState() });
    },
    listBrowseRoot(dir: string): string | null {
      if (state.phase === 'installing' || state.phase === 'cancelling') return 'busy';
      if (typeof face.versions !== 'function') return 'unavailable';
      if (gate.browseBusy) return 'busy';
      const value = normalizeHostDirectory(dir);
      if (value === null) return 'invalid';
      // 这一层只允许列 Host 已经允许的目录：不在 allowedRoots 里就本地拒绝，
      // 于是「本地浏览」不可能变成一条通往宿主机任意路径的通道。零请求，也零猜测。
      const info = state.metadata.info;
      const roots = info === null || !Array.isArray(info.allowedRoots) ? [] : info.allowedRoots;
      let permitted = false;
      for (let index = 0; index < roots.length; index += 1) {
        if (roots[index].path === value) permitted = true;
      }
      if (permitted !== true) return 'not-allowed';
      gate.browseBusy = true;
      const token = ++gate.browseToken;
      set({
        browse: {
          status: 'loading', root: value, rows: [], truncated: false,
          dropped: 0, reason: null, error: null,
        },
      });
      void (async (): Promise<void> => {
        let listing: LocalVersionsInfo | null = null;
        let failure: LocalUpdateError | null = null;
        try {
          listing = face.versions ? await face.versions(value) : null;
        } catch (error) {
          failure = previewErrorInfo(error, 'dir');
        }
        gate.browseBusy = false;
        // 关掉这一层 / 换了一个目录 / 页面卸载 → 这份迟到的列表直接丢掉。
        if (gate.disposed || token !== gate.browseToken) return;
        if (failure !== null || listing === null) {
          set({
            browse: {
              status: 'error', root: value, rows: [], truncated: false, dropped: 0,
              reason: null, error: failure === null ? { code: 'versions-protocol' } : failure,
            },
          });
          return;
        }
        set({
          browse: {
            status: 'ready', root: value,
            rows: listing.versions.slice(),
            truncated: listing.truncated === true,
            dropped: listing.dropped,
            reason: listing.reason,
            error: listing.reason === 'disabled' ? { code: 'disabled', origin: 'dir' } : null,
          },
        });
      })();
      return null;
    },
    useBrowseArchive(path: string): boolean {
      if (state.phase === 'installing' || state.phase === 'cancelling') return false;
      const browse = state.browse;
      if (browse.status !== 'ready') return false;
      // 只接受这一份已校验列表里的那一条 path；别的一律不回填（界面上也没有别的入口）。
      let chosen: string | null = null;
      for (let index = 0; index < browse.rows.length; index += 1) {
        const row = browse.rows[index];
        if (row.path === path && isStagedArchiveSpec(row.spec) && isHostAbsolutePath(row.path)) {
          chosen = row.path;
        }
      }
      if (chosen === null) return false;
      // 回填 = 只改输入框那串草稿。添加仍然只有「添加」按钮那一条路。
      gate.browseToken += 1;
      gate.browseBusy = false;
      set({ draft: chosen, subdialog: 'sources', browse: emptyBrowseState() });
      return true;
    },
    async installRelease(row: RepoReleaseRow): Promise<boolean> {
      if (gate.disposed || gate.busy || gate.runBusy || gate.moreBusy) return false;
      if (state.phase === 'installing' || state.phase === 'cancelling') return false;
      if (typeof face.releasePreview !== 'function') {
        set({ error: { code: 'releases-unavailable', origin: 'repo' } });
        return false;
      }
      const target = releaseInstallTarget(row);
      if (target === null || row === null) return false;
      // 安装信任闸（与既有链路同一条规则）：这一行必须来自一次显式「检查」，
      // 且它所属的那条仓库来源仍然在已保存列表里；否则点什么都不做。
      if (!sourceStillSaved(row.sourceValue)) return false;
      if (normalizeRepoSlug(row.sourceValue) !== target.repo) return false;
      gate.busy = true;
      const token = ++gate.previewToken;
      set({
        phase: 'checking', preview: null, error: null, result: null,
        logPath: null, note: null, selectedPath: null,
      });
      let preview: LocalUpdatePreview | null = null;
      let failure: LocalUpdateError | null = null;
      try {
        preview = await face.releasePreview(target.repo, target.tag);
      } catch (error) {
        failure = previewErrorInfo(error, 'repo');
      }
      gate.busy = false;
      if (gate.disposed || token !== gate.previewToken) return false;
      if (failure !== null || preview === null) {
        set({ phase: 'editing', error: failure === null ? { code: 'protocol', origin: 'repo' } : failure });
        return false;
      }
      // 客户端再核一遍：本包、严格 SemVer、staged 本机 spec、tag 与版本一致、repo/tag 回显一致。
      if (preview.name !== UPDATE_PACKAGE || !isSemver(preview.version)
        || !isStagedArchiveSpec(preview.spec)
        || preview.repoSource === undefined
        || preview.repoSource.repo !== target.repo || preview.repoSource.tag !== target.tag
        || preview.version !== releaseTagVersionOf(target.tag)) {
        set({ phase: 'editing', error: { code: 'protocol', origin: 'repo' }, preview: null });
        return false;
      }
      // 到这里才第一次有了「可以进安装 RPC 的那份 spec」。它只进确认层，安装仍要显式点「确认更新」。
      set({
        path: bareArchivePath(preview.spec), phase: 'confirm', preview,
        requestId: null, stage: null, result: null, logPath: null, note: null,
        error: null, selectedPath: null, rollback: null, subdialog: 'confirm',
      });
      return true;
    },
    canLoadMore(repo: string): boolean {
      if (gate.disposed || gate.busy || gate.runBusy || gate.moreBusy) return false;
      if (state.phase === 'installing' || state.phase === 'cancelling' || state.phase === 'unknown') return false;
      return repoListingCanLoadMore(findRepoListing(state.run, repo));
    },
    async loadMoreReleases(repo: string): Promise<boolean> {
      if (gate.disposed || gate.busy || gate.runBusy || gate.moreBusy) return false;
      if (state.phase === 'installing' || state.phase === 'cancelling' || state.phase === 'unknown') return false;
      if (typeof face.releases !== 'function') return false;
      const slug = normalizeRepoSlug(repo);
      if (slug === null) return false;
      // 只服务本轮检查里已经存在的那条仓库来源；没检查过就没有「下一页」可言。
      const current = findRepoListing(state.run, slug);
      if (current === null || !repoListingCanLoadMore(current)) return false;
      if (sourceStillSaved(slug) !== true) return false;
      const page = current.next as number;
      gate.moreBusy = true;
      const token = ++gate.moreToken;
      // 先标「在途」，但保留已读到的行 —— 老数据在新页落地之前继续可见（不做整表清空）。
      set({
        run: {
          ...state.run,
          listings: replaceRepoListing(state.run, { ...current, status: 'loading' as const }),
        },
      });
      let info: RemoteReleasesInfo | null = null;
      let failure: LocalUpdateError | null = null;
      try {
        info = await face.releases(slug, page);
      } catch (error) {
        failure = previewErrorInfo(error, 'repo');
      }
      gate.moreBusy = false;
      if (gate.disposed || token !== gate.moreToken) return false;
      const base = findRepoListing(state.run, slug);
      if (base === null) return false;
      if (failure !== null || info === null) {
        // 失败只落在这一条仓库来源上：已经读到的行原样留着，界面对外说「这一页没读到」。
        set({
          run: {
            ...state.run,
            listings: replaceRepoListing(state.run, {
              ...base, status: 'error', error: failure === null ? { code: 'releases-server', origin: 'repo' } : failure,
            }),
          },
        });
        return false;
      }
      const merged = mergeRepoListing(base, info);
      set({
        run: {
          ...state.run,
          listingTruncated: state.run.listingTruncated === true || merged.truncated === true,
          listings: replaceRepoListing(state.run, merged),
        },
      });
      return true;
    },
    canOpenPlugins(): boolean {
      return typeof face.canOpenPlugins === 'function' && face.canOpenPlugins();
    },
    openPlugins(): void {
      if (typeof face.openPlugins === 'function') face.openPlugins();
    },
  };
  return controller;
}

/**
 * 缓存键。0.2.8：粒度只存在于 total，所以只有 total 的键多一段 `|grain`；
 * month/week/day 三档与 0.2.7 逐字同形，切粒度不会污染它们的缓存。
 * 默认 month 也写进键里（total 的键自成一类），保证「同键 = 同一次请求语义」。
 */
function cacheKey(
  period: PeriodId,
  date: string | null,
  page: number | null,
  granularity?: GrainId | null,
): string {
  const base = period + '|' + (date === null ? 'live' : date) + '|' + (page === null ? 'latest' : String(page));
  return period === 'total' ? base + '|' + normalizeGrain(granularity) : base;
}

/**
 * 统计数据源。规则：
 * - 每个 period+page 一份缓存（0.2.8：total 再按粒度分格）；无缓存时 loading，有缓存时后台刷新（旧数据保持可见）；
 * - 任意新请求会中止旧请求；旧响应按序号丢弃（竞态防串台）；
 * - 切换周期会回到最新页（page=null，请求省略 page）；翻页只影响图表分页；
 *   0.2.8 切换 total 的粒度同样回到最新页；
 * - dispose 后所有在途请求中止、订阅清空、迟到响应一律忽略。
 */
function createSummarySource(options: SummarySourceOptions): SummarySource {
  const endpoint = options.endpoint;
  const getTz = options.getTz || resolveTimeZone;
  const doFetch: FetchLike = options.fetchImpl || defaultFetch;

  let disposed = false;
  let activePeriod: PeriodId = 'total';
  let activeDate: string | null = null;
  let activePage: number | null = null;
  // 0.2.8：total 的图粒度。会话内保留（不落 storage、不写 URL），切走再切回不重置。
  let activeGrain: GrainId = DEFAULT_GRAIN;
  let sequence = 0;
  const states = new Map<string, SummaryView>();
  const controllers = new Map<string, { controller: AbortLike | null; seq: number }>();
  const listeners = new Set<() => void>();
  const activeKey = () => cacheKey(activePeriod, activeDate, activePage, activeGrain);
  let snapshot: SummarySnapshot = {
    period: activePeriod,
    page: activePage,
    date: activeDate,
    granularity: activeGrain,
    view: { kind: 'idle' },
  };

  function rebuild(): void {
    const view = states.get(activeKey());
    snapshot = {
      period: activePeriod,
      page: activePage,
      date: activeDate,
      granularity: activeGrain,
      view: view || { kind: 'idle' },
    };
  }
  function notify(): void {
    for (const listener of Array.from(listeners)) {
      try {
        listener();
      } catch {
        /* 单个订阅者异常不拖垮其它订阅者。 */
      }
    }
  }
  function publish(): void {
    rebuild();
    notify();
  }

  function start(
    period: PeriodId,
    date: string | null,
    page: number | null,
    force: boolean,
    grain?: GrainId,
  ): void {
    if (disposed) return;
    const key = cacheKey(period, date, page, grain);
    const existing = controllers.get(key);
    if (existing) {
      if (!force) return;
      if (existing.controller) existing.controller.abort();
      controllers.delete(key);
    }
    // 同一数据源只保留一笔在途请求；跨 period/page 的旧响应按 seq 丢弃。
    for (const [otherKey, entry] of Array.from(controllers.entries())) {
      if (entry.controller) entry.controller.abort();
      controllers.delete(otherKey);
    }
    const seq = ++sequence;
    const controller: AbortLike | null = typeof AbortController === 'function' ? new AbortController() : null;
    controllers.set(key, { controller, seq });
    const previous = states.get(key);
    if (previous && previous.kind === 'ready') {
      states.set(key, { kind: 'ready', data: previous.data, at: previous.at, refreshing: true });
    } else {
      states.set(key, { kind: 'loading' });
    }
    if (key === activeKey()) publish();

    // 0.2.8：granularity 只随 total 出发；buildSummaryUrl 内部同样按 period 把关，
    // 所以 month/week/day 三档的 URL 与 0.2.7 逐字一致。
    const url = buildSummaryUrl(endpoint, period, getTz(), page, date, grain);
    let pending: Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
    try {
      pending = doFetch(url, controller ? { signal: controller.signal } : undefined);
    } catch (error) {
      pending = Promise.reject(error);
    }
    pending
      .then((res) => {
        if (!res || typeof res.ok !== 'boolean') throw taggedError('protocol', 'response is not a Response');
        if (!res.ok) throw httpError(res.status);
        return res.text();
      })
      .then((text) => {
        let raw: unknown;
        try {
          raw = JSON.parse(text);
        } catch {
          throw taggedError('parse', 'invalid JSON');
        }
        try {
          return normalizeSummary(raw, period);
        } catch (error) {
          throw taggedError('protocol', error instanceof Error ? error.message : String(error));
        }
      })
      .then((data) => {
        if (disposed || seq !== sequence) return;
        controllers.delete(key);
        states.set(key, { kind: 'ready', data, at: Date.now() });
        if (key === activeKey()) publish();
        else notify();
      })
      .catch((error) => {
        if (disposed || seq !== sequence) return;
        controllers.delete(key);
        if (controller && controller.signal.aborted) return;
        const info = errorInfo(error);
        const current = states.get(key);
        if (current && current.kind === 'ready') {
          states.set(key, { kind: 'ready', data: current.data, at: current.at, refreshing: false });
        } else {
          states.set(key, { kind: 'error', problem: info.problem, status: info.status, message: info.message });
        }
        if (key === activeKey()) publish();
        else notify();
      });
  }

  function ensureLoaded(): void {
    if (disposed) return;
    const key = activeKey();
    if (controllers.has(key)) return;
    const view = states.get(key);
    if (!view || view.kind === 'idle' || view.kind === 'error' || view.kind === 'ready') {
      start(activePeriod, activeDate, activePage, false, activeGrain);
    }
  }

  rebuild();

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void): () => void {
      if (disposed) return () => undefined;
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getPeriod: () => activePeriod,
    getPage: () => activePage,
    getDate: () => activeDate,
    getGranularity: () => activeGrain,
    ensureLoaded,
    setPeriod(period: PeriodId): void {
      if (disposed || !PERIOD_SET[period] || period === activePeriod) return;
      activePeriod = period;
      // total/month 没有历史面；回到 day/week 时从实时窗口开始。
      if (period !== 'day' && period !== 'week') activeDate = null;
      activePage = null; // 切周期回最新页
      publish();
      ensureLoaded();
    },
    setPage(page: number | null): void {
      if (disposed) return;
      if (page !== null && (!Number.isFinite(page) || page < 1)) return;
      const target = page === null ? null : Math.floor(page);
      if (target === activePage) return;
      activePage = target;
      publish();
      ensureLoaded();
    },
    setDate(date: string | null): void {
      if (disposed) return;
      let target: string | null = null;
      if (date !== null) {
        const civil = parseCivilDate(date);
        if (civil === null) return;
        target = formatCivilDate(civil);
      }
      // 历史面只存在于 day/week；在 total/month 上不允许静默改窗口。
      if (target !== null && activePeriod !== 'day' && activePeriod !== 'week') return;
      // 与 Host 一致：未来日期不进入请求队列；UI 另有今天上限。
      if (target !== null && target > todayCivilDate(getTz())) return;
      if (target === activeDate) return;
      activeDate = target;
      activePage = null; // 换锚点回最新页
      publish();
      ensureLoaded();
    },
    refresh(): void {
      start(activePeriod, activeDate, activePage, true, activeGrain);
    },
    /**
     * 0.2.8：切 total 的图粒度。规则与「切周期 / 换历史锚点」一致：
     * 回到最新页（请求省略 page），缓存键换格，在途请求中止、旧响应按序号丢弃。
     * 非 total 的粒度是固定的（Host 对 day|week|month 带 granularity 直接 400），
     * 所以那里只记录偏好、不动页码、不发请求。
     */
    setGranularity(grain: GrainId): void {
      if (disposed) return;
      if (typeof grain !== 'string' || !GRAIN_SET[grain]) return;
      const target = grain as GrainId;
      if (target === activeGrain) return;
      activeGrain = target;
      if (activePeriod === 'total') activePage = null; // 切粒度回最新页
      publish();
      ensureLoaded();
    },
    dispose(): void {
      disposed = true;
      sequence += 1;
      for (const entry of controllers.values()) {
        if (entry.controller) entry.controller.abort();
      }
      controllers.clear();
      listeners.clear();
      states.clear();
      rebuild();
    },
  };
}

/* ------------------------------------------------------------------ *
 * 样式：apply 时注入一次，幂等；data-plugin 标记交由模块系统回收
 * ------------------------------------------------------------------ */

const STYLE_TEXT = [
  /* 外层壳（v0.2.5）。DOM 事实（核对 DSH 0.2.2-rc.3 源码，见 README/docs 说明）：
   *   @deepseek-ai/dsh-client-ui-layout/src/client/AppFrame.module.css
   *     .frame     { display:grid; grid-template-rows:minmax(0,1fr) auto; height:100%; overflow:hidden }
   *     .centerCol { display:flex; flex-direction:column; overflow:hidden; min-width:0 }
   *     .mainPanel { display:flex; flex-direction:column; flex:1; min-width:0; min-height:0 }
   *   @deepseek-ai/dsh-client-ui-renderer/src/client/scoped-slots.tsx
   *     renderSlot('main') 渲染 <div data-slot="main" style="display:contents">，
   *     成功路径下 SlotErrorBoundary 直接返回 children —— 都不生成盒子。
   * 所以 .dshmu-shell 就是 .mainPanel 里唯一的 flex item：必须 flex:1 + min-height:0
   * 并自己 overflow-y:auto。0.2.4 的 .dshmu-page 按内容高度撑破面板，被 overflow:hidden
   * 的 .centerCol 裁掉底部；它同时带 max-width，在 column flex 容器里贴着 cross-start，
   * 于是宽面板下整列偏左。居中和滚动分别交给壳/内容列，做法与 DSH 自己的
   * PluginManagerPage（.page + .pageBody）、TaskManagerPage（.pageScroll + .pageContent）一致。 */
  '.dshmu-shell{box-sizing:border-box;flex:1 1 auto;width:100%;min-height:0;overflow-x:hidden;overflow-y:auto;scrollbar-gutter:stable;overscroll-behavior:contain;container-type:inline-size;container-name:dshmu;}',
  /* 内容列：在主面板的滚动视口内居中，读取宽度上限 960px（对齐 DSH 同槽位页面）。 */
  '.dshmu-page{box-sizing:border-box;width:100%;max-width:960px;margin:0 auto;color:var(--dsw-alias-label-primary,#1f2329);font-size:14px;line-height:1.5;padding:20px 24px 28px;}',
  '.dshmu-header{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;justify-content:space-between;margin-bottom:14px;}',
  '.dshmu-title{margin:0;font-size:18px;font-weight:600;}',
  '.dshmu-subtitle{margin:2px 0 0;color:var(--dsw-alias-label-secondary,#5c6166);font-size:13px;}',
  '.dshmu-meta{display:flex;align-items:center;gap:10px;color:var(--dsw-alias-label-caption,#8a9099);font-size:12px;flex-wrap:wrap;}',
  '.dshmu-updated{white-space:nowrap;}',
  '.dshmu-update-panel{margin:0 0 14px;padding:12px 14px;border:1px solid var(--dsw-alias-border-l2,#d0d3d9);border-radius:var(--dsw-radius-md,10px);background:var(--dsw-alias-bg-layer-1,transparent);}',
  '.dshmu-update-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;}',
  '.dshmu-update-title{margin:0;font-size:14px;font-weight:600;}',
  '.dshmu-update-close{border:0;background:transparent;color:inherit;font:inherit;font-size:18px;line-height:1;padding:2px 6px;border-radius:var(--dsw-radius-sm,6px);cursor:pointer;}',
  '.dshmu-update-close:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));}',
  '.dshmu-update-close:disabled{opacity:.55;cursor:default;}',
  '.dshmu-update-close:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,currentColor);outline-offset:1px;}',
  '.dshmu-update-hint{margin:0 0 8px;color:var(--dsw-alias-label-secondary,#5c6166);font-size:12px;}',
  '.dshmu-update-label{display:block;margin-bottom:4px;color:var(--dsw-alias-label-secondary,#5c6166);font-size:12px;}',
  '.dshmu-update-path{display:block;width:100%;box-sizing:border-box;font:inherit;font-size:13px;padding:5px 9px;border:1px solid var(--dsw-alias-border-l2,#d0d3d9);border-radius:var(--dsw-radius-sm,6px);background:transparent;color:inherit;}',
  '.dshmu-update-path:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,currentColor);outline-offset:1px;}',
  /* 0.2.6：新版检查的两处轻量提示。页眉徽章极小、不抢行；面板区块排在路径输入框之后。 */
  // 0.2.11：.dshmu-update-latest* 一族随 latest 通道删除（不再有第二处检查入口）。
  '.dshmu-update-empty{margin:6px 0 0;font-size:13px;color:var(--dsw-alias-label-secondary,#5c6166);}',
  /* 0.2.7：真弹窗（官方 shell.overlay 槽）+ 本机版本列表 + 折叠的路径设置。
   * 弹窗在 position:fixed 的覆盖层里，超高内容用简写 overflow:auto 兜住；
   * 尺寸一律用百分比（不用 vh/vw：0.2.5 的「无视口单位」不变量继续成立），
   * 页面的竖向滚动容器仍然只有 .dshmu-shell 一个（overflow-y:auto 只出现一次）。 */
  '.dshmu-dialog-backdrop{position:fixed;inset:0;z-index:60;box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(15,18,25,.44);}',
  '.dshmu-dialog{box-sizing:border-box;width:100%;max-width:760px;max-height:100%;overflow:auto;display:flex;flex-direction:column;gap:10px;padding:16px 18px;border:1px solid var(--dsw-alias-border-l2,#d0d3d9);border-radius:var(--dsw-radius-lg,14px);background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#1f2329);box-shadow:0 14px 34px rgba(0,0,0,.26);outline:none;}',
  '.dshmu-dialog:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,currentColor);outline-offset:2px;}',
  '.dshmu-dialog .dshmu-update-head{margin-bottom:0;}',
  '.dshmu-dialog .dshmu-update-panel{display:flex;flex-direction:column;gap:2px;margin:0;padding:10px 0 0;border:0;border-top:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.18));border-radius:0;background:transparent;}',
  '.dshmu-update-versions-block{display:flex;flex-direction:column;gap:6px;}',
  '.dshmu-update-versions-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;}',
  '.dshmu-update-versions-title{margin:0;font-size:13px;font-weight:600;}',
  '.dshmu-source-kind{flex:none;font-size:11px;color:var(--dsw-alias-label-caption,#8a9099);border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.18));border-radius:var(--dsw-radius-sm,6px);padding:1px 6px;}',
  '.dshmu-update-current-version{margin:0;font-size:12px;color:var(--dsw-alias-label-caption,#8a9099);font-variant-numeric:tabular-nums;}',
  '.dshmu-update-versions-detail{margin:0;font-size:12px;color:var(--dsw-alias-label-danger,#b3261e);}',
  '.dshmu-update-versions{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums;}',
  '.dshmu-update-versions th{text-align:left;font-weight:500;font-size:12px;color:var(--dsw-alias-label-secondary,#5c6166);padding:6px 8px;border-bottom:1px solid var(--dsw-alias-border-l3,#b6bac1);white-space:nowrap;}',
  '.dshmu-update-versions td{padding:6px 8px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.18));vertical-align:top;}',
  '.dshmu-update-versions tbody tr:last-child td{border-bottom:none;}',
  '.dshmu-update-version-row.is-selected td{background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.08));}',
  '.dshmu-update-version{font-weight:600;white-space:nowrap;}',
  '.dshmu-update-flag{white-space:nowrap;color:var(--dsw-alias-label-secondary,#5c6166);}',
  '.dshmu-update-flag[data-dshmu-status="newer"]{color:var(--dsw-alias-label-success,#1a7f37);}',
  '.dshmu-update-flag[data-dshmu-status="current"]{color:var(--dsw-alias-label-primary,#1f2329);}',
  '.dshmu-update-flag[data-dshmu-status="older"]{color:var(--dsw-alias-label-caption,#8a9099);}',
  '.dshmu-update-file{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;color:var(--dsw-alias-label-caption,#8a9099);word-break:break-all;}',
  '.dshmu-update-versions th.dshmu-update-action,.dshmu-update-versions td.dshmu-update-action{text-align:right;white-space:nowrap;width:1%;}',
  '.dshmu-update-rollback{display:flex;flex-direction:column;gap:4px;padding:10px 12px;border:1px dashed var(--dsw-alias-border-l3,#b6bac1);border-radius:var(--dsw-radius-md,10px);}',
  '.dshmu-update-rollback-title{margin:0;font-size:13px;font-weight:600;}',
  '.dshmu-update-rollback-body{margin:0;font-size:12px;color:var(--dsw-alias-label-secondary,#5c6166);}',
  '.dshmu-update-rollback-target{margin:0;font-size:12px;}',
  '.dshmu-update-rollback-dismiss{align-self:flex-start;}',
  '.dshmu-update-status,.dshmu-update-success,.dshmu-update-note,.dshmu-update-error,.dshmu-update-log{margin:8px 0 0;font-size:13px;}',
  '.dshmu-update-success{color:var(--dsw-alias-label-success,#1a7f37);}',
  '.dshmu-update-error{color:var(--dsw-alias-label-danger,#b3261e);}',
  '.dshmu-update-note{color:var(--dsw-alias-label-secondary,#5c6166);font-size:12px;}',
  '.dshmu-update-log{color:var(--dsw-alias-label-caption,#8a9099);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;word-break:break-all;}',
  '.dshmu-update-preview{margin-top:8px;}',
  '.dshmu-update-confirm-title{margin:0 0 6px;font-size:13px;font-weight:600;}',
  '.dshmu-update-preview dl{display:grid;grid-template-columns:auto 1fr;gap:4px 10px;margin:0;font-size:13px;}',
  '.dshmu-update-preview dt{color:var(--dsw-alias-label-secondary,#5c6166);}',
  '.dshmu-update-preview dd{margin:0;word-break:break-all;}',
  '.dshmu-update-spec{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;}',
  '.dshmu-update-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;}',
  /* 0.2.10：弹窗页脚（右侧相邻两按钮）+ 独立子弹窗层 + 来源管理列表。
   * 子弹窗仍然只用 overflow:auto 简写与百分比尺寸：0.2.5 的「.dshmu-shell 是页面唯一
   * 竖向滚动容器、无视口单位」两条不变量继续成立（这里没有第二个 overflow-y:auto）。 */
  '.dshmu-update-footer{display:flex;gap:8px;justify-content:flex-end;align-items:center;flex-wrap:wrap;border-top:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.18));padding-top:10px;margin-top:10px;}',
  '.dshmu-update-sources,.dshmu-update-run{flex:none;}',
  '.dshmu-update-run:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,currentColor);outline-offset:1px;}',
  '.dshmu-update-run-block{display:flex;flex-direction:column;gap:2px;margin-top:8px;}',
  '.dshmu-dialog-layer{display:contents;}',
  '.dshmu-subdialog-backdrop{position:fixed;inset:0;z-index:70;box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(15,18,25,.34);}',
  '.dshmu-subdialog{max-width:600px;gap:8px;padding:14px 16px;}',
  '.dshmu-update-run-progress,.dshmu-update-run-summary,.dshmu-update-run-merged,.dshmu-update-run-note,.dshmu-update-run-failure{margin:6px 0 0;font-size:12px;}',
  '.dshmu-update-run-summary{font-size:13px;color:var(--dsw-alias-label-primary,#1f2329);}',
  '.dshmu-update-run-note{color:var(--dsw-alias-label-caption,#8a9099);}',
  '.dshmu-update-run-failure{color:var(--dsw-alias-label-danger,#b3261e);word-break:break-word;}',
  '.dshmu-update-run-failure::before{content:"· ";}',
  '.dshmu-source-manager{max-width:640px;}',
  '.dshmu-source-add{display:flex;gap:6px;align-items:flex-end;flex-wrap:wrap;}',
  '.dshmu-source-add>.dshmu-update-label{flex:0 0 100%;margin-bottom:0;}',
  '.dshmu-source-input{flex:1 1 240px;min-width:0;}',
  '.dshmu-source-add-btn{flex:none;}',
  '.dshmu-source-hint{margin:0;font-size:12px;color:var(--dsw-alias-label-caption,#8a9099);}',
  '.dshmu-source-list{list-style:none;margin:6px 0 0;padding:0;display:flex;flex-direction:column;gap:4px;max-height:44%;overflow:auto;}',
  '.dshmu-source-row{display:flex;gap:8px;align-items:center;justify-content:space-between;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.18));border-radius:var(--dsw-radius-sm,6px);padding:4px 8px;}',
  '.dshmu-source-value{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;color:var(--dsw-alias-label-secondary,#5c6166);word-break:break-all;flex:1 1 auto;}',
  '.dshmu-source-edit-input{flex:1 1 auto;min-width:0;}',
  '.dshmu-suggest-origin{flex:none;font-size:11px;color:var(--dsw-alias-label-caption,#8a9099);}',
  // 0.2.13：来源管理里那组内联「允许目录」清单已删除（.dshmu-source-suggest/-suggest-list/
  // -suggest-row 三条规则随之去掉）；目录改在「本地浏览」这一层按需列出，origin 标签沿用上一行。
  '.dshmu-subdialog-backdrop[data-dshmu-subdialog-layer="browse"]{z-index:80;}',
  '.dshmu-source-browse{max-width:620px;}',
  '.dshmu-browse-roots{list-style:none;margin:6px 0 0;padding:0;display:flex;flex-direction:column;gap:4px;max-height:38%;overflow:auto;}',
  '.dshmu-browse-row{display:flex;gap:8px;align-items:center;justify-content:space-between;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.18));border-radius:var(--dsw-radius-sm,6px);padding:4px 8px;}',
  '.dshmu-browse-row[data-dshmu-browse-active="true"]{border-style:solid;border-color:var(--dsw-alias-border-brand,#4c8bf5);}',
  '.dshmu-browse-list,.dshmu-browse-choose{flex:none;}',
  '.dshmu-browse-target{margin:8px 0 0;font-size:12px;color:var(--dsw-alias-label-secondary,#5c6166);word-break:break-all;}',
  '.dshmu-browse-files{list-style:none;margin:4px 0 0;padding:0;display:flex;flex-direction:column;gap:4px;max-height:38%;overflow:auto;}',
  '.dshmu-browse-file{display:flex;gap:8px;align-items:center;justify-content:space-between;border:1px dashed var(--dsw-alias-border-l1,rgba(127,127,127,.18));border-radius:var(--dsw-radius-sm,6px);padding:4px 8px;}',
  '.dshmu-browse-file-name{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;color:var(--dsw-alias-label-secondary,#5c6166);word-break:break-all;flex:1 1 auto;}',
  '.dshmu-browse-fillnote{margin:4px 0 0;}',
  // 0.2.13：仓库列表行的软标签与「不可安装」那格（表格四列本身一字未改）。
  '.dshmu-release-soft{font-size:11px;color:var(--dsw-alias-label-caption,#8a9099);}',
  '.dshmu-release-blocked{font-size:12px;color:var(--dsw-alias-label-danger,#b3261e);}',
  '.dshmu-release-reasons{display:block;font-size:11px;line-height:1.45;color:var(--dsw-alias-label-caption,#8a9099);white-space:normal;}',
  '.dshmu-update-versions td.dshmu-update-action--text{white-space:normal;text-align:right;width:auto;max-width:38ch;}',
  '.dshmu-release-more{display:flex;flex-direction:column;gap:4px;margin-top:8px;padding:6px 8px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.18));border-radius:var(--dsw-radius-sm,6px);}',
  '.dshmu-release-load-more{align-self:flex-start;}',
  '.dshmu-update-repo,.dshmu-update-digest{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;word-break:break-all;}',
  '.dshmu-source-delete{flex:none;color:var(--dsw-alias-label-danger,#b3261e);}',
  '.dshmu-source-empty{margin:6px 0 0;}',
  '.dshmu-update-rollback-step{margin:0;font-size:12px;color:var(--dsw-alias-label-secondary,#5c6166);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;word-break:break-all;}',
  '.dshmu-refresh,.dshmu-tab{font:inherit;}',
  '.dshmu-refresh{border:1px solid var(--dsw-alias-border-l2,#d0d3d9);background:transparent;color:inherit;border-radius:var(--dsw-radius-sm,6px);padding:4px 12px;font-size:13px;cursor:pointer;}',
  '.dshmu-refresh:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));}',
  '.dshmu-refresh:disabled{opacity:.55;cursor:default;}',
  '.dshmu-refresh:focus-visible,.dshmu-tab:focus-visible,.dshmu-legend-item:focus-visible,.dshmu-page-btn:focus-visible,.dshmu-grain-btn:focus-visible,.dshmu-history-date:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,currentColor);outline-offset:1px;}',
  '.dshmu-tabs{display:flex;gap:6px;margin-bottom:14px;flex-wrap:wrap;align-items:center;}',
  '.dshmu-chart-pager--history{gap:6px;}',
  '.dshmu-chart-pages{display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;}',
  '.dshmu-history-date{margin-left:auto;font:inherit;font-size:12px;padding:2px 6px;border:1px solid var(--dsw-alias-border-l2,#d0d3d9);border-radius:var(--dsw-radius-sm,6px);background:transparent;color:inherit;font-variant-numeric:tabular-nums;}',
  '.dshmu-history-date:disabled{opacity:.55;}',
  '.dshmu-tab{border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary,#5c6166);padding:4px 14px;border-radius:999px;cursor:pointer;font-size:13px;}',
  '.dshmu-tab:hover:not(.is-active){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,#1f2329);}',
  '.dshmu-tab.is-active{background:var(--dsw-alias-button-primary-fill,#4148d4);color:var(--dsw-alias-label-primary-foreground,#fff);}',
  '.dshmu-chart{margin:0 0 14px;padding:14px 16px 12px;border:1px solid var(--dsw-alias-border-l2,#d0d3d9);border-radius:var(--dsw-radius-md,10px);background:var(--dsw-alias-bg-layer-1,transparent);}',
  '.dshmu-chart-head{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:baseline;justify-content:space-between;}',
  '.dshmu-chart-title{margin:0;font-size:14px;font-weight:600;}',
  '.dshmu-chart-unit{margin-left:6px;color:var(--dsw-alias-label-caption,#8a9099);font-size:12px;font-weight:400;}',
  '.dshmu-chart-summary{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;color:var(--dsw-alias-label-secondary,#5c6166);font-size:12px;font-variant-numeric:tabular-nums;}',
  '.dshmu-chart-total{color:var(--dsw-alias-label-primary,#1f2329);font-size:14px;font-weight:600;}',
  '.dshmu-legend{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 4px;}',
  '.dshmu-legend-item{display:inline-flex;align-items:center;gap:6px;border:1px solid transparent;border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary,#5c6166);padding:2px 8px;font:inherit;font-size:12px;cursor:pointer;max-width:100%;}',
  '.dshmu-legend-item:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));}',
  '.dshmu-legend-item[aria-pressed="false"]{opacity:.45;text-decoration:line-through;}',
  '.dshmu-legend-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:220px;}',
  '.dshmu-swatch{flex:none;width:10px;height:10px;border-radius:2px;background:currentColor;}',
  '.dshmu-chart-frame{width:100%;min-width:0;overflow:hidden;position:relative;}',
  '.dshmu-chart-svg{display:block;width:100%;height:240px;font-variant-numeric:tabular-nums;}',
  '.dshmu-axis-label{fill:var(--dsw-alias-label-caption,#8a9099);font-size:10px;}',
  '.dshmu-grid-line{stroke:var(--dsw-alias-border-l1,rgba(127,127,127,.18));stroke-width:1;}',
  '.dshmu-axis-line{stroke:var(--dsw-alias-border-l3,#b6bac1);stroke-width:1;}',
  '.dshmu-series-line{fill:none;stroke-width:2;stroke-linejoin:round;stroke-linecap:round;}',
  /* 0.2.16：总量线就是普通线。0.2.13 那句「加粗一档，好压过 12 色板」连同 stroke-width:2.5
     一起删掉 —— 线宽、端点、拐角、颜色来源全部继承上面那条 .dshmu-series-line，
     颜色由 JS 走普通色板（totalSeriesColor），不再是主题中性色。
     这里只保留 pointer-events:none：0.2.15 起命中一律走总量点自己的热区，这条**交互**口径不变，
     而模型线本身也不接事件（就近裁决在 svg 层做），两侧行为因此仍然一致。
     顺序也不再有意义：这条规则后面没有任何需要靠层减压过它的视觉声明了。 */
  '.dshmu-total-line{pointer-events:none;}',
  /* 0.2.16：这里原来还有一条 .dshmu-legend-total .dshmu-legend-label{font-weight:600}
     （让总量那条图例比普通项更粗），已随特化一起删除 —— 图例项一律同字重、同填色，
     外观只由 .dshmu-legend-item / .dshmu-legend-label 这两条通用规则决定。
     .dshmu-legend-total 仍挂在 DOM 上，但只是个身份类，不再被样式表引用。 */
  '.dshmu-total-note{margin:-2px 0 4px;color:var(--dsw-alias-label-tertiary,#9aa0a8);font-size:12px;font-variant-numeric:tabular-nums;}',
  '.dshmu-hidden-hint{margin:0 0 2px;color:var(--dsw-alias-label-caption,#8a9099);font-size:12px;}',
  '.dshmu-point{stroke:var(--dsw-alias-bg-layer-1,#fff);stroke-width:1.5;pointer-events:none;}',
  '.dshmu-point-halo{fill:none;pointer-events:none;}',
  '.dshmu-hit{fill:transparent;stroke:none;pointer-events:all;cursor:pointer;}',
  '.dshmu-point-node{outline:none;cursor:pointer;}',
  '.dshmu-point-node:focus-visible .dshmu-point-halo{opacity:1;}',
  '.dshmu-point-node.is-hover .dshmu-point,.dshmu-point-node.is-pinned .dshmu-point{stroke-width:2.5;}',
  '.dshmu-point-node:focus-visible .dshmu-point{stroke-width:2.5;}',
  /* 0.2.16：0.2.15 那条 .dshmu-total-point{fill:none;stroke:…;stroke-width:1.5}（空心环，
     比普通点大 1.5、描边走主题中性色）整条删除。总量点现在由上面这三条**通用**规则管到底：
     .dshmu-point 的描边/宽度、以及 hover / pinned / focus-visible 的加粗，一套都不少、一套也不多。
     `dshmu-total-point` 这个类名仍然渲染在 DOM 上，但它不再出现在样式表里 —— 纯身份 + 选择器钩子。
     代价是同点精确重叠时，后追加的总量实心点会盖住模型点（0.2.15 靠空心环避开的那件事）；
     命中与 Tab 顺序仍然各自独立，普通点不会被吞。 */
  '.dshmu-chart-tooltip{box-sizing:border-box;width:100%;height:100%;padding:7px 9px;border:1px solid var(--dsw-alias-border-l2,#d0d3d9);border-radius:var(--dsw-radius-sm,6px);background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#1f2329);box-shadow:0 2px 8px rgba(0,0,0,.14);font-size:11px;line-height:1.35;pointer-events:none;overflow:hidden;}',
  '.dshmu-tooltip-series{display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
  '.dshmu-tooltip-time{display:block;color:var(--dsw-alias-label-caption,#8a9099);font-size:10px;}',
  '.dshmu-tooltip-value{display:block;font-variant-numeric:tabular-nums;font-weight:600;white-space:nowrap;}',
  /* 0.2.15：总量点提示里那句「该桶含未知上报，数值只是下界」，与图例下方那条
     chart.totalPartial 用同一档灰色，不抢数值本身的视觉权重。 */
  '.dshmu-tooltip-note{display:block;color:var(--dsw-alias-label-tertiary,#9aa0a8);font-size:10px;}',
  '.dshmu-tooltip-foreign{overflow:visible;pointer-events:none;}',
  '.dshmu-chart-empty{display:flex;align-items:center;justify-content:center;min-height:240px;color:var(--dsw-alias-label-secondary,#5c6166);font-size:13px;}',
  '.dshmu-chart-pager{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px;color:var(--dsw-alias-label-caption,#8a9099);font-size:12px;}',
  '.dshmu-page-btn{border:1px solid var(--dsw-alias-border-l2,#d0d3d9);background:transparent;color:inherit;border-radius:var(--dsw-radius-sm,6px);padding:2px 10px;font:inherit;font-size:12px;cursor:pointer;}',
  '.dshmu-page-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));}',
  '.dshmu-page-btn:disabled{opacity:.45;cursor:default;}',
  /* 0.2.8：total 的图表粒度开关。与翻页同一行、同样的按钮外形，选中态复用标签页的主填充色，aria-pressed 已经是权威状态。 */
  '.dshmu-chart-pager--grain{gap:10px;}',
  '.dshmu-chart-grain{display:inline-flex;align-items:center;gap:4px;flex:none;}',
  '.dshmu-grain-btn{border:1px solid var(--dsw-alias-border-l2,#d0d3d9);background:transparent;color:var(--dsw-alias-label-secondary,#5c6166);border-radius:999px;padding:2px 10px;font:inherit;font-size:12px;cursor:pointer;}',
  '.dshmu-grain-btn:hover:not(:disabled):not(.is-active){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,#1f2329);}',
  '.dshmu-grain-btn.is-active{background:var(--dsw-alias-button-primary-fill,#4148d4);border-color:transparent;color:var(--dsw-alias-label-primary-foreground,#fff);}',
  '.dshmu-grain-btn:disabled{opacity:.45;cursor:default;}',
  '.dshmu-page-info{white-space:nowrap;}',
  '.dshmu-chart-note{color:var(--dsw-alias-label-caption,#8a9099);}',
  '.dshmu-scroll{overflow-x:auto;border:1px solid var(--dsw-alias-border-l2,#d0d3d9);border-radius:var(--dsw-radius-md,10px);background:var(--dsw-alias-bg-layer-1,transparent);}',
  '.dshmu-table{width:100%;border-collapse:collapse;min-width:660px;font-variant-numeric:tabular-nums;}',
  '.dshmu-table th{text-align:left;font-weight:500;font-size:12px;color:var(--dsw-alias-label-secondary,#5c6166);padding:10px 14px;border-bottom:1px solid var(--dsw-alias-border-l3,#b6bac1);white-space:nowrap;}',
  '.dshmu-table th.dshmu-num{text-align:right;}',
  '.dshmu-table td{padding:9px 14px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.18));font-size:13px;white-space:nowrap;}',
  '.dshmu-table tbody tr:hover td{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08));}',
  '.dshmu-table tbody tr:last-child td{border-bottom:none;}',
  '.dshmu-num{text-align:right;}',
  '.dshmu-model{color:var(--dsw-alias-label-secondary,#5c6166);max-width:280px;overflow:hidden;text-overflow:ellipsis;}',
  '.dshmu-unknown{color:var(--dsw-alias-label-tertiary,#9aa0a8);font-size:12px;}',
  '.dshmu-part{color:var(--dsw-alias-label-tertiary,#9aa0a8);font-size:12px;margin-left:6px;}',
  '.dshmu-total td{border-bottom:none;border-top:1px solid var(--dsw-alias-border-l3,#b6bac1);font-weight:600;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.06));}',
  '.dshmu-total td:first-child{border-top-left-radius:var(--dsw-radius-sm,6px);}',
  '.dshmu-loading,.dshmu-empty{padding:36px 16px;text-align:center;color:var(--dsw-alias-label-secondary,#5c6166);}',
  '.dshmu-empty .dshmu-muted{margin:6px 0 0;font-size:12px;color:var(--dsw-alias-label-caption,#8a9099);}',
  '.dshmu-spinner{display:inline-block;width:14px;height:14px;border:2px solid var(--dsw-alias-border-l2,#d0d3d9);border-top-color:transparent;border-radius:50%;animation:dshmu-spin 1s linear infinite;margin-right:8px;vertical-align:-2px;}',
  '@keyframes dshmu-spin{to{transform:rotate(360deg);}}',
  '@media (prefers-reduced-motion: reduce){.dshmu-spinner{animation:none;}}',
  '.dshmu-error{padding:20px;border:1px solid var(--dsw-alias-label-error,#d4494f);border-radius:var(--dsw-radius-md,10px);}',
  '.dshmu-error-title{font-weight:600;color:var(--dsw-alias-label-error,#d4494f);}',
  '.dshmu-error-detail{margin:4px 0 12px;color:var(--dsw-alias-label-secondary,#5c6166);font-size:13px;}',
  '.dshmu-footnote{margin:12px 0 0;color:var(--dsw-alias-label-caption,#8a9099);font-size:12px;}',
  /* 窄栏适配以「主面板实际宽度」为准：.dshmu-shell 声明了 container-type:inline-size，
   * 所以 @container 量到的是面板内容宽度（侧边栏收起/展开、右栏开合都会改变它）。
   * @media 那条只作为不支持容器查询的浏览器的兜底，两者声明完全相同、可同时命中。 */
  '@media (max-width: 640px){.dshmu-page{padding:14px 12px 20px;}.dshmu-model{max-width:160px;}.dshmu-chart{padding:12px 10px 10px;}.dshmu-legend-label{max-width:140px;}.dshmu-chart-pager--history .dshmu-history-date{margin-left:0;}}',
  '@container dshmu (max-width: 640px){.dshmu-page{padding:14px 12px 20px;}.dshmu-model{max-width:160px;}.dshmu-chart{padding:12px 10px 10px;}.dshmu-legend-label{max-width:140px;}.dshmu-chart-pager--history .dshmu-history-date{margin-left:0;}}',
].join('\n');

interface StyleElement {
  id: string;
  setAttribute?(name: string, value: string): void;
  remove?(): void;
}

/** 注入页面样式；幂等（按 id 判重），返回本次新建的元素或 null。 */
function injectStylesOnce(): StyleElement | null {
  const doc = typeof document !== 'undefined' ? document : null;
  if (!doc || typeof doc.createElement !== 'function') return null;
  const existing = typeof doc.getElementById === 'function' ? doc.getElementById(STYLE_ID) : null;
  if (existing) return null;
  const el = doc.createElement('style') as StyleElement & { textContent?: string };
  el.id = STYLE_ID;
  if (typeof el.setAttribute === 'function') {
    el.setAttribute('data-plugin', PLUGIN_TAG);
    el.setAttribute('data-plugin-css', 'dsh-model-usage.css');
  }
  el.textContent = STYLE_TEXT;
  const parent = doc.head || doc.documentElement;
  if (parent && typeof parent.appendChild === 'function') parent.appendChild(el);
  else if (typeof doc.appendChild === 'function') doc.appendChild(el);
  return el;
}

/* ------------------------------------------------------------------ *
 * 组件
 * ------------------------------------------------------------------ */

interface PanelIconProps {
  size?: number;
  active?: boolean;
}

/** 侧边栏「用量统计」入口图标：递增柱状统计图。 */
function ModelUsagePanelIcon(props?: PanelIconProps) {
  const size = props && typeof props.size === 'number' ? props.size : 18;
  return createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      'aria-hidden': true,
      focusable: false,
      style: { display: 'block' },
    },
    createElement('path', {
      d: 'M4.5 4.5v15h15',
      stroke: 'currentColor',
      strokeWidth: 1.7,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }),
    createElement('rect', { x: 8, y: 14, width: 2.6, height: 5.5, rx: 0.7, fill: 'currentColor' }),
    createElement('rect', { x: 12.2, y: 10.5, width: 2.6, height: 9, rx: 0.7, fill: 'currentColor' }),
    createElement('rect', { x: 16.4, y: 6.5, width: 2.6, height: 13, rx: 0.7, fill: 'currentColor' }),
  );
}

interface NumericColumnDef {
  field: NumericField;
  labelKey: string;
  /** true = Token 字段，使用 K/M/B/T 紧凑格式。 */
  token: boolean;
}
const NUMERIC_COLUMNS: NumericColumnDef[] = [
  { field: 'requests', labelKey: 'col.requests', token: false },
  { field: 'uncachedInputTokens', labelKey: 'col.uncachedInput', token: true },
  { field: 'cacheReadTokens', labelKey: 'col.cacheRead', token: true },
  { field: 'cacheWriteTokens', labelKey: 'col.cacheWrite', token: true },
  { field: 'outputTokens', labelKey: 'col.output', token: true },
  { field: 'totalTokens', labelKey: 'col.total', token: true },
];

interface TextCellProps {
  value: string | null;
  unknownText: string;
}
/** 供应商/模型缺失时同样显示「未知」而非空白。 */
function TextCell(props: TextCellProps) {
  if (props.value === null) {
    return createElement('span', { className: 'dshmu-unknown' }, props.unknownText);
  }
  return createElement('span', null, props.value);
}

/** 表格数字单元格：null → 「未知」；Token 用紧凑格式，title/aria 保留精确整数。 */
function countCellContent(
  row: NumbersLike,
  field: NumericField,
  token: boolean,
  t: Translate,
): string | ReactElementLike | (string | ReactElementLike)[] {
  const value = row[field];
  if (value === null || value === undefined) {
    return createElement('span', { className: 'dshmu-unknown' }, t('cell.unknown'));
  }
  if (field === 'requests') {
    const unknown = row.unknownRequests;
    if (unknown !== null && unknown > 0) {
      return [
        formatCount(value),
        createElement('span', { className: 'dshmu-part', key: 'unknown-part' }, t('cell.unknownPart', { count: unknown })),
      ];
    }
    return formatCount(value);
  }
  if (token) {
    const exact = formatExactGrouped(value);
    return createElement('span', {
      className: 'dshmu-token',
      title: exact,
      'aria-label': exact,
      'data-dshmu-exact': exact,
    }, formatTokenCompact(value));
  }
  return formatCount(value);
}

interface UsageTableProps {
  data: UsageSummary;
  t: Translate;
}
function UsageTable(props: UsageTableProps) {
  const { data, t } = props;
  const rows = sortRowsByTotalDesc(data.rows);
  const unknownText = t('cell.unknown');
  const headerCells = [
    createElement('th', { key: 'provider', scope: 'col' }, t('col.provider')),
    createElement('th', { key: 'model', scope: 'col' }, t('col.model')),
    ...NUMERIC_COLUMNS.map((column) => createElement('th', {
      key: column.field, scope: 'col', className: 'dshmu-num',
    }, t(column.labelKey))),
  ];
  const bodyRows = rows.map((row, index) => {
    const provider = row.provider;
    const model = row.model;
    const cells = [
      createElement('td', { key: 'provider' }, createElement(TextCell, { value: provider, unknownText })),
      createElement('td', { key: 'model', className: 'dshmu-model', title: model === null ? undefined : model },
        createElement(TextCell, { value: model, unknownText })),
      ...NUMERIC_COLUMNS.map((column) => createElement('td', { key: column.field, className: 'dshmu-num' },
        countCellContent(row, column.field, column.token, t))),
    ];
    return createElement('tr', { key: (provider || '?') + '/' + (model || '?') + '/' + index }, cells);
  });
  const totalCells = [
    createElement('td', { key: 'label', colSpan: 2 }, t('table.total')),
    ...NUMERIC_COLUMNS.map((column) => createElement('td', { key: column.field, className: 'dshmu-num' },
      countCellContent(data.totals, column.field, column.token, t))),
  ];
  return createElement(
    'div',
    { className: 'dshmu-scroll' },
    createElement(
      'table',
      { className: 'dshmu-table', 'aria-label': t('table.label') },
      createElement('thead', null, createElement('tr', null, headerCells)),
      createElement('tbody', null, bodyRows),
      createElement('tfoot', null, createElement('tr', { className: 'dshmu-total' }, totalCells)),
    ),
  );
}

interface TimelinePagerProps {
  timeline: UsageTimeline;
  t: Translate;
  busy: boolean;
  requestedPage: number | null;
  onPage?: (page: number | null) => void;
  /**
   * 'row'（默认，月档页脚原样保留）；
   * 'inline' 用于页脚里真正需要翻页时（pageCount>1）：同一组控件，
   * 但外层是 span.dshmu-chart-pages，且不再重复表格说明。
   */
  variant?: 'row' | 'inline';
  /**
   * 0.2.8：分页按钮只在 pageCount>1 时出现。传入 hideWhenSingle 后，
   * 单页时整行返回 null（由外层页脚继续承载粒度开关与表格说明）。
   */
  hideWhenSingle?: boolean;
}
function TimelinePager(props: TimelinePagerProps) {
  const { timeline, t, busy, requestedPage, onPage } = props;
  if (props.hideWhenSingle === true && timeline.pageCount <= 1) return null;
  const inline = props.variant === 'inline';
  const current = timeline.page;
  const count = timeline.pageCount;
  const go = (target: number | null) => {
    if (onPage) onPage(target);
  };
  const prevTarget = current > 1 ? current - 1 : null;
  const nextTarget = current < count ? (current + 1 >= count ? null : current + 1) : null;
  return createElement(
    inline ? 'span' : 'div',
    {
      className: inline ? 'dshmu-chart-pages' : 'dshmu-chart-pager',
      'aria-label': t('chart.pager'),
      'data-chart-pages': String(count),
    },
    createElement('button', {
      type: 'button',
      className: 'dshmu-page-btn dshmu-page-prev',
      'aria-label': t('chart.prev'),
      disabled: busy || prevTarget === null,
      onClick: () => go(prevTarget),
    }, t('chart.prev')),
    createElement('span', { className: 'dshmu-page-info' }, t('chart.page', { page: current, count })),
    createElement('button', {
      type: 'button',
      className: 'dshmu-page-btn dshmu-page-next',
      'aria-label': t('chart.next'),
      disabled: busy || nextTarget === null,
      onClick: () => go(nextTarget),
    }, t('chart.next')),
    requestedPage !== null
      ? createElement('button', {
        type: 'button',
        className: 'dshmu-page-btn dshmu-page-latest',
        'aria-label': t('chart.latest'),
        disabled: busy,
        onClick: () => go(null),
      }, t('chart.latest'))
      : null,
    inline ? null : createElement('span', { className: 'dshmu-chart-note' }, t('chart.tableNote')),
  );
}

/** 0.2.8：total 图表粒度开关（月份 / 周 / 天）。 */
interface ChartGrainBarProps {
  grain: GrainId;
  t: Translate;
  busy: boolean;
  onGrain?: (grain: GrainId) => void;
}
function ChartGrainBar(props: ChartGrainBarProps) {
  const { grain, t, busy } = props;
  const current = normalizeGrain(grain);
  return createElement(
    'span',
    {
      className: 'dshmu-chart-grain',
      role: 'group',
      'aria-label': t('chart.grain.aria'),
      'data-dshmu-grain-current': current,
    },
    GRAINS.map((item) => createElement('button', {
      key: item,
      type: 'button',
      className: item === current ? 'dshmu-grain-btn is-active' : 'dshmu-grain-btn',
      'data-dshmu-grain': item,
      'aria-pressed': item === current,
      disabled: busy,
      title: t('chart.grain.tip.' + item),
      onClick: () => {
        if (props.onGrain) props.onGrain(item);
      },
    }, t('chart.grain.' + item))),
  );
}

/**
 * 非日/周的图表页脚行（0.2.8）：
 * - total 行首是粒度开关，它只改图表的分桶粒度，永不影响表格与请求通道；
 * - 分页按钮只在 pageCount>1 时出现（每月最多四段、单日 24 小时恰好一页）；
 * - 行尾始终是「表格始终显示当前周期全量数据」这条说明。
 */
interface ChartFooterProps {
  timeline: UsageTimeline;
  t: Translate;
  busy: boolean;
  requestedPage: number | null;
  onPage?: (page: number | null) => void;
  /** null = 该周期没有可选粒度（month），保持 0.2.7 的纯分页行。 */
  grain?: GrainId | null;
  onGrain?: (grain: GrainId) => void;
}
function ChartFooter(props: ChartFooterProps) {
  const { timeline, t, busy, requestedPage, onPage } = props;
  const grain = typeof props.grain === 'string' && GRAIN_SET[props.grain] ? props.grain : null;
  // 分页按钮只在一页装不下时才出现；显式回看某一页时（requestedPage）也要留着，
  // 否则「最新」这颗按钮就没有回头路了。页脚行本身与表格全量说明始终保留。
  const paged = timeline.pageCount > 1 || props.requestedPage !== null;
  return createElement(
    'div',
    {
      className: 'dshmu-chart-pager' + (grain !== null ? ' dshmu-chart-pager--grain' : ''),
      'data-chart-pages': String(timeline.pageCount),
      'data-chart-grain': grain === null ? undefined : grain,
    },
    grain !== null
      ? createElement(ChartGrainBar, { grain, t, busy, onGrain: props.onGrain })
      : null,
    paged
      ? createElement(TimelinePager, { timeline, t, busy, requestedPage, onPage, variant: 'inline' })
      : null,
    createElement('span', { className: 'dshmu-chart-note' }, t('chart.tableNote')),
  );
}

interface UsageChartProps {
  timeline: UsageTimeline;
  tz: string;
  t: Translate;
  busy?: boolean;
  requestedPage?: number | null;
  onPage?: (page: number | null) => void;
  /** 可选受控图例隐藏状态：统计页持有，翻页/换周期重挂载时不丢。 */
  hidden?: Record<string, boolean>;
  onToggleSeries?: (key: string) => void;
  /** 日/周：页脚换成日期/周导航；其它周期不传，保持 0.2.2 的分页行。 */
  history?: HistoryNavSourceProps | null;
  /** 0.2.8：total 才有粒度开关；其它周期传 null/省略，页脚保持纯分页行。 */
  grain?: GrainId | null;
  onGrain?: (grain: GrainId) => void;
}

/**
 * 趋势图：固定 720×240 viewBox；每 provider×model 一条线；
 * 图例开关只影响图；未传 hidden 时使用组件本地状态（便于独立测试/复用）。
 */
function UsageChart(props: UsageChartProps) {
  const { timeline, tz, t } = props;
  const busy = props.busy === true;
  const requestedPage = props.requestedPage === undefined ? null : props.requestedPage;
  const history = props.history === undefined ? null : props.history;
  const [localHidden, setLocalHidden] = useState<Record<string, boolean>>({});
  const hidden = props.hidden === undefined ? localHidden : props.hidden;
  const [hover, setHover] = useState<PointRef | null>(null);
  const [focused, setFocused] = useState<PointRef | null>(null);
  const [pinned, setPinned] = useState<PointRef | null>(null);
  // 鼠标 click 取消 pin 后，浏览器仍让 g 保持 focus；用抑制位防止 tooltip 以 focused 复活。
  const [suppressedFocus, setSuppressedFocus] = useState<PointRef | null>(null);
  const model = useMemo(() => buildChartModel(timeline), [timeline]);
  const summary = useMemo(() => summarizeTimelinePage(timeline), [timeline]);

  const toggle = (key: string) => {
    // 图例切换只影响图；同时丢弃所有交互态，避免隐藏 series 留下提示。
    setPinned(null);
    setHover(null);
    setFocused(null);
    setSuppressedFocus(null);
    if (props.onToggleSeries) {
      props.onToggleSeries(key);
      return;
    }
    setLocalHidden((prev) => {
      const next: Record<string, boolean> = { ...prev };
      if (next[key]) delete next[key];
      else next[key] = true;
      return next;
    });
  };

  const visibleSeries = model.series.filter((series) => !hidden[series.key]);
  const allHidden = model.series.length > 0 && visibleSeries.length === 0;
  const hasKnown = visibleSeries.some((series) => splitSeriesValues(series.values).length > 0);
  /*
   * 0.2.13：总量线。model.total 由 buildChartModel 只看 timeline 算出来，
   * 隐藏任意模型都不会改变它的数值与形状；这里唯一的开关是它自己画不画。
   * 它不进 visibleSeries、不进 hitTargets、不进 allHidden 的「模型」判定。
   */
  const totalDrawable = model.total.hasKnown;
  const totalHidden = hidden[TOTAL_SERIES_KEY] === true;
  const totalVisible = totalDrawable && !totalHidden;
  let totalKnownSum = 0;
  for (const value of model.total.values) {
    if (typeof value === 'number' && Number.isFinite(value)) totalKnownSum += value;
  }
  const yFor = (value: number) => chartYFor(model, value);
  /*
   * 0.2.15：总量点进同一份命中列表 —— 模型点在前、总量点在后（collectPointHitTargets
   * 只往后追加），配合 nearestPointAt 的「等距先模型」偏好，普通点永远不会被总量点吞掉。
   * 总量图例关掉，或整页没有任何可加数值时传 null ⇒ 它的点既不可命中也不可聚焦。
   */
  const hitTargets = useMemo(
    () => collectPointHitTargets(
      model,
      model.series.filter((series) => !hidden[series.key]),
      totalVisible ? model.total : null,
    ),
    [model, hidden, totalVisible],
  );

  /**
   * 只认“当前 timeline 对象 + 仍可见 + 仍有值”的交互引用。
   * 0.2.15：可见性与取值全部交给 resolvePointTarget —— 模型看 visibleSeries，
   * 总量看 totalVisible，两者共用一条解析路径，不存在「总量另算一套」。
   */
  const resolveRef = (ref: PointRef | null): ActivePointTarget | null => resolvePointTarget(ref, {
    timeline,
    visibleSeries,
    total: model.total,
    totalVisible,
    t,
    tz,
  });
  const stillKnown = (ref: PointRef | null): PointRef | null => (resolveRef(ref) ? ref : null);
  const pinnedRef = stillKnown(pinned);
  const focusedRef = stillKnown(focused);
  const hoverRef = stillKnown(hover);
  const activeRef = pinnedRef || focusedRef || hoverRef;
  const activeTarget = activeRef ? resolveRef(activeRef) : null;
  const activeState = pinnedRef ? 'pinned' : focusedRef ? 'focused' : 'hover';
  const activeBox = activeRef && activeTarget
    ? tooltipBoxFor(model.x[activeRef.index], yFor(activeTarget.value))
    : null;

  /**
   * 0.2.15：hover / focus / pin 的状态裁决与类名拼装。模型点与总量点调用同一个函数，
   * 少一条状态都算「不一致」，所以这段不允许在任一侧复制。
   */
  const pointStateOf = (ref: PointRef): string => (pinnedRef && samePointRef(pinnedRef, ref)
    ? 'pinned'
    : focusedRef && samePointRef(focusedRef, ref)
      ? 'focused'
      : hoverRef && samePointRef(hoverRef, ref)
        ? 'hover'
        : 'idle');
  const pointClassOf = (ref: PointRef, extra: string): string => {
    const state = pointStateOf(ref);
    return 'dshmu-point-node' + extra
      + (state === 'pinned' ? ' is-pinned' : '')
      + (state === 'focused' ? ' is-focus' : '')
      + (state === 'hover' ? ' is-hover' : '');
  };
  /** 只有 pinned / focused 才把 tooltip 挂到 aria-describedby（hover 不挂，沿用 0.2.1 口径）。 */
  const describedByOf = (ref: PointRef): string | undefined => {
    const state = pointStateOf(ref);
    return activeRef !== null && samePointRef(activeRef, ref)
      && (state === 'pinned' || state === 'focused')
      ? TOOLTIP_ID
      : undefined;
  };
  /**
   * 0.2.15：一个可交互节点 = g(role=button, tabIndex=0, aria-*) + 光环 + 可见点 + 透明热区。
   * 模型点与总量点**共用**这份构造，差异只有：身份属性、可见点的形状常量与颜色。
   */
  const buildPointNode = (node: {
    key: string;
    extraClass: string;
    seriesKey: string;
    index: number;
    x: number;
    y: number;
    value: number;
    color: string;
    tooltip: string;
    visibleClass: string;
    visibleRadius: number;
    visibleFill: string;
    visibleStroke: string | null;
    /** 光环 / 热区的类名：模型点用契约原名，总量点在同名之后再挂一个自己的身份类。 */
    haloClass: string;
    hitClass: string;
    identity: Record<string, unknown> | null;
  }) => {
    const ref: PointRef = { seriesKey: node.seriesKey, index: node.index, timeline };
    const pointState = pointStateOf(ref);
    const active = pointState !== 'idle';
    const visibleCircle: Record<string, unknown> = {
      className: node.visibleClass,
      cx: node.x,
      cy: node.y,
      r: node.visibleRadius,
      fill: node.visibleFill,
      'data-dshmu-visible': 'true',
      'aria-label': node.tooltip,
    };
    if (node.visibleStroke !== null) {
      visibleCircle.stroke = node.visibleStroke;
      visibleCircle.strokeWidth = 1.5;
    }
    if (node.identity) Object.assign(visibleCircle, node.identity);
    const hitProps: Record<string, unknown> = {
      className: node.hitClass,
      cx: node.x,
      cy: node.y,
      r: POINT_HIT_RADIUS,
      fill: 'transparent',
      pointerEvents: 'all',
      'data-dshmu-hit': 'true',
      'data-dshmu-point-index': node.index,
      'data-dshmu-series': node.seriesKey,
      'data-dshmu-x': node.x,
      'data-dshmu-y': node.y,
      'data-dshmu-value': formatExact(node.value),
      'aria-hidden': true,
      onPointerEnter: (event: ChartPointerEventLike) => onPointEnter(event, ref),
      onClick: (event: ChartPointerEventLike) => onPointClick(event, ref),
    };
    if (node.identity) Object.assign(hitProps, node.identity);
    const gProps: Record<string, unknown> = {
      key: node.key,
      className: pointClassOf(ref, node.extraClass),
      'data-dshmu-point': 'true',
      'data-dshmu-point-index': node.index,
      'data-dshmu-series': node.seriesKey,
      'data-dshmu-key': node.seriesKey,
      'data-dshmu-x': node.x,
      'data-dshmu-y': node.y,
      'data-dshmu-value': formatExact(node.value),
      'data-dshmu-value-exact': formatExactGrouped(node.value),
      'data-state': pointState,
      role: 'button',
      tabIndex: 0,
      'aria-label': node.tooltip,
      'aria-pressed': pointState === 'pinned',
      'aria-describedby': describedByOf(ref),
      onClick: (event: ChartPointerEventLike) => onPointClick(event, ref),
      onPointerEnter: (event: ChartPointerEventLike) => onPointEnter(event, ref),
      onFocus: () => onPointFocus(ref),
      onBlur: () => onPointBlur(ref),
      onKeyDown: (event: ChartPointerEventLike) => onPointKeyDown(event, ref),
    };
    if (node.identity) Object.assign(gProps, node.identity);
    return createElement('g', gProps,
    createElement('circle', {
      className: node.haloClass,
      cx: node.x,
      cy: node.y,
      r: POINT_HALO_RADIUS,
      fill: node.color,
      fillOpacity: active ? 0.18 : 0,
      stroke: node.color,
      strokeOpacity: active ? 0.55 : 0,
      strokeWidth: 1.5,
      opacity: active ? 1 : 0,
      'aria-hidden': true,
    }),
    createElement('circle', visibleCircle, createElement('title', null, node.tooltip)),
    createElement('circle', hitProps));
  };

  const refForTarget = (target: PointHitTarget): PointRef => ({
    seriesKey: target.seriesKey,
    index: target.index,
    timeline,
  });

  /** 指针坐标的最近点；距离超过 11 视为空白。 */
  const nearestFromEvent = (event: ChartPointerEventLike | null | undefined): PointRef | null => {
    const point = eventViewBoxPoint(event);
    if (!point) return null;
    const target = nearestPointAt(hitTargets, point.x, point.y, POINT_HIT_RADIUS);
    return target ? refForTarget(target) : null;
  };

  const clearPin = () => {
    const target = pinnedRef || focusedRef;
    if (target) setSuppressedFocus(target);
    setPinned(null);
    setFocused(null);
    setHover(null);
  };

  const togglePin = (ref: PointRef) => {
    if (pinnedRef && samePointRef(pinnedRef, ref)) {
      // 同点再次激活：pinned/focused/hover 一起清，否则 focus/hover 会让 tooltip 看起来没取消。
      setPinned(null);
      setFocused(null);
      setHover(null);
      setSuppressedFocus(ref);
      return;
    }
    setPinned(ref);
    setSuppressedFocus(null);
  };

  const stopEvent = (event: ChartPointerEventLike | null | undefined) => {
    if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
  };
  const preventEvent = (event: ChartPointerEventLike | null | undefined) => {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
  };

  // svg 空白 / 背景点击：清 pin；点中最近点则切换。
  const onSvgClick = (event: ChartPointerEventLike) => {
    const ref = nearestFromEvent(event);
    if (ref) togglePin(ref);
    else clearPin();
  };

  // 节点点击：按坐标选最近点（重叠时不会盲选事件目标），无坐标时回退自身。
  const onPointClick = (event: ChartPointerEventLike, own: PointRef) => {
    const ref = nearestFromEvent(event) || own;
    togglePin(ref);
    stopEvent(event);
  };

  const onHoverMove = (event: ChartPointerEventLike) => {
    const ref = nearestFromEvent(event);
    setHover((prev) => (samePointRef(prev, ref) ? prev : ref));
  };

  const onPointEnter = (event: ChartPointerEventLike, own: PointRef) => {
    const ref = nearestFromEvent(event) || own;
    setHover((prev) => (samePointRef(prev, ref) ? prev : ref));
  };

  const onHoverLeave = () => {
    setHover(null);
  };

  const onPointFocus = (ref: PointRef) => {
    // click 取消 pin 后浏览器仍会保持/触发 focus；抑制位避免 focused tooltip 复活。
    if (suppressedFocus && samePointRef(suppressedFocus, ref)) return;
    setFocused((prev) => (samePointRef(prev, ref) ? prev : ref));
  };

  const onPointBlur = (ref: PointRef) => {
    setFocused((prev) => (samePointRef(prev, ref) ? null : prev));
    setSuppressedFocus((prev) => (samePointRef(prev, ref) ? null : prev));
  };

  const onPointKeyDown = (event: ChartPointerEventLike, ref: PointRef) => {
    const key = event && event.key;
    if (key === 'Escape') {
      preventEvent(event);
      stopEvent(event);
      clearPin();
      return;
    }
    if (key === 'Enter' || key === ' ' || key === 'Spacebar' || key === 'Space') {
      preventEvent(event);
      stopEvent(event);
      togglePin(ref);
    }
  };

  const onChartKeyDown = (event: ChartPointerEventLike) => {
    if (event && event.key === 'Escape') {
      preventEvent(event);
      clearPin();
    }
  };

  // 兜底：焦点不在图内（例如点在空白后 body 获得焦点）时 Esc 也能取消。
  useEffect(() => {
    if (!pinned) return undefined;
    const doc = typeof document !== 'undefined' ? document : null;
    if (!doc || typeof doc.addEventListener !== 'function') return undefined;
    const onKeyDown = (event: { key?: string }) => {
      if (event && event.key === 'Escape') {
        setPinned(null);
        setFocused(null);
        setHover(null);
      }
    };
    doc.addEventListener('keydown', onKeyDown);
    return () => {
      if (typeof doc.removeEventListener === 'function') doc.removeEventListener('keydown', onKeyDown);
    };
  }, [pinned]);

  const legend = createElement(
    'div',
    { className: 'dshmu-legend', role: 'group', 'aria-label': t('chart.legend') },
    model.series.map((series) => createElement('button', {
      key: series.key,
      type: 'button',
      className: 'dshmu-legend-item',
      'aria-pressed': !hidden[series.key],
      title: seriesLabel(series, t),
      onClick: () => toggle(series.key),
    },
    createElement('span', {
      className: 'dshmu-swatch',
      'aria-hidden': true,
      style: { background: series.color, color: series.color },
    }),
    createElement('span', { className: 'dshmu-legend-label' }, seriesLabel(series, t)))),
    /*
     * 0.2.13：总量线的图例条目。它不是一个 ChartSeries（不进 model.series、不参与
     * allHidden 的「模型」判定、也不在按序列收集的那份热区列表里 —— 0.2.15 起它的点
     * 由 collectPointHitTargets 的第三个参数单独追加），但它是这一行里第 N+1 个开关：
     * aria-pressed 表示「这条线画不画」，无障碍名一次性交代口径——本页逐桶求和、
     * 已知合计、多少个桶含未知（不完整）、多少个桶全未知（断开）。
     */
    totalDrawable ? createElement('button', {
      key: TOTAL_SERIES_KEY,
      type: 'button',
      className: 'dshmu-legend-item dshmu-legend-total',
      'data-dshmu-total': 'true',
      'aria-pressed': !totalHidden,
      title: t('chart.totalTip'),
      'aria-label': t('chart.totalAria', {
        sum: formatExactGrouped(totalKnownSum),
        partial: model.total.partialCount,
        broken: model.total.unknownCount,
      }),
      onClick: () => toggle(TOTAL_SERIES_KEY),
    },
    createElement('span', {
      className: 'dshmu-swatch',
      'aria-hidden': true,
      // 0.2.16：与普通图例项同一个取值来源 —— 这条序列自己的 color（现在是常规 12 色板的一支）。
      style: { background: model.total.color, color: model.total.color },
    }),
    createElement('span', { className: 'dshmu-legend-label' }, t('chart.totalSeries'))) : null,
  );

  /*
   * 0.2.13：部分未知的那些年份/小时/日桶，总量只是「已知下界」。
   * 这句话必须看得见（不只是 aria-label），否则折线的高度会被读成确定的数。
   * 只在图例真的出现（有模型序列）且有桶混入未知时出现；它不改变任何数值。
   */
  const totalNote = totalDrawable && model.series.length > 0 && model.total.partialCount > 0
    ? createElement('div', {
      className: 'dshmu-total-note',
      'data-dshmu-total-partial': String(model.total.partialCount),
    }, t('chart.totalPartial', { count: model.total.partialCount }))
    : null;

  const yTickNodes = model.y.ticks.map((tick) => createElement('g', { key: 'y' + tick },
    createElement('line', {
      className: 'dshmu-grid-line',
      x1: CHART.left,
      x2: CHART.width - CHART.right,
      y1: yFor(tick),
      y2: yFor(tick),
    }),
    createElement('text', {
      className: 'dshmu-axis-label',
      x: CHART.left - 8,
      y: yFor(tick) + 3,
      textAnchor: 'end',
      title: formatExactGrouped(tick),
      'aria-label': formatExactGrouped(tick),
    }, formatTokenCompact(tick))));

  // 0.2.8：刻度按「本页最宽文案」排版，而不是固定每 N 个再强补最后一个 —— 后者正是
  // 24 小时轴上 22:00 与 23:00 叠在一起的原因。数据点、折线、热区都不受影响。
  const tickIndices = useMemo(() => {
    let widest = 0;
    for (const point of timeline.points) {
      const chars = formatTickLabel(point.start, timeline.unit, tz).length;
      if (chars > widest) widest = chars;
    }
    return pickTickIndices(
      timeline.points.length,
      timeline.unit,
      widest > 0 ? widest * AXIS_CHAR_WIDTH : undefined,
    );
  }, [timeline, tz]);
  const xTickNodes = timeline.points.map((point, index) => {
    if (tickIndices.indexOf(index) === -1) return null;
    const x = model.x[index];
    const anchor = timeline.points.length === 1
      ? 'middle'
      : index === 0 ? 'start' : index === timeline.points.length - 1 ? 'end' : 'middle';
    return createElement('text', {
      key: 'x' + point.start + index,
      className: 'dshmu-axis-label',
      x,
      y: CHART.height - 8,
      textAnchor: anchor,
      'data-dshmu-tick-index': index,
      title: formatTickTitle(point.start, timeline.unit, tz),
      'aria-label': formatTickTitle(point.start, timeline.unit, tz),
    }, formatTickLabel(point.start, timeline.unit, tz));
  });

  const seriesNodes: unknown[] = [];
  /*
   * 0.2.13：总量线画在最底层（模型圆点/光环保持在它之上，命中与 Tab 顺序不受影响）。
   * 与模型线共用同一套 x/y 换算和同一个 splitSeriesValues：整桶未知的点就是 null，
   * 于是它天然在那里断开成两段；「有桶但没有任何上报」是 0，照样连着画。
   * 0.2.15 起这条线不再是「只有线」：它的每个有值桶都配一个与模型点同权的节点
   * （见下面 buildPointNode 的第二段调用）。线本身仍然 pointer-events:none，
   * 命中一律走总量点自己的热区。
   * 0.2.16：写法也与模型线对齐 —— 颜色走 `stroke` **属性**（不再是 inline `style.stroke`），
   * 线宽不再单独加粗，二者都只由 .dshmu-series-line 决定；身份仍留 `dshmu-total-line`
   * 类与 data-dshmu-total，供用例把这条线从一堆线里挑出来。
   */
  if (totalVisible) {
    splitSeriesValues(model.total.values).forEach((segment, segmentIndex) => {
      if (segment.length < 2) return;
      const d = segment.map((item, itemIndex) =>
        (itemIndex === 0 ? 'M' : 'L') + model.x[item.index] + ' ' + yFor(item.value)).join(' ');
      seriesNodes.push(createElement('path', {
        key: 'total-line-' + segmentIndex,
        className: 'dshmu-series-line dshmu-total-line',
        'data-dshmu-total': 'true',
        d,
        stroke: model.total.color,
        'aria-hidden': true,
      }));
    });
  }
  visibleSeries.forEach((series) => {
    const segments = splitSeriesValues(series.values);
    segments.forEach((segment, segmentIndex) => {
      if (segment.length >= 2) {
        const d = segment.map((item, itemIndex) =>
          (itemIndex === 0 ? 'M' : 'L') + model.x[item.index] + ' ' + yFor(item.value)).join(' ');
        seriesNodes.push(createElement('path', {
          key: 'line-' + series.key + '-' + segmentIndex,
          className: 'dshmu-series-line',
          d,
          stroke: series.color,
          'aria-hidden': true,
        }));
      }
      segment.forEach((item) => {
        // 确认 0 的缺席顶点只走线：不画圆点、不建热区、不建 tooltip、不进 Tab 顺序。
        if (item.synthetic === true) return;
        seriesNodes.push(buildPointNode({
          key: 'point-' + series.key + '-' + item.index,
          extraClass: '',
          seriesKey: series.key,
          index: item.index,
          x: model.x[item.index],
          y: yFor(item.value),
          value: item.value,
          color: series.color,
          tooltip: pointTooltipText(series, timeline.points[item.index], item.value, timeline.unit, t, tz),
          visibleClass: 'dshmu-point',
          visibleRadius: POINT_RADIUS,
          visibleFill: series.color,
          visibleStroke: null,
          haloClass: 'dshmu-point-halo',
          hitClass: 'dshmu-hit',
          identity: null,
        }));
      });
    });
  });
  /*
   * 0.2.15：总量点，和上面的模型点走同一个 buildPointNode —— 同一个 halo/可见点/热区三件套、
   * 同一个 role=button + tabIndex=0、同一套 hover/focus/pin/Enter/Space/Esc、同一份
   * 「名称 · 时间 · 三位分组精确值 tokens」。只有三处刻意的差别：
   *   1) 身份：data-dshmu-total="true" 与 dshmu-total-point，用来区分样式与测试选择器；
   *   2) 形状：曾经是一枚空心环 —— **0.2.16 起这一条取消**，总量点与模型点在几何与涂装上
   *      完全同构（实心、r = POINT_RADIUS、fill = 序列色、不加任何专属描边），
   *      差别只剩下面 1) 的身份属性与 3) 的文案；
   *   3) 文案：含未知上报的桶多一句 chart.totalPointPartial（数值只是下界）。
   * 它排在模型节点**之后**追加：Tab 顺序里总量点是最后一条序列，
   * 而 pointNodes(...)[0] 之类既有的「第一个普通点」语义保持不变。
   * 未知桶（null）由 splitSeriesValues 天然断开，画不出点；真实 0 照旧画点；
   * synthetic（跨度补零）永远不是点 —— 总量序列本身没有 undefined，这条守卫只是让
   * 两个序列共用同一条规则；一条上报都没有的空桶（`reported === false`）同样不是点，
   * 只有「报了 0」的桶才是真实 0（见 totalBucketIsNode）。
   */
  if (totalVisible) {
    const totalIdentity = { 'data-dshmu-total': 'true' };
    splitSeriesValues(model.total.values).forEach((segment) => {
      segment.forEach((item) => {
        if (item.synthetic === true) return;
        // 0.2.15：没有一条上报的空桶（数值 0）只走线，不建可查询的节点；
        // 「报了 0」的桶是真实 0，照旧画点、照旧可点可聚焦。
        if (!totalBucketIsNode(model.total, item.index)) return;
        const point = timeline.points[item.index];
        const partial = model.total.partial[item.index] === true;
        seriesNodes.push(buildPointNode({
          key: 'total-point-' + item.index,
          extraClass: ' dshmu-total-node',
          seriesKey: TOTAL_SERIES_KEY,
          index: item.index,
          x: model.x[item.index],
          y: yFor(item.value),
          value: item.value,
          color: model.total.color,
          tooltip: totalPointTooltipText(point, item.value, partial, timeline.unit, t, tz),
          visibleClass: 'dshmu-point dshmu-total-point',
          // 0.2.16：下面四个字段与上面的模型点**逐字同构** —— TOTAL_POINT_RADIUS 只是
          // POINT_RADIUS 的别名（尺寸不再有第二档），fill 走序列色，专属描边传 null。
          visibleRadius: TOTAL_POINT_RADIUS,
          visibleFill: model.total.color,
          visibleStroke: null,
          // 光环与热区也各带一个总量身份类：`.dshmu-hit` / `.dshmu-point-halo` 仍然是第一个类，
          // 任何按 token 匹配选择器的样式照旧命中，但「只数普通点」的精确等值匹配不会被总量点混进来。
          haloClass: 'dshmu-point-halo dshmu-total-halo',
          hitClass: 'dshmu-hit dshmu-total-hit',
          identity: totalIdentity,
        }));
      });
    });
  }

  /*
   * 0.2.15：tooltip 只有一份，模型点与总量点共用。activeTarget 解析失败（序列被隐藏、
   * 总量图例关掉、翻页换了 timeline、桶变成未知）就没有 tooltip —— 不会有幽灵提示。
   * 总量点额外多一个 `data-dshmu-total`，含未知的桶再带一句 chart.totalPointPartial，
   * 数值仍然是 formatExactGrouped 的三位分组精确值（未知绝不显示成 0）。
   */
  const tooltipNode = activeRef && activeTarget && activeBox
    ? createElement('foreignObject', {
      className: 'dshmu-tooltip-foreign',
      x: activeBox.x,
      y: activeBox.y,
      width: activeBox.width,
      height: activeBox.height,
      'data-dshmu-tooltip-foreign': 'true',
    },
    createElement('div', {
      xmlns: 'http://www.w3.org/1999/xhtml',
      id: TOOLTIP_ID,
      className: 'dshmu-chart-tooltip',
      role: 'tooltip',
      'data-dshmu-tooltip': 'true',
      'data-state': activeState,
      'data-dshmu-point-index': activeRef.index,
      'data-dshmu-series': activeRef.seriesKey,
      'data-dshmu-total': activeTarget.isTotal ? 'true' : undefined,
      'data-dshmu-total-partial': activeTarget.partial ? 'true' : undefined,
      'data-dshmu-value-exact': formatExactGrouped(activeTarget.value),
      title: activeTarget.tooltipText,
    },
    createElement('span', { className: 'dshmu-tooltip-series' }, activeTarget.label),
    createElement('span', { className: 'dshmu-tooltip-time' },
      formatTickTitle(activeTarget.point.start, timeline.unit, tz)),
    createElement('span', { className: 'dshmu-tooltip-value' },
      formatExactGrouped(activeTarget.value) + UI_CONTRACT.tooltipSuffix),
    activeTarget.partial
      ? createElement('span', {
        className: 'dshmu-tooltip-note',
        'data-dshmu-total-partial': 'true',
      }, t('chart.totalPointPartial'))
      : null))
    : null;

  const chartAria = t('chart.aria', {
    unit: t('chart.unit.' + timeline.unit),
    page: timeline.page,
    count: timeline.pageCount,
    points: timeline.points.length,
  });

  const svg = createElement(
    'svg',
    {
      className: 'dshmu-chart-svg',
      viewBox: '0 0 ' + CHART.width + ' ' + CHART.height,
      preserveAspectRatio: 'xMidYMid meet',
      width: CHART.width,
      height: CHART.height,
      role: 'group',
      'aria-label': chartAria,
      onPointerMove: onHoverMove,
      onMouseMove: onHoverMove,
      onPointerLeave: onHoverLeave,
      onMouseLeave: onHoverLeave,
      onClick: onSvgClick,
      onKeyDown: onChartKeyDown,
    },
    createElement('title', null, chartAria),
    yTickNodes,
    createElement('line', {
      className: 'dshmu-axis-line',
      x1: CHART.left,
      x2: CHART.width - CHART.right,
      y1: CHART.height - CHART.bottom,
      y2: CHART.height - CHART.bottom,
    }),
    createElement('line', {
      className: 'dshmu-axis-line',
      x1: CHART.left,
      y1: CHART.top,
      x2: CHART.left,
      y2: CHART.height - CHART.bottom,
    }),
    xTickNodes,
    createElement('rect', {
      className: 'dshmu-chart-bg',
      x: CHART.left,
      y: CHART.top,
      width: CHART.width - CHART.left - CHART.right,
      height: CHART.height - CHART.top - CHART.bottom,
      fill: 'transparent',
      pointerEvents: 'all',
      'data-dshmu-blank': 'true',
      'aria-hidden': true,
    }),
    seriesNodes,
    tooltipNode,
  );

  const totalNode = summary.total === null
    ? createElement('span', { className: 'dshmu-unknown' }, t('cell.unknown'))
    : createElement('span', {
      className: 'dshmu-chart-total',
      title: formatExactGrouped(summary.total),
      'aria-label': formatExactGrouped(summary.total),
    }, formatTokenCompact(summary.total));

  const onPage = (page: number | null) => {
    clearPin();
    if (props.onPage) props.onPage(page);
  };

  return createElement(
    'section',
    { className: 'dshmu-chart', 'aria-label': t('chart.title'), onKeyDown: onChartKeyDown },
    createElement('div', { className: 'dshmu-chart-head' },
      createElement('h3', { className: 'dshmu-chart-title', title: t('chart.unitTip.' + timeline.unit) },
        t('chart.title'),
        createElement('span', { className: 'dshmu-chart-unit' }, t('chart.unit.' + timeline.unit))),
      createElement('div', { className: 'dshmu-chart-summary' },
        createElement('span', null, t('chart.pageTotal')),
        totalNode,
        summary.unknownCount > 0
          ? createElement('span', { className: 'dshmu-part' },
            t('chart.unknownParts', { count: summary.unknownCount }))
          : null,
        createElement('span', { className: 'dshmu-part' },
          t('chart.requests', {
            count: summary.knownRequestCount === 0 && summary.missingRequests > 0
              ? t('cell.unknown')
              : formatCount(summary.requests),
          })),
        summary.unknownRequests > 0
          ? createElement('span', { className: 'dshmu-part' },
            t('cell.unknownPart', { count: summary.unknownRequests }))
          : null)),
    model.series.length > 0 ? legend : null,
    totalNote,
    timeline.points.length === 0
      ? createElement('div', { className: 'dshmu-chart-empty' }, t('chart.empty'))
      : allHidden
        ? (totalVisible
          // 0.2.13：模型全隐藏、总量线仍独立可见 —— 画布照常渲染，只把一句提示
          // 放在图上方；「已隐藏全部图例」那条空态留给总量线也被隐藏的情况。
          ? createElement('div', { className: 'dshmu-chart-frame' },
            createElement('div', { className: 'dshmu-hidden-hint' }, t('chart.modelsHidden')), svg)
          : createElement('div', { className: 'dshmu-chart-empty' }, t('chart.allHidden')))
        : !hasKnown
          ? createElement('div', { className: 'dshmu-chart-empty' }, t('chart.allUnknown'))
          : createElement('div', { className: 'dshmu-chart-frame' }, svg),
    history
      ? createElement(HistoryNav, Object.assign({}, history, {
        t,
        busy,
        tz,
        // 真正的图表翻页只在一页装不下时才出现（日 24 小时 / 周 7 天通常恰好一页）。
        pager: timeline.pageCount > 1
          ? createElement(TimelinePager, {
            timeline,
            t,
            busy,
            requestedPage,
            onPage,
            variant: 'inline',
          })
          : null,
      }))
      : createElement(ChartFooter, {
        timeline,
        t,
        busy,
        requestedPage,
        onPage,
        // 0.2.8：只有 total 带粒度开关；month 档保持纯页脚行（四段一屏装不下时才翻页）。
        grain: props.grain === undefined ? null : props.grain,
        onGrain: props.onGrain,
      }),
  );
}

const UPDATE_ERROR_KEYS: Record<string, string> = {
  'invalid-path': 'update.previewInvalidPath',
  'invalid-request': 'update.previewInvalidRequest',
  'not-found': 'update.previewNotFound',
  'not-regular-file': 'update.previewNotRegular',
  'invalid-archive': 'update.previewBadArchive',
  'unreadable': 'update.previewUnreadable',
  'unreadable-path': 'update.previewUnreadablePath',
  'unauthorized': 'update.previewUnauthorized',
  'unsupported-media-type': 'update.previewUnsupported',
  'not-newer': 'update.previewNotNewer',
  'invalid-version': 'update.previewInvalidVersion',
  'preview-failed': 'update.previewFailedHost',
  'method-not-allowed': 'update.previewUnsupported',
  'not-a-package': 'update.previewNotPackage',
  'wrong-package': 'update.previewWrongPackage',
  'not-bundle': 'update.previewNotBundle',
  'not-a-bundle': 'update.previewNotBundle',
  'too-large': 'update.previewTooLarge',
  'protocol': 'update.previewProtocol',
  'network': 'update.previewNetwork',
  // 0.2.9：远程预检的受限错误码（Host 固定短句，页面只做映射）。
  'remote-disabled': 'update.previewRemoteDisabled',
  'remote-busy': 'update.previewRemoteBusy',
  'busy': 'update.previewRemoteBusy',
  'remote-unreachable': 'update.previewRemoteUnreachable',
  'remote-failed': 'update.previewRemoteFailed',
  'remote-not-found': 'update.previewNotFound',
  'unsupported-form': 'update.previewUnsupportedForm',
  'address-blocked': 'update.previewAddressBlocked',
  'digest-mismatch': 'update.previewDigestMismatch',
  // 0.2.11 candidate: the direct local preview is bounded to a listed version directory.
  'path-not-allowed': 'update.previewPathNotAllowed',
  'sums-missing': 'update.previewSumsMissing',
  'dir-unavailable': 'update.previewDirUnavailable',
  'staging-unavailable': 'update.previewStagingUnavailable',
  'proxy-unsupported': 'update.previewProxyUnsupported',
  'remote-unavailable': 'update.previewRemoteUnavailable',
  'invalid-url': 'update.previewInvalidAddress',
  'already-installed': 'update.errorAlreadyInstalled',
  'unexpected-package': 'update.errorUnexpectedPackage',
  'incompatible-version': 'update.errorIncompatible',
  'operation-error': 'update.errorOperation',
  'manager-unavailable': 'update.errorManager',
};

function updateErrorText(error: LocalUpdateError, t: Translate, installing?: boolean): string {
  if (error.code === 'unavailable') {
    return t('update.previewUnavailable', { status: error.status === undefined ? 404 : error.status });
  }
  if (error.code === 'server') return t('update.previewFailed', { code: 'server' });
  if (error.code === 'not-bundle') {
    return t(installing === true ? 'update.errorNotBundle' : 'update.previewNotBundle');
  }
  // 同一个受限码在两条通道上的事实不同：远程比的是配置的 pin，本机归档比的是同目录
  // SHA256SUMS.txt。只有明确来自远程通道才用「下载内容」那一句，否则走两边都成立的通用短句。
  if (error.code === 'digest-mismatch') {
    return t(error.origin === 'remote' ? 'update.previewRemoteDigest' : 'update.previewDigestMismatch');
  }
  const key = UPDATE_ERROR_KEYS[error.code];
  return key === undefined ? t(installing === true ? 'update.installRejected' : 'update.previewFailed', { code: error.code }) : t(key);
}

function restartReasonText(reason: string | undefined, t: Translate): string {
  if (reason === 'no-hmr') return t('update.reasonNoHmr');
  if (reason === 'package-moved') return t('update.reasonPackageMoved');
  if (reason === 'host-module') return t('update.reasonHostModule');
  if (reason === 'unmanaged-plugin') return t('update.reasonUnmanaged');
  if (reason === 'module-comparison') return t('update.reasonComparison');
  return reason === undefined ? '' : reason;
}

function localUpdateResultText(result: LocalUpdateResult | null, t: Translate): string {
  if (!result) return t('update.doneNoVersion');
  const version = result.version === undefined ? '' : result.version;
  if (result.application === 'restart-required') {
    return t('update.doneRestart', { version: version || '?', reason: restartReasonText(result.restartReason, t) });
  }
  if (result.application === 'overridden') {
    return t('update.doneOverridden', { version: version || '?' });
  }
  if (!version) return t('update.doneNoVersion');
  return t('update.doneApplied', { version });
}


function LocalUpdateButton(props: {
  t: Translate;
  state: LocalUpdateState;
  controller: LocalUpdateController;
}) {
  const { t, state, controller } = props;
  const busy = state.phase === 'installing' || state.phase === 'cancelling';
  return createElement('button', {
    type: 'button',
    className: 'dshmu-refresh dshmu-update',
    'data-dshmu-update-state': state.phase,
    'aria-expanded': state.open === true,
    ...(state.open ? { 'aria-controls': UPDATE_PANEL_ID } : {}),
    disabled: busy,
    onClick: () => { if (state.open) controller.close(); else controller.open(); },
  }, t('update.local'));
}

/** 0.2.11：一笔候选的来源类别 -> 文案 key（invalid = 存储里被拒绝的形状，永不提交）。 */
const RUN_KIND_KEYS: Record<string, string> = {
  dir: 'update.runKindDir',
  archive: 'update.runKindArchive',
  remote: 'update.runKindRemote',
  repo: 'update.runKindRepo',
  invalid: 'update.sourceKindArchive',
};

/**
 * 0.2.11：一笔失败的短句。目录（dir）通道走列表文案表（dir-not-allowed 等），
 * archive/remote 走既有的预览错误表（边界自己的 404 dir-unavailable 也算预览一事）；
 * 两条通道互不覆盖，也绝不显示响应原文或路径。
 */
function runFailureText(failure: SourceCheckFailure, t: Translate): string {
  const code = safePreviewCode(failure.code);
  const origin = failure.kind === 'invalid' ? undefined : failure.kind;
  const error: LocalUpdateError = {
    code,
    ...(failure.status === undefined ? {} : { status: failure.status }),
    ...(origin === undefined ? {} : { origin }),
  };
  // 目录通道（含它自己的 versions-* / disabled）只走列表文案；归档与远程通道即便拿到
  // dir 前缀的受限码（本机预览边界回应的 404 dir-unavailable 指的是产物根）也只走
  // 预览文案，绝不借用列表那一句。
  if (origin === 'dir' || code.indexOf('versions') === 0 || code === 'disabled') {
    return versionsErrorText(error, t);
  }
  return updateErrorText(error, t);
}

/**
 * 0.2.10：这次串行检查的进度与逐条结果。只在真的跑过之后出现；
 * 它自带 role=status，绝不复用统计错误区（.dshmu-error），也不碰预览/安装的 error。
 */
function SourceRunStatus(props: {
  t: Translate;
  state: LocalUpdateState;
}) {
  const { t, state } = props;
  const run = state.run;
  if (run === null || run.status === 'idle') return null;
  const failed = run.failures.length + run.failuresHidden;
  const lines: Array<ReturnType<typeof createElement> | null> = [];
  if (run.status === 'running') {
    lines.push(createElement('p', {
      className: 'dshmu-update-run-progress',
      'data-dshmu-run-done': String(run.checked),
      'data-dshmu-run-total': String(run.candidates),
    }, t('update.runRunning', { done: run.checked, total: run.candidates })));
  } else {
    lines.push(createElement('p', {
      className: 'dshmu-update-run-summary',
      'data-dshmu-run-ok': String(run.succeeded),
      'data-dshmu-run-failed': String(failed),
      'data-dshmu-run-dropped': String(run.dropped),
    }, t('update.runSummary', { ok: run.succeeded, failed, dropped: run.dropped })));
    // 0.2.11：行数由表格那块唯一播报（update.rowsCount），这里只在块上挂计数属性。
    if (run.truncated) {
      lines.push(createElement('p', { className: 'dshmu-update-run-note' },
        t('update.runTruncated', { max: SOURCE_CHECK_MAX_CANDIDATES })));
    }
    for (let index = 0; index < run.failures.length; index += 1) {
      const failure = run.failures[index];
      lines.push(createElement('p', {
        className: 'dshmu-update-run-failure',
        role: 'alert',
        'data-dshmu-run-failure': String(failure.index),
        'data-dshmu-run-failure-kind': failure.kind,
        'data-dshmu-run-failure-code': failure.code,
        'data-dshmu-run-failure-source': failure.sourceValue,
      }, t('update.runFailure', {
        index: failure.index,
        kind: t(RUN_KIND_KEYS[failure.kind] === undefined ? 'update.sourceKindArchive' : RUN_KIND_KEYS[failure.kind]),
      }) + runFailureText(failure, t)));
    }
    if (run.failuresHidden > 0) {
      lines.push(createElement('p', {
        className: 'dshmu-update-run-note',
        'data-dshmu-run-failures-hidden': String(run.failuresHidden),
      }, t('update.versionsDropped', { count: run.failuresHidden })));
    }
    if (run.reference === '') {
      // 没有参照版本：行会标成 unknown 且安装禁用，这里只说明这一件事。
      lines.push(createElement('p', {
        className: 'dshmu-update-run-note',
        role: 'status',
        'data-dshmu-run-reference': 'none',
      }, t('update.metadataUnavailable')));
    }
  }
  return createElement('div', {
    className: 'dshmu-update-run-block',
    role: 'status',
    'aria-live': 'polite',
    'aria-label': t('update.runAria'),
    'data-dshmu-run-state': run.status,
    // 汇总数字同时挂在块上：integration/文档只盯一处，不必再钻段落。
    'data-dshmu-run-total': String(run.candidates),
    'data-dshmu-run-done': String(run.checked),
    'data-dshmu-run-ok': String(run.succeeded),
    'data-dshmu-run-failed': String(failed),
    'data-dshmu-run-dropped': String(run.dropped),
    'data-dshmu-run-merged': String(run.results.length),
    'data-dshmu-run-reference': run.reference === '' ? 'none' : run.reference,
  }, lines);
}

function LocalUpdatePanel(props: {
  t: Translate;
  state: LocalUpdateState;
  controller: LocalUpdateController;
}) {
  const { t, state, controller } = props;
  const phase = state.phase;
  const busy = phase === 'checking' || phase === 'installing' || phase === 'cancelling';
  const locked = busy || phase === 'installing' || phase === 'cancelling' || phase === 'unknown';
  const preview = state.preview;
  const children: Array<ReturnType<typeof createElement> | null> = [];

  // 0.2.10：折叠区（0.2.9 的单输入框）下线 —— 地址改由来源管理子弹窗维护，
  // 「检查」变成「按顺序跑完全部已知可用的地址」，所以这里只剩状态区 + 页脚两按钮。
  children.push(createElement(SourceRunStatus, { t, state }));
  // 0.2.11：0.2.6 的「本机新版检查」区（.dshmu-update-latest-block + 「检查最新本地版本」
  // 按钮）整块下线：它是「检查」的第二个入口，而那条路由在 Host 上已经 410 retired。

  if (state.note === 'too-late') {
    children.push(createElement('p', { className: 'dshmu-update-note', role: 'status' }, t('update.cancelNote')));
  } else if (state.note === 'not-running') {
    children.push(createElement('p', { className: 'dshmu-update-note', role: 'status' }, t('update.unknown')));
  } else if (state.note === 'cancel-failed') {
    children.push(createElement('p', { className: 'dshmu-update-note', role: 'status' }, t('update.cancelFailed')));
  } else if (state.note === 'cancel-unavailable') {
    children.push(createElement('p', { className: 'dshmu-update-note', role: 'status' }, t('update.cancelUnavailable')));
  }

  if (state.error && phase !== 'failed') {
    children.push(createElement('p', { className: 'dshmu-update-error', role: 'alert' }, updateErrorText(state.error, t)));
  }

  const actions: Array<ReturnType<typeof createElement> | null> = [];
  // 0.2.10：确认区已经搬进独立子弹窗（UpdateConfirmDialog），这里只剩流程后段。
  if (phase === 'checking') {
    children.push(createElement('p', { className: 'dshmu-update-status', role: 'status' }, t('update.checking')));
  } else if (phase === 'installing') {
    const stageKey = state.stage === 'applying' ? 'update.applying' : 'update.install';
    children.push(createElement('p', { className: 'dshmu-update-status', role: 'status' }, t(stageKey)));
    actions.push(createElement('button', {
      type: 'button', className: 'dshmu-refresh',
      'data-dshmu-update-action': 'cancel',
      disabled: state.stage === 'applying',
      onClick: () => { void controller.cancel(); },
    }, t('update.cancel')));
  } else if (phase === 'cancelling') {
    children.push(createElement('p', { className: 'dshmu-update-status', role: 'status' }, t('update.cancelling')));
  } else if (phase === 'done') {
    children.push(createElement('p', { className: 'dshmu-update-success', role: 'status' }, localUpdateResultText(state.result, t)));
    actions.push(createElement('button', {
      type: 'button', className: 'dshmu-refresh',
      onClick: () => controller.reset(),
    }, t('update.again')));
    actions.push(createElement('button', {
      type: 'button', className: 'dshmu-refresh',
      onClick: () => controller.close(),
    }, t('update.close')));
  } else if (phase === 'failed') {
    const activationFailure = state.result !== null && state.result.stage === 'enable';
    children.push(createElement('p', { className: 'dshmu-update-error', role: 'alert' },
      state.error ? updateErrorText(state.error, t, true) : t('update.failedInstall')));
    children.push(createElement('p', { className: 'dshmu-update-note' },
      activationFailure ? t('update.failedEnable') : t('update.failedInstall')));
    if (state.logPath) children.push(createElement('p', { className: 'dshmu-update-log' }, t('update.log', { path: state.logPath })));
    if (preview) {
      actions.push(createElement('button', {
        type: 'button', className: 'dshmu-refresh',
        onClick: () => controller.retry(),
      }, t('update.retry')));
    }
    actions.push(createElement('button', {
      type: 'button', className: 'dshmu-refresh',
      onClick: () => controller.edit(),
    }, t('update.back')));
  } else if (phase === 'cancelled') {
    children.push(createElement('p', { className: 'dshmu-update-note', role: 'status' }, t('update.cancelled')));
    actions.push(createElement('button', {
      type: 'button', className: 'dshmu-refresh',
      onClick: () => controller.edit(),
    }, t('update.back')));
  } else if (phase === 'unknown') {
    children.push(createElement('p', { className: 'dshmu-update-error', role: 'alert' }, t('update.unknown')));
    if (controller.canOpenPlugins()) {
      actions.push(createElement('button', {
        type: 'button', className: 'dshmu-refresh',
        onClick: () => controller.openPlugins(),
      }, t('update.openPlugins')));
    }
    actions.push(createElement('button', {
      type: 'button', className: 'dshmu-refresh',
      onClick: () => controller.close(),
    }, t('update.close')));
  }

  if ((phase === 'failed' || phase === 'cancelled') && actions.length > 0 && controller.canOpenPlugins()) {
    actions.push(createElement('button', {
      type: 'button', className: 'dshmu-refresh',
      onClick: () => controller.openPlugins(),
    }, t('update.openPlugins')));
  }
  if (actions.length > 0) children.push(createElement('div', { className: 'dshmu-update-actions' }, actions));
  if (state.logPath && phase === 'done') {
    children.push(createElement('p', { className: 'dshmu-update-log' }, t('update.log', { path: state.logPath })));
  }

  // 0.2.10：页脚 = 右侧相邻的两个按钮，顺序固定「更新来源与自定义路径」在前、「检查」在最右。
  const canRun = typeof controller.canRunCheck === 'function' ? controller.canRunCheck() : true;
  const footer: Array<ReturnType<typeof createElement> | null> = [];
  // 0.2.11：页脚只剩这两个自解释按钮，解释性 title 短句（update.sourcesButtonTip /
  // update.checkTip）随说明段落一起删除；「检查」是整页唯一的检查入口。
  footer.push(createElement('button', {
    type: 'button',
    className: 'dshmu-refresh dshmu-update-sources',
    'data-dshmu-update-action': 'sources',
    'aria-haspopup': 'dialog',
    'aria-expanded': state.sourceManagerOpen === true || state.subdialog === 'sources',
    disabled: locked,
    onClick: () => controller.openSources(),
  }, t('update.sourcesButton')));
  const checkEnabled = locked !== true && canRun === true;
  footer.push(createElement('button', {
    type: 'button',
    className: 'dshmu-refresh dshmu-update-run',
    'data-dshmu-update-action': 'check',
    'data-dshmu-check-enabled': checkEnabled ? 'true' : 'false',
    'data-dshmu-check-sources': String(state.sources.items.length),
    disabled: !checkEnabled,
    onClick: () => { void controller.runCheck(); },
  }, t('update.check')));
  children.push(createElement('div', {
    className: 'dshmu-update-footer',
    role: 'group',
    'aria-label': t('update.footerAria'),
    'data-dshmu-update-footer': 'true',
  }, footer));

  return createElement('section', {
    id: UPDATE_PANEL_ID,
    className: 'dshmu-update-panel',
    role: 'region',
    'aria-label': t('update.panelAria'),
  }, children);
}

/** 列表状态 → 文案 key（三个键都在 zh/en 里，不复用检查/预览的键）。 */
const LOCAL_VERSION_STATUS_KEYS: Record<LocalVersionStatus, string> = {
  current: 'update.statusCurrent',
  newer: 'update.statusNewer',
  older: 'update.statusOlder',
};

/** 0.2.10：显示用的判定 → 文案 key；'unknown' 是新加的一格，原有三格逐字不变。 */
const DISPLAY_VERSION_STATUS_KEYS: Record<DisplayVersionState, string> = {
  current: 'update.statusCurrent',
  newer: 'update.statusNewer',
  older: 'update.statusOlder',
  unknown: 'update.statusUnknown',
};

/** 0.2.10：一行的来源 → 说明文案 key（挂在文件路径单元格的 title 上，不新增第五列）。 */
const ROW_ORIGIN_KEYS: Record<DisplayVersionRow['origin'], string> = {
  dir: 'update.rowOriginDir',
  archive: 'update.rowOriginLocal',
  remote: 'update.rowOriginRemote',
  repo: 'update.rowOriginRepo',
};

/**
 * 0.2.11：版本表 —— 表里的每一行都只可能来自一次显式「检查」。
 * 四列（版本/状态/文件路径/操作）与全部标签逐字不变；行的版本/状态/路径/spec
 * 全部逐字来自 Host 已消毒的数据，页面不拼 spec、不自造行。
 * 三个空态各自独立：零来源（提示先添加）、有来源但没检查过、检查后没有可校验的行。
 * 「重新读取版本列表」按钮随隐式扫描一起删除：这里没有第二处能触发读取的地方。
 * 0.2.13：同一张表里加上 GitHub Releases 的列表行 —— 它们没有 spec，因此
 * · 状态那格额外带软标签（预览版/草稿），
 * · 不可安装/不比当前新的那一格不放任何控件，只放 Host 给的那几条原因，
 * · 表下面按仓库来源各挂一块「续读」区：只有 Host 给了可验证的下一页才有「加载更多」，
 *   并且它只在用户点击时才发那一笔 POST；页码是整数，客户端从不存 URL。
 */
function LocalVersionsList(props: {
  t: Translate;
  state: LocalUpdateState;
  controller: LocalUpdateController;
}) {
  const { t, state, controller } = props;
  const run = state.run;
  const channel = state.metadata;
  const info = channel === null || channel === undefined ? null : channel.info;
  const metaVersion = info !== null && isSemver(info.currentVersion) ? info.currentVersion : '';
  const currentVersion = metaVersion !== '' ? metaVersion : (run === null ? '' : run.reference);
  const knownReference = currentVersion !== '' && STRICT_SEMVER_RE.test(currentVersion);
  // 0.2.13：显示上限只有这一处，并且把被界面藏掉的行数还回来（历史可读性是 Host 分页的事）。
  const budget = displayRowBudget(run, currentVersion);
  const rows = budget.rows;
  const listings = run === null || run.listings === undefined ? [] : run.listings;
  const phase = state.phase;
  const busyInstall = phase === 'installing' || phase === 'cancelling';
  const sourceCount = state.sources.items.length;
  const lines: Array<ReturnType<typeof createElement> | null> = [];

  lines.push(createElement('div', { className: 'dshmu-update-versions-head' },
    createElement('h4', { className: 'dshmu-update-versions-title' }, t('update.versionsTitle'))));

  if (knownReference) {
    lines.push(createElement('p', {
      className: 'dshmu-update-current-version',
      'data-dshmu-running-version': currentVersion,
      'data-dshmu-running-source': metaVersion !== '' ? 'metadata' : 'check',
    }, t('update.versionsCurrent', { version: currentVersion })));
  } else {
    lines.push(createElement('p', {
      className: 'dshmu-update-current-version',
      role: 'status',
      'data-dshmu-running-version': '',
      'data-dshmu-running-source': channel === null || channel === undefined ? 'none' : channel.status,
    }, t('update.metadataUnavailable')));
  }

  const block = (marker: string, key: string, params?: Record<string, unknown>): void => {
    lines.push(createElement('p', {
      className: 'dshmu-update-empty',
      role: 'status',
      'data-dshmu-update-empty': marker,
    }, params === undefined ? t(key) : t(key, params)));
  };

  if (sourceCount === 0) {
    // 零来源：空列表 + 一句「先添加来源」。这里不渲染表格，也不渲染任何一行假数据。
    block('no-sources', 'update.emptyNoSources');
  } else if (run === null || run.status === 'idle') {
    // 有来源但一次都没检查过：仍然空表，只说明要点「检查」。
    block('await-check', 'update.emptyAwaitCheck', { count: sourceCount });
  } else {
    if (run.listingTruncated) {
      lines.push(createElement('p', {
        className: 'dshmu-update-note',
        role: 'status',
        'data-dshmu-versions-truncated': 'true',
      }, t('update.versionsTruncated')));
    }
    if (run.dropped > 0) {
      // 只报数量：被丢弃的原始内容绝不进 DOM。
      lines.push(createElement('p', {
        className: 'dshmu-update-note',
        role: 'status',
        'data-dshmu-versions-dropped': String(run.dropped),
      }, t('update.versionsDropped', { count: run.dropped })));
    }
    if (budget.hidden > 0) {
      // 0.2.13：界面显示上限 ≠ 没有这些版本。说还欠多少行，而不是假装列表到此为止。
      lines.push(createElement('p', {
        className: 'dshmu-update-note',
        role: 'status',
        'data-dshmu-rows-hidden': String(budget.hidden),
      }, t('update.rowsHidden', { count: budget.hidden, max: VERSIONS_MAX_ROWS })));
    }
    if (rows.length === 0) {
      block('no-results', 'update.versionsEmpty');
    } else {
      lines.push(createElement('table', {
        className: 'dshmu-update-versions',
        'data-dshmu-versions-rows': String(rows.length),
        'aria-label': t('update.versionsRowAria'),
      },
        createElement('thead', null, createElement('tr', null,
          createElement('th', { scope: 'col' }, t('update.colVersion')),
          createElement('th', { scope: 'col' }, t('update.colStatus')),
          createElement('th', { scope: 'col' }, t('update.colPath')),
          createElement('th', { scope: 'col', className: 'dshmu-update-action' }, t('update.colAction')))),
        createElement('tbody', null, rows.map((row) => {
          const entry = row.entry;
          const release = row.release;
          const isRelease = release !== null;
          const selected = !isRelease && entry !== null
            && state.selectedPath !== null && state.selectedPath === row.path;
          const inFlow = selected && (phase === 'checking' || phase === 'confirm' || phase === 'installing');
          const fromDir = !isRelease && row.origin === 'dir';
          let action: ReturnType<typeof createElement> | null = null;
          if (isRelease && release !== null) {
            // 0.2.13：仓库列表行永远没有 spec —— 安装入口只给「Host 说可安装 + 客户端 hard 码闸
            // 通过 + 确实比正在运行的版本新」的那一格，并且它先走一次 release-preview 再谈确认。
            if (row.installable && entry === null) {
              action = createElement('button', {
                type: 'button',
                className: 'dshmu-refresh dshmu-update-install',
                'data-dshmu-install-status': 'newer',
                'data-dshmu-install-origin': 'repo',
                'data-dshmu-install-channel': 'release-preview',
                'data-dshmu-install-target': release.tag,
                'data-dshmu-source-value': row.sourceValue,
                'aria-haspopup': 'dialog',
                disabled: busyInstall || inFlow,
                title: t('update.installReleaseTip', { repo: release.sourceValue, tag: release.tag }),
                onClick: () => { void controller.installRelease(release); },
              }, t('update.installAction'));
            } else {
              // 不可安装 / 不比当前新：这一格什么都没有，只有那一行原因短句。
              action = null;
            }
          } else if (entry !== null && row.state === 'current') {
            // 正在运行的那一版：唯一入口仍在，但它被禁用，也没有 onClick。
            action = createElement('button', {
              type: 'button',
              className: 'dshmu-refresh dshmu-update-install',
              'data-dshmu-install-status': 'current',
              'data-dshmu-install-origin': row.origin,
              'data-dshmu-source-value': row.sourceValue,
              disabled: true,
              title: t('update.installCurrentTip', { version: row.version }),
            }, t('update.installAction'));
          } else if (entry === null || row.state === 'unknown') {
            // 没有运行版本可参照，无从判定新旧：宁可禁用，什么都不做。
            action = createElement('button', {
              type: 'button',
              className: 'dshmu-refresh dshmu-update-install',
              'data-dshmu-install-status': 'unknown',
              'data-dshmu-install-origin': row.origin,
              'data-dshmu-source-value': row.sourceValue,
              disabled: true,
              title: t('update.installUnknownTip', { version: row.version }),
            }, t('update.installAction'));
          } else if (row.state === 'older') {
            // 较旧：只打开官方回滚说明子弹窗，绝不预览、绝不安装、绝不降级。
            action = createElement('button', {
              type: 'button',
              className: 'dshmu-refresh dshmu-update-install',
              'data-dshmu-install-status': 'older',
              'data-dshmu-install-origin': row.origin,
              'data-dshmu-source-value': row.sourceValue,
              'aria-haspopup': 'dialog',
              disabled: busyInstall,
              title: t('update.installOlderTip', { version: row.version }),
              onClick: () => { controller.showRollback(entry); },
            }, t('update.installAction'));
          } else if (fromDir) {
            // 目录列表里的可更新行：仍走「预览 → 显式确认」，本按钮自身不装任何东西。
            action = createElement('button', {
              type: 'button',
              className: 'dshmu-refresh dshmu-update-install',
              'data-dshmu-install-status': 'newer',
              'data-dshmu-install-origin': row.origin,
              'data-dshmu-install-channel': 'preview',
              'data-dshmu-install-target': entry.version,
              'data-dshmu-source-value': row.sourceValue,
              'aria-haspopup': 'dialog',
              disabled: busyInstall || inFlow,
              title: t('update.installNewerTip', { version: entry.version }),
              onClick: () => { void controller.installVersion(entry); },
            }, t('update.installAction'));
          } else {
            // 本轮 Host 权威回执行：不再重复请求，只打开确认子弹窗。
            action = createElement('button', {
              type: 'button',
              className: 'dshmu-refresh dshmu-update-install',
              'data-dshmu-install-status': 'newer',
              'data-dshmu-install-origin': row.origin,
              'data-dshmu-install-channel': 'checked',
              'data-dshmu-install-target': entry.version,
              'data-dshmu-source-value': row.sourceValue,
              'aria-haspopup': 'dialog',
              disabled: busyInstall || inFlow,
              title: t('update.installNewerTip', { version: entry.version }),
              onClick: () => { controller.installMerged(entry); },
            }, t('update.installAction'));
          }
          const statusLabel = t(DISPLAY_VERSION_STATUS_KEYS[row.state]);
          const soft = release !== null ? releaseSoftLabels(release, t) : [];
          const blocked = release !== null && row.installable !== true;
          const reasons = release !== null ? releaseReasonText(release.reasons, t) : '';
          return createElement('tr', {
            key: row.key,
            className: selected ? 'dshmu-update-version-row is-selected' : 'dshmu-update-version-row',
            'data-dshmu-version': row.version,
            'data-dshmu-status': row.state,
            'data-dshmu-origin': row.origin,
            'data-dshmu-source-value': row.sourceValue,
            'data-dshmu-selected': selected ? 'true' : 'false',
            ...(release === null ? {} : {
              'data-dshmu-release-tag': release.tag,
              'data-dshmu-release-installable': release.installable ? 'true' : 'false',
              'data-dshmu-release-row-installable': row.installable ? 'true' : 'false',
              'data-dshmu-release-prerelease': release.prerelease ? 'true' : 'false',
              'data-dshmu-release-draft': release.draft ? 'true' : 'false',
              'data-dshmu-release-reasons': release.reasons.join(','),
            }),
          },
            createElement('td', { className: 'dshmu-update-version' }, row.version),
            createElement('td', {
              className: 'dshmu-update-flag',
              'data-dshmu-status': row.state,
            }, statusLabel, ...(soft.length > 0
              ? [createElement('span', {
                key: 'soft',
                className: 'dshmu-release-soft',
                'data-dshmu-release-soft': soft.join(','),
              }, ' · ' + soft.join(' · '))]
              : [])),
            createElement('td', {
              className: 'dshmu-update-file',
              title: blocked && reasons !== ''
                ? t(ROW_ORIGIN_KEYS[row.origin]) + ' — ' + reasons
                : t(ROW_ORIGIN_KEYS[row.origin]),
            }, row.path),
            createElement('td', {
              // 只有「原因短句」这种文字格才允许换行；按钮那一格保持原来的窄列语义。
              className: action === null
                ? 'dshmu-update-action dshmu-update-action--text' : 'dshmu-update-action',
            }, action === null
              ? createElement('span', {
                className: 'dshmu-release-blocked',
                'data-dshmu-release-blocked': 'true',
                title: reasons === '' ? t('update.releaseBlocked') : reasons,
              }, t('update.releaseBlocked'), reasons === '' ? null
                : createElement('span', {
                  key: 'reasons', className: 'dshmu-release-reasons',
                }, ' · ' + reasons))
              : action));
        }))));
      // 行数在表格外再播报一次：读屏用户不必数行。
      lines.push(createElement('p', {
        className: 'dshmu-update-note',
        role: 'status',
        'data-dshmu-rows-count': String(rows.length),
      }, t('update.rowsCount', { count: rows.length })));
    }

    // 0.2.13：分页续读 —— 一条仓库来源一块，只在 Host 给了可验证的下一页时出现。
    // 客户端从不保存 Host 回显的任何 URL，这里也只有整数页码；不自动点、不自动读。
    for (let index = 0; index < listings.length; index += 1) {
      const listing = listings[index];
      const canMore = controller.canLoadMore(listing.repo);
      lines.push(createElement('div', {
        className: 'dshmu-release-more',
        role: 'group',
        'aria-label': t('update.releaseMoreAria', { repo: listing.repo }),
        'data-dshmu-release-repo': listing.repo,
        'data-dshmu-release-loaded': String(listing.loadedPages.length),
        'data-dshmu-release-pages': String(listing.maxPages),
        'data-dshmu-release-pagination': listing.pagination,
        'data-dshmu-release-next': listing.next === null ? '' : String(listing.next),
      },
        createElement('p', {
          className: 'dshmu-update-note',
          role: 'status',
          'data-dshmu-release-progress': listing.status,
        }, listing.status === 'loading'
          ? t('update.releaseLoading', { repo: listing.repo, page: listing.next === null ? 0 : listing.next })
          : t('update.releaseLoaded', {
            repo: listing.repo,
            pages: String(listing.loadedPages.length),
            rows: String(listing.rows.length),
          })),
        ...(listing.status === 'error' && listing.error !== null
          ? [createElement('p', {
            key: 'err',
            className: 'dshmu-update-error',
            role: 'alert',
            'data-dshmu-release-error': listing.error.code,
          }, releaseFailureText(listing.error, t))]
          : []),
        ...(listing.next === null
          ? [createElement('p', {
            key: 'end',
            className: 'dshmu-update-note',
            role: 'status',
            'data-dshmu-release-end': releaseEndState(listing),
            'data-dshmu-release-last-page': String(listing.loadedPages.length > 0
              ? Math.max.apply(null, listing.loadedPages) : 0),
          }, releaseEndText(listing, t))]
          : [createElement('button', {
            key: 'more',
            type: 'button',
            className: 'dshmu-refresh dshmu-release-load-more',
            'data-dshmu-release-action': 'load-more',
            'data-dshmu-release-value': listing.repo,
            'data-dshmu-release-page': String(listing.next),
            disabled: busyInstall || canMore !== true,
            onClick: () => { void controller.loadMoreReleases(listing.repo); },
          }, t('update.loadMore', { repo: listing.repo, page: String(listing.next) }))]),
        ...(listing.rate !== null
          ? [createElement('p', {
            key: 'rate',
            className: 'dshmu-update-note',
            role: 'status',
            'data-dshmu-release-rate': 'true',
            'data-dshmu-release-remaining': listing.rate.remaining === null ? '' : String(listing.rate.remaining),
            'data-dshmu-release-limit': listing.rate.limit === null ? '' : String(listing.rate.limit),
          }, t('update.releaseRateInfo', {
            remaining: listing.rate.remaining === null ? '?' : String(listing.rate.remaining),
            limit: listing.rate.limit === null ? '?' : String(listing.rate.limit),
          }))]
          : [])));
    }
  }

  return createElement('section', {
    className: 'dshmu-update-versions-block',
    role: 'group',
    'aria-label': t('update.versionsTitle'),
    'data-dshmu-versions-state': run === null ? 'idle' : run.status,
    'data-dshmu-versions-rows': String(rows.length),
    'data-dshmu-versions-hidden': String(budget.hidden),
    'data-dshmu-releases-listings': String(listings.length),
    'data-dshmu-sources-count': String(sourceCount),
  }, lines);
}
/** 弹窗容器只需要这三项能力（真实 DOM 或测试里的替身都满足）。 */
interface DialogSurfaceLike {
  focus?: () => void;
  querySelectorAll?: (selector: string) => ArrayLike<unknown>;
  ownerDocument?: { activeElement?: unknown } | null;
}

interface DialogKeyDownLike {
  key?: string;
  shiftKey?: boolean;
  target?: unknown;
  preventDefault?: () => void;
}

/** 弹窗内当前可聚焦的元素（顺序 = DOM 顺序，禁用项已被选择器排除）。 */
function focusableElements(container: DialogSurfaceLike | null): unknown[] {
  if (!container || typeof container.querySelectorAll !== 'function') return [];
  const found = container.querySelectorAll(FOCUSABLE_SELECTOR);
  const items: unknown[] = [];
  if (!found) return items;
  const length = Number((found as { length?: unknown }).length) || 0;
  for (let index = 0; index < length; index += 1) items.push(found[index]);
  return items;
}

/** 当前焦点：优先容器的 ownerDocument，其次全局 document（测试可注入）。 */
function currentFocusElement(container: DialogSurfaceLike | null): unknown {
  const owner = container ? container.ownerDocument : null;
  if (owner && Object.prototype.hasOwnProperty.call(owner, 'activeElement')) {
    return owner.activeElement === undefined ? null : owner.activeElement;
  }
  const doc = typeof document !== 'undefined' ? document : null;
  if (doc && Object.prototype.hasOwnProperty.call(doc, 'activeElement')) {
    return doc.activeElement === undefined ? null : doc.activeElement;
  }
  return null;
}

/**
 * 0.2.7：弹窗的键盘契约。
 * - Escape：`canClose` 为真才关闭（安装/取消中为假 → 完全无反应）；
 * - Tab / Shift+Tab：焦点在弹窗内第一个与最后一个可聚焦元素之间绕圈；
 * - 其它键一律不拦截，输入框照常打字。
 * @param event - 键盘事件（只需 key/shiftKey/preventDefault）。
 * @param container - 弹窗容器元素或其测试替身。
 * @param canClose - 此刻是否允许关闭。
 * @param onClose - 关闭动作。
 * @returns 是否已由本函数处理（便于测试断言）。
 */
function dialogKeydown(
  event: DialogKeyDownLike,
  container: DialogSurfaceLike | null,
  canClose: boolean,
  onClose: () => void,
): boolean {
  const prevent = (): void => {
    if (typeof event.preventDefault === 'function') event.preventDefault();
  };
  if (event.key === 'Escape') {
    prevent();
    if (!canClose) return true;
    onClose();
    return true;
  }
  if (event.key !== 'Tab') return false;
  const items = focusableElements(container);
  if (items.length === 0) {
    prevent();
    return true;
  }
  const first = items[0];
  const last = items[items.length - 1];
  const active = currentFocusElement(container);
  if (event.shiftKey === true) {
    if (active === first || active === container || active === null) {
      prevent();
      const focus = (last as { focus?: () => void }).focus;
      if (typeof focus === 'function') focus.call(last);
    }
    return true;
  }
  if (active === last) {
    prevent();
    const focus = (first as { focus?: () => void }).focus;
    if (typeof focus === 'function') focus.call(first);
  }
  return true;
}

/**
 * 0.2.10：子弹窗共用的模态壳（确认、回滚、来源管理三层都用它）。
 * 与主弹窗同一套键盘/焦点契约，但作用域只在它自己那一层：
 * - 挂载即接管焦点，卸载即归还给打开它的那个元素（通常是某一行的「安装」按钮）；
 * - Esc 只在 canClose 时关闭这一层，主弹窗保持挂载（列表滚动位置与行都不重建）；
 * - Tab 在子弹窗内圈定；点到自己的遮罩只关这一层；
 * - 遮罩 z-index 高于主弹窗（见 STYLE_TEXT），主弹窗在子弹窗打开期间被 inert。
 * 0.2.13 两处扩展（都为「本地浏览」那第三层服务）：
 * - `descId` 可以省略：说明段落被删掉之后不留悬空的 aria-describedby（与 0.2.11
 *   处理主弹窗说明块的做法同一口径）；
 * - `inactive`：这一层之上还叠了一层时，自己跟着 inert —— 键盘与遮罩都不再参与，
 *   但内容保持挂载（已填的草稿、已列出的那一页都在）。
 */
function SubDialogSurface(props: {
  t: Translate;
  modalClass: string;
  layer: SubDialogKind;
  titleId: string;
  titleText: string;
  descId?: string | null;
  inactive?: boolean;
  canClose: boolean;
  onClose: () => void;
  children: Array<ReturnType<typeof createElement> | null>;
}) {
  const t = props.t;
  const dialogRef = useRef<DialogSurfaceLike | null>(null);
  const restoreRef = useRef<unknown>(null);

  useEffect(() => {
    const container = dialogRef.current;
    if (container && typeof container.focus === 'function') {
      try {
        container.focus();
      } catch (_error) {
        /* 没有布局的测试环境里 focus 可能是空的。 */
      }
    }
    return () => {
      const previous = restoreRef.current as { focus?: () => void } | null;
      restoreRef.current = null;
      if (previous && typeof previous.focus === 'function') {
        try {
          previous.focus();
        } catch (_error) {
          /* 归还失败不影响任何数据。 */
        }
      }
    };
  }, []);

  const attemptClose = (): void => {
    if (!props.canClose) return;
    props.onClose();
  };
  const inactive = props.inactive === true;

  return createElement('div', {
    className: 'dshmu-subdialog-backdrop',
    'data-dshmu-subdialog-state': props.canClose ? 'open' : 'open-busy',
    'data-dshmu-subdialog-layer': props.layer,
    'data-dshmu-subdialog-inactive': inactive ? 'true' : 'false',
    onMouseDown: (event: { target?: unknown } | null) => {
      // 只有点在自己这层的遮罩本身（而不是内容）上才关闭；背景那层的遮罩碰不到。
      if (inactive) return;
      if (!event || event.target !== dialogRef.current) return;
      attemptClose();
    },
  }, createElement('div', {
    ref: (element: DialogSurfaceLike | null) => {
      dialogRef.current = element;
      if (element === null) return;
      const doc = typeof document !== 'undefined' ? document : null;
      const active = doc && Object.prototype.hasOwnProperty.call(doc, 'activeElement')
        ? doc.activeElement : null;
      if (restoreRef.current === null && active !== undefined) restoreRef.current = active;
    },
    className: 'dshmu-dialog dshmu-subdialog ' + props.modalClass,
    role: 'dialog',
    'aria-modal': true,
    'aria-labelledby': props.titleId,
    // 0.2.13：没有说明段落就不挂 aria-describedby（悬空引用比少一个引用更糟）。
    ...(props.descId ? { 'aria-describedby': props.descId } : {}),
    tabIndex: -1,
    'data-dshmu-subdialog': props.layer,
    ...(inactive ? { inert: '', 'data-dshmu-dialog-inactive': 'true' } : {}),
    onKeyDown: (event: DialogKeyDownLike) => {
      if (inactive) return;
      dialogKeydown(event, dialogRef.current, props.canClose, attemptClose);
    },
  },
    createElement('div', { className: 'dshmu-update-head' },
      createElement('h4', { id: props.titleId, className: 'dshmu-update-title' }, props.titleText),
      createElement('button', {
        type: 'button',
        className: 'dshmu-update-close dshmu-subdialog-close',
        'data-dshmu-subdialog-action': 'close',
        'aria-label': t('update.subdialogCloseTip'),
        disabled: !props.canClose || inactive,
        onClick: () => attemptClose(),
      }, '×')),
    props.children));
}

/** 0.2.13：宿主机归档路径的展示用文件名（只截最后一段，不拼、不解析、不访问文件系统）。 */
function archiveBaseName(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? path : path.slice(slash + 1);
}

/**
 * 0.2.13：来源管理子弹窗 —— 每行一条已保存地址（目录 / 归档 / 远程 / GitHub 仓库），
 * 行右侧一个「编辑」＋一个「删除」，下面一行「输入框 + 本地浏览 + 添加」。
 *
 * 按用户要求整块删掉三处说明性内容：顶部那段长说明、中间那组「宿主机允许目录」的内联清单、
 * 底部那句删除说明。删完不留悬空引用：输入框的 aria-describedby 指向还在的那行短提示，
 * 这一层不再挂 aria-describedby（与 0.2.11 处理主弹窗说明块同一口径）。界面只剩能点的东西。
 *
 * add/edit/delete/open/close 以及「本地浏览」这一层的开关本身全部零网络：只碰内存与 localStorage。
 * 允许目录不再内联铺开 —— 要看目录里有什么，得在「本地浏览」那一层对某一条点「列出」（见 SourceBrowseDialog）。
 */
function SourceManagerDialog(props: {
  t: Translate;
  state: LocalUpdateState;
  controller: LocalUpdateController;
}) {
  const { t, state, controller } = props;
  const sources = state.sources;
  const busy = state.phase === 'installing' || state.phase === 'cancelling';
  // 0.2.13：草稿住在控制器状态里，唯一的原因是叠在上面的选择层要能把它回填一次。
  const draft = state.draft;
  const [editing, setEditing] = useState('');
  const editingIndex = state.editingSource;
  const browseOpen = state.subdialog === 'browse';

  const submit = (): void => {
    if (busy) return;
    // 收下了才清空（清空在 controller.addSource 里做）；被拒时草稿原文留着方便改。
    controller.addSource(draft);
  };
  const saveEdit = (index: number): void => {
    if (busy) return;
    if (controller.updateSource(index, editing) === null) setEditing('');
  };

  const body: Array<ReturnType<typeof createElement> | null> = [];

  body.push(createElement('div', {
    className: 'dshmu-source-add',
    'data-dshmu-source-block': 'add',
  },
    createElement('label', { className: 'dshmu-update-label', htmlFor: SOURCE_INPUT_ID },
      t('update.sourceLabel')),
    createElement('input', {
      id: SOURCE_INPUT_ID,
      type: 'text',
      className: 'dshmu-update-path dshmu-source-input',
      value: draft,
      placeholder: t('update.sourcePlaceholder'),
      disabled: busy,
      spellCheck: false,
      autoComplete: 'off',
      'aria-describedby': UPDATE_HINT_ID,
      'aria-expanded': browseOpen,
      'data-dshmu-source': 'draft',
      onChange: (event: { currentTarget: { value: string } }) => controller.setDraft(event.currentTarget.value),
      onKeyDown: (event: { key?: string; preventDefault?: () => void }) => {
        if (event.key !== 'Enter' || busy) return;
        if (typeof event.preventDefault === 'function') event.preventDefault();
        submit();
      },
    }),
    // 0.2.13：唯一的浏览入口，夹在输入框与「添加」之间。它只打开选择层，自己什么都不提交。
    createElement('button', {
      type: 'button',
      className: 'dshmu-refresh dshmu-source-browse-btn',
      'data-dshmu-source-action': 'browse',
      'aria-haspopup': 'dialog',
      'aria-expanded': browseOpen,
      disabled: busy,
      onClick: () => {
        if (browseOpen) controller.closeBrowse();
        else controller.openBrowse();
      },
    }, t('update.sourceBrowse')),
    createElement('button', {
      type: 'button',
      className: 'dshmu-refresh dshmu-source-add-btn',
      'data-dshmu-source-action': 'add',
      disabled: busy,
      onClick: () => submit(),
    }, t('update.sourceAdd'))));
  // 草稿只被读成字符串：识别不发请求、不 stat、也不改任何提交目标。
  const draftKind = classifyUpdateSource(draft).kind;
  const draftHintKey = draftKind === 'remote'
    ? 'update.sourceHintRemote'
    : draftKind === 'dir' ? 'update.sourceHintDir'
      : draftKind === 'archive' ? 'update.sourceHintLocal'
        : draftKind === 'repo' ? 'update.sourceHintRepo' : 'update.sourceHint';
  body.push(createElement('p', {
    id: UPDATE_HINT_ID,
    className: 'dshmu-update-hint dshmu-source-hint',
    'data-dshmu-hint': draftKind,
  }, t(draftHintKey)));

  if (sources.error !== null) {
    body.push(createElement('p', {
      className: 'dshmu-update-error dshmu-source-error',
      role: 'alert',
      'data-dshmu-source-error': sources.error,
    }, sourceErrorText(sources.error, t)));
  }

  if (sources.items.length === 0) {
    body.push(createElement('p', {
      className: 'dshmu-update-note dshmu-source-empty',
      'data-dshmu-source-count': '0',
    }, t('update.sourcesEmpty')));
  } else {
    const rows: Array<ReturnType<typeof createElement>> = [];
    for (let index = 0; index < sources.items.length; index += 1) {
      const item = sources.items[index];
      const kind = sourceKindOf(item);
      const kindKey = kind === 'dir' ? 'update.sourceKindDir'
        : kind === 'remote' ? 'update.sourceKindRemote'
          : kind === 'repo' ? 'update.sourceKindRepo' : 'update.sourceKindArchive';
      const controls: Array<ReturnType<typeof createElement> | null> = [];
      if (editingIndex === index) {
        controls.push(createElement('input', {
          type: 'text',
          className: 'dshmu-update-path dshmu-source-edit-input',
          // 进入编辑态时预填当前值（本地草稿还没动过时就用行原值）。
          value: editing === '' ? item : editing,
          disabled: busy,
          spellCheck: false,
          autoComplete: 'off',
          'aria-label': t('update.sourceEditAria', { index: index + 1 }),
          'data-dshmu-source': 'editing',
          'data-dshmu-source-index': String(index),
          onChange: (event: { currentTarget: { value: string } }) => setEditing(event.currentTarget.value),
          onKeyDown: (event: { key?: string; preventDefault?: () => void }) => {
            if (event.key !== 'Enter' || busy) return;
            if (typeof event.preventDefault === 'function') event.preventDefault();
            saveEdit(index);
          },
        }));
        controls.push(createElement('button', {
          type: 'button',
          className: 'dshmu-refresh dshmu-source-edit-save',
          'data-dshmu-source-action': 'edit-save',
          'data-dshmu-source-index': String(index),
          disabled: busy,
          onClick: () => saveEdit(index),
        }, t('update.sourceEditSave')));
        controls.push(createElement('button', {
          type: 'button',
          className: 'dshmu-refresh dshmu-source-edit-cancel',
          'data-dshmu-source-action': 'edit-cancel',
          'data-dshmu-source-index': String(index),
          onClick: () => { setEditing(''); controller.cancelEditSource(); },
        }, t('update.sourceEditCancel')));
      } else {
        controls.push(createElement('button', {
          type: 'button',
          className: 'dshmu-refresh dshmu-source-edit',
          'data-dshmu-source-action': 'edit',
          'data-dshmu-source-index': String(index),
          'aria-label': t('update.sourceEditAria', { index: index + 1 }),
          disabled: busy,
          onClick: () => { setEditing(item); controller.startEditSource(index); },
        }, t('update.sourceEdit')));
        controls.push(createElement('button', {
          type: 'button',
          className: 'dshmu-refresh dshmu-source-delete',
          'data-dshmu-source-action': 'delete',
          'data-dshmu-source-index': String(index),
          'aria-label': t('update.sourceDeleteAria', { index: index + 1 }),
          disabled: busy,
          onClick: () => { setEditing(''); controller.removeSource(index); },
        }, t('update.sourceDelete')));
      }
      rows.push(createElement('li', {
        key: 'source:' + index + ':' + item,
        className: 'dshmu-source-row',
        'data-dshmu-source-row': String(index),
        'data-dshmu-source-kind': kind === null ? 'invalid' : kind,
        'data-dshmu-source-value': item,
      },
        createElement('span', { className: 'dshmu-source-kind' }, t(kindKey)),
        createElement('span', { className: 'dshmu-source-value', title: item }, item),
        ...controls));
    }
    body.push(createElement('ul', {
      className: 'dshmu-source-list',
      'data-dshmu-source-list': 'true',
      'data-dshmu-source-count': String(sources.items.length),
      'aria-label': t('update.sourcesListAria'),
    }, rows));
  }

  body.push(createElement('p', {
    className: 'dshmu-update-note dshmu-source-count',
    'data-dshmu-source-count': String(sources.items.length),
    'data-dshmu-source-max': String(SOURCE_MAX_ITEMS),
  }, t('update.sourcesCount', { count: sources.items.length, max: SOURCE_MAX_ITEMS })));
  if (sources.truncated) {
    body.push(createElement('p', { className: 'dshmu-update-note', role: 'status' },
      t('update.sourcesTruncated', { max: SOURCE_MAX_ITEMS })));
  }
  if (sources.dropped > 0) {
    // 只报数量：被丢弃的存储原文绝不进 DOM。
    body.push(createElement('p', {
      className: 'dshmu-update-note',
      role: 'status',
      'data-dshmu-source-dropped': String(sources.dropped),
    }, t('update.sourcesDropped', { count: sources.dropped })));
  }
  if (sources.available !== true) {
    body.push(createElement('p', {
      className: 'dshmu-update-note',
      role: 'status',
      'data-dshmu-source-available': 'false',
    }, t('update.sourcesVolatile')));
  }
  body.push(createElement('div', { className: 'dshmu-update-actions' },
    createElement('button', {
      type: 'button',
      className: 'dshmu-refresh dshmu-source-done',
      'data-dshmu-source-action': 'done',
      onClick: () => controller.closeSources(),
    }, t('update.sourcesDone'))));

  return createElement(SubDialogSurface, {
    t,
    modalClass: 'dshmu-source-manager',
    layer: 'sources',
    titleId: SOURCE_MANAGER_TITLE_ID,
    titleText: t('update.sourcesTitle'),
    // 0.2.13：顶部说明段落整块删除，这一层不再挂 aria-describedby（0.2.11 主弹窗同处理）。
    inactive: browseOpen,
    canClose: !busy,
    onClose: () => controller.closeSources(),
    children: body,
  });
}

/**
 * 0.2.13：「本地浏览」层 —— 在 DSH 宿主机上挑一条已经校验过的归档，
 * 然后**只回填**进来源管理那个输入框；添加仍然是用户自己的那一次点击。
 *
 * 这一层的边界（与 Host 的显式发现口径一字对齐，没留任何「方便」的口子）：
 * - 候选目录只来自不扫描的元数据 allowedRoots；界面上没有任意路径输入，也没有文件树；
 * - 打开这一层零请求：不列目录、不 stat、不预取；
 * - 只有对某一行点「列出」才发那一笔既有的 GET local-update/versions?dir=<该目录>；
 *   一次一笔、迟到丢弃、不重试、不排定时器；不在 allowedRoots 里的路径在本地就被拒掉；
 * - 列出的行是 Host 已经逐个校验过的本包归档（path/spec/name/version 全部来自 Host 回执）；
 * - 「选用」= 只写草稿；这里永不 addSource、永不 preview、永不安装，也永不上传任何文件；
 * - 关闭/Esc：草稿一字不改，焦点归还给打开它的「本地浏览」按钮。
 */
function SourceBrowseDialog(props: {
  t: Translate;
  state: LocalUpdateState;
  controller: LocalUpdateController;
}) {
  const { t, state, controller } = props;
  const busy = state.phase === 'installing' || state.phase === 'cancelling';
  const browse = state.browse;
  const metaInfo = state.metadata === null || state.metadata === undefined
    ? null : state.metadata.info;
  const roots = metaInfo !== null && Array.isArray(metaInfo.allowedRoots)
    ? metaInfo.allowedRoots : [];

  const body: Array<ReturnType<typeof createElement> | null> = [];
  body.push(createElement('p', {
    id: SOURCE_BROWSE_DESC_ID,
    className: 'dshmu-update-hint',
  }, t('update.browseDesc')));

  if (roots.length === 0) {
    // 没有允许的目录可列：这是 Host 的事实，不是本页的错误，更不是「扫一次就有了」。
    const channel = state.metadata;
    const unavailable = channel !== null && channel !== undefined && channel.status === 'error';
    body.push(createElement('p', {
      className: 'dshmu-update-empty dshmu-browse-empty',
      role: 'status',
      'data-dshmu-browse-roots': '0',
      'data-dshmu-browse-metadata': unavailable ? 'error'
        : (channel === null || channel === undefined ? 'none' : channel.status),
    }, unavailable ? t('update.metadataUnavailable') : t('update.browseNoRoots')));
  } else {
    const items: Array<ReturnType<typeof createElement>> = [];
    for (let index = 0; index < roots.length; index += 1) {
      const root = roots[index];
      const active = browse.root === root.path;
      items.push(createElement('li', {
        key: 'root:' + root.path,
        className: 'dshmu-browse-row',
        'data-dshmu-browse-root': root.path,
        'data-dshmu-suggest-origin': root.origin,
        'data-dshmu-browse-active': active ? 'true' : 'false',
      },
        createElement('span', { className: 'dshmu-source-value', title: root.path }, root.path),
        createElement('span', { className: 'dshmu-suggest-origin' },
          t('update.suggestOrigin.' + root.origin)),
        createElement('button', {
          type: 'button',
          className: 'dshmu-refresh dshmu-browse-list',
          'data-dshmu-browse-action': 'list',
          'data-dshmu-browse-value': root.path,
          disabled: busy || browse.status === 'loading',
          'aria-label': t('update.browseListAria', { path: root.path }),
          onClick: () => { controller.listBrowseRoot(root.path); },
        }, t('update.browseList'))));
    }
    body.push(createElement('ul', {
      className: 'dshmu-browse-roots',
      'data-dshmu-browse-roots': String(roots.length),
      'aria-label': t('update.browseRootsAria'),
    }, items));
  }

  // 下面这一块只服务「刚点过列出的那一个目录」；没列过就彻底空着，不预先占任何数据。
  if (browse.status !== 'idle' && browse.root !== '') {
    body.push(createElement('p', {
      className: 'dshmu-browse-target',
      role: 'status',
      'data-dshmu-browse-status': browse.status,
      'data-dshmu-browse-dir': browse.root,
    }, browse.status === 'loading'
      ? t('update.browseLoading', { path: browse.root })
      : t('update.browseListed', { path: browse.root })));
    if (browse.status === 'error' && browse.error !== null) {
      body.push(createElement('p', {
        className: 'dshmu-update-error dshmu-browse-error',
        role: 'alert',
        'data-dshmu-browse-error': browse.error.code,
      }, versionsErrorText(browse.error, t)));
    }
    if (browse.reason === 'disabled') {
      body.push(createElement('p', {
        className: 'dshmu-update-note dshmu-browse-disabled',
        role: 'status',
        'data-dshmu-browse-reason': 'disabled',
      }, t('update.listFailedDisabled')));
    }
    if (browse.status === 'ready') {
      if (browse.rows.length === 0) {
        body.push(createElement('p', {
          className: 'dshmu-update-empty dshmu-browse-none',
          role: 'status',
          'data-dshmu-browse-rows': '0',
        }, t('update.browseNone')));
      } else {
        const rows: Array<ReturnType<typeof createElement>> = [];
        for (let index = 0; index < browse.rows.length; index += 1) {
          const row = browse.rows[index];
          rows.push(createElement('li', {
            key: 'archive:' + row.path,
            className: 'dshmu-browse-file',
            'data-dshmu-browse-file': row.path,
            'data-dshmu-browse-version': row.version,
          },
            createElement('span', { className: 'dshmu-browse-file-name', title: row.path },
              archiveBaseName(row.path)),
            createElement('button', {
              type: 'button',
              className: 'dshmu-refresh dshmu-browse-choose',
              'data-dshmu-browse-action': 'choose',
              'data-dshmu-browse-value': row.path,
              disabled: busy,
              'aria-label': t('update.browseChooseAria', { path: row.path }),
              onClick: () => { controller.useBrowseArchive(row.path); },
            }, t('update.browseChoose'))));
        }
        body.push(createElement('ul', {
          className: 'dshmu-browse-files',
          'data-dshmu-browse-rows': String(browse.rows.length),
          'aria-label': t('update.browseFilesAria'),
        }, rows));
      }
      if (browse.truncated === true) {
        body.push(createElement('p', {
          className: 'dshmu-update-note',
          role: 'status',
          'data-dshmu-browse-truncated': 'true',
        }, t('update.versionsTruncated')));
      }
      if (browse.dropped > 0) {
        // 只报数量：被丢掉的原始内容绝不进 DOM。
        body.push(createElement('p', {
          className: 'dshmu-update-note',
          role: 'status',
          'data-dshmu-browse-dropped': String(browse.dropped),
        }, t('update.versionsDropped', { count: browse.dropped })));
      }
      body.push(createElement('p', {
        className: 'dshmu-update-hint dshmu-browse-fillnote',
        role: 'status',
        'data-dshmu-browse-fill': 'draft-only',
      }, t('update.browseFillNote')));
    }
  }

  body.push(createElement('div', { className: 'dshmu-update-actions' },
    createElement('button', {
      type: 'button',
      className: 'dshmu-refresh dshmu-browse-cancel',
      'data-dshmu-browse-action': 'cancel',
      onClick: () => controller.closeBrowse(),
    }, t('update.browseCancel'))));

  return createElement(SubDialogSurface, {
    t,
    modalClass: 'dshmu-source-browse',
    layer: 'browse',
    titleId: SOURCE_BROWSE_TITLE_ID,
    titleText: t('update.browseTitle'),
    descId: SOURCE_BROWSE_DESC_ID,
    canClose: !busy,
    onClose: () => controller.closeBrowse(),
    children: body,
  });
}

/**
 * 0.2.10：确认本地更新的独立子弹窗。内容仍是 0.2.2 起那份 Host 权威回执
 * （name/version/spec），绝不回显用户输入的地址原文；安装 RPC 只在
 * 「确认更新」之后收到那份经校验的本机 spec。关闭这一层 = 放弃这次确认。
 */
function UpdateConfirmDialog(props: {
  t: Translate;
  state: LocalUpdateState;
  controller: LocalUpdateController;
}) {
  const { t, state, controller } = props;
  const preview = state.preview;
  if (preview === null) return null;
  const busy = state.phase === 'installing' || state.phase === 'cancelling';
  const body: Array<ReturnType<typeof createElement> | null> = [];
  // 0.2.13：仓库通道的确认区多两行身份（repo@tag 与校验和依据），仍然只显示 Host 的回执，
  // 绝不回显用户输入的原始串，也绝不因为「确认」两个字之外再多做一次请求。
  const repoSource = preview.origin === 'repo' && preview.repoSource !== undefined
    ? preview.repoSource : null;
  body.push(createElement('div', {
    className: 'dshmu-update-preview',
    'data-dshmu-origin': preview.origin === 'remote' ? 'remote'
      : (preview.origin === 'repo' ? 'repo' : 'local'),
    ...(repoSource === null ? {} : { 'data-dshmu-repo-preview': repoSource.repo + '@' + repoSource.tag }),
  },
    createElement('dl', null,
      createElement('dt', null, t('update.name')), createElement('dd', null, preview.name),
      createElement('dt', null, t('update.version')), createElement('dd', null, preview.version),
      createElement('dt', null, t('update.spec')), createElement('dd', { className: 'dshmu-update-spec' }, preview.spec),
      ...(repoSource === null ? [] : [
        createElement('dt', { key: 'repo' }, t('update.confirmRepo')),
        createElement('dd', { key: 'repoValue', className: 'dshmu-update-repo' },
          repoSource.repo + '@' + repoSource.tag),
        ...(preview.digest === undefined ? [] : [
          createElement('dt', { key: 'digest' }, t('update.confirmDigest')),
          createElement('dd', {
            key: 'digestValue',
            className: 'dshmu-update-digest',
            'data-dshmu-digest-basis': preview.digest.basis,
          }, preview.digest.computed + ' (' + preview.digest.basis + ')'),
        ]),
      ])),
    createElement('p', {
      id: SUBDIALOG_DESC_ID,
      className: 'dshmu-update-hint',
      'data-dshmu-confirm-target': preview.version,
    }, t('update.confirmHint')),
    createElement('p', { className: 'dshmu-update-note' }, t('update.specHint')),
    createElement('p', { className: 'dshmu-update-note' }, t('update.previewTOCTOU'))));
  if (preview.origin === 'remote') {
    body.push(createElement('p', { className: 'dshmu-update-note', role: 'status' }, t('update.rowOriginRemote')));
  }
  body.push(createElement('div', { className: 'dshmu-update-actions' },
    createElement('button', {
      type: 'button',
      className: 'dshmu-refresh dshmu-update-confirm',
      'data-dshmu-confirm-action': 'install',
      disabled: busy,
      onClick: () => { void controller.confirm(); },
    }, t('update.confirm')),
    createElement('button', {
      type: 'button',
      className: 'dshmu-refresh dshmu-update-decline',
      'data-dshmu-confirm-action': 'back',
      disabled: busy,
      onClick: () => controller.edit(),
    }, t('update.back'))));
  return createElement(SubDialogSurface, {
    t,
    modalClass: 'dshmu-update-confirm-dialog',
    layer: 'confirm',
    titleId: SUBDIALOG_TITLE_ID,
    titleText: t('update.confirmTitle'),
    descId: SUBDIALOG_DESC_ID,
    canClose: !busy,
    onClose: () => controller.edit(),
    children: body,
  });
}

/**
 * 0.2.10：官方回滚说明的独立子弹窗。纯文案 + 一个「知道了」：
 * 这里没有预览、没有 RPC、没有降级，也不填任何路径。
 */
function UpdateRollbackDialog(props: {
  t: Translate;
  state: LocalUpdateState;
  controller: LocalUpdateController;
}) {
  const { t, state, controller } = props;
  const rollback = state.rollback;
  if (rollback === null) return null;
  const busy = state.phase === 'installing' || state.phase === 'cancelling';
  const body: Array<ReturnType<typeof createElement> | null> = [];
  body.push(createElement('div', {
    className: 'dshmu-update-rollback',
    role: 'status',
    'aria-live': 'polite',
    'data-dshmu-rollback-version': rollback.version,
  },
    createElement('p', { className: 'dshmu-update-rollback-body', id: SUBDIALOG_DESC_ID }, t('update.rollbackBody')),
    createElement('p', { className: 'dshmu-update-rollback-target' },
      t('update.rollbackTarget', { version: rollback.version })),
    createElement('p', { className: 'dshmu-update-rollback-path dshmu-update-file' }, rollback.path),
    createElement('p', { className: 'dshmu-update-rollback-step' }, t('update.rollbackStepRemove')),
    createElement('p', { className: 'dshmu-update-rollback-step' }, t('update.rollbackStepAdd', { path: rollback.path })),
    createElement('p', { className: 'dshmu-update-rollback-step' }, t('update.rollbackFlow'))));
  body.push(createElement('div', { className: 'dshmu-update-actions' },
    createElement('button', {
      type: 'button',
      className: 'dshmu-refresh dshmu-update-rollback-dismiss',
      'data-dshmu-rollback-action': 'dismiss',
      disabled: busy,
      onClick: () => controller.dismissRollback(),
    }, t('update.rollbackDismiss'))));
  return createElement(SubDialogSurface, {
    t,
    modalClass: 'dshmu-update-rollback-dialog',
    layer: 'rollback',
    titleId: SUBDIALOG_TITLE_ID,
    titleText: t('update.rollbackTitle'),
    descId: SUBDIALOG_DESC_ID,
    canClose: !busy,
    onClose: () => controller.dismissRollback(),
    children: body,
  });
}

/**
 * 0.2.7：真正的模态弹窗 —— DSH 官方 `shell.overlay` 槽里的一份条目。
 * role=dialog + aria-modal + aria-labelledby/aria-describedby + 遮罩 +
 * 打开时接管焦点、关闭时归还 + Tab 圈定 + Esc 关闭（安装/取消中不响应）。
 * 0.2.10：它同时是「背景层」—— 子弹窗打开期间自己 inert，
 * 键盘与遮罩点击都不再作用于这一层，主列表保持挂载（滚动位置与行不重建）。
 */
function LocalUpdateDialog(props: {
  t: Translate;
  state: LocalUpdateState;
  controller: LocalUpdateController;
}) {
  const { t, state, controller } = props;
  const dialogRef = useRef<DialogSurfaceLike | null>(null);
  const restoreRef = useRef<unknown>(null);
  const installing = state.phase === 'installing' || state.phase === 'cancelling';
  // 0.2.10：此刻是否有子弹窗叠在上面（来源管理 / 确认 / 回滚）。
  const layered = state.subdialog !== null || state.sourceManagerOpen === true;

  useEffect(() => {
    // 挂载即接管焦点，卸载（关闭弹窗）即归还给打开它的那个元素。
    const container = dialogRef.current;
    if (container && typeof container.focus === 'function') {
      try {
        container.focus();
      } catch (_error) {
        /* 没有布局的测试环境里 focus 可能是空的。 */
      }
    }
    // 0.2.11：挂载**不**读任何目录列表、**不**问 latest；只补一次不扫描的元数据。
    if (typeof controller.loadMetadata === 'function') void controller.loadMetadata();
    return () => {
      const previous = restoreRef.current as { focus?: () => void } | null;
      restoreRef.current = null;
      if (previous && typeof previous.focus === 'function') {
        try {
          previous.focus();
        } catch (_error) {
          /* 归还失败不影响任何数据。 */
        }
      }
    };
  }, []);

  const close = (): void => { controller.close(); };

  const body: Array<ReturnType<typeof createElement> | null> = [];

  // 0.2.11：弹窗顶部那段说明性大段落（update.dialogDesc）整块删除，
  // aria-describedby 随之去掉 —— 标题已经说明这是「本地更新」，剩下的都是可操作控件。
  // 确认区与回滚说明仍是叠在这一层之上的独立子弹窗；这里只剩版本表 + 面板与页脚。
  body.push(createElement(LocalVersionsList, { t, state, controller }));
  body.push(createElement(LocalUpdatePanel, { t, state, controller }));

  const nodes: Array<ReturnType<typeof createElement> | null> = [
    createElement('div', {
      key: 'main-dialog',
      className: 'dshmu-dialog-backdrop dshmu-dialog-backdrop--main',
      'data-dshmu-dialog-state': 'open',
      'data-dshmu-dialog-layered': layered ? 'true' : 'false',
      onMouseDown: (event: { target?: unknown } | null) => {
        // 只有点在遮罩本身（而不是弹窗内容）上才关闭；安装/取消中不响应；
        // 0.2.10：子弹窗在上面时背景那层的点击根本到这儿也不该生效。
        if (layered || installing) return;
        if (!event || event.target !== dialogRef.current) return;
        close();
      },
    }, createElement('div', {
      ref: (element: DialogSurfaceLike | null) => {
        dialogRef.current = element;
        if (element === null) return;
        const doc = typeof document !== 'undefined' ? document : null;
        const active = doc && Object.prototype.hasOwnProperty.call(doc, 'activeElement')
          ? doc.activeElement : null;
        if (restoreRef.current === null && active !== undefined) restoreRef.current = active;
      },
      className: 'dshmu-dialog',
      role: 'dialog',
      'aria-modal': true,
      'aria-labelledby': UPDATE_TITLE_ID,
      // 0.2.11：不再有 aria-describedby —— 指向的说明段落已随「重复解释块」一起删除。
      'data-dshmu-dialog-explanatory': 'false',
      tabIndex: -1,
      // 0.2.10：背景层在子弹窗期间不可交互（inert 也把它移出 Tab 顺序）。
      ...(layered ? { inert: '', 'data-dshmu-dialog-inactive': 'true' } : {}),
      onKeyDown: (event: DialogKeyDownLike) => {
        if (layered) return;
        dialogKeydown(event, dialogRef.current, !installing, close);
      },
    },
      createElement('div', { className: 'dshmu-update-head' },
        createElement('h3', { id: UPDATE_TITLE_ID, className: 'dshmu-update-title' }, t('update.title')),
        createElement('button', {
          type: 'button',
          className: 'dshmu-update-close',
          'aria-label': t('update.closeTip'),
          disabled: installing || layered,
          onClick: () => close(),
        }, '×')),
      body)),
  ];

  // 0.2.13：'browse' 是叠在来源管理**之上**的一层，所以来源管理保持挂载（草稿、
  // 已列出的那一页都在），只是随之 inert；其余三层各自独占顶层。
  if (state.subdialog === 'sources' || state.subdialog === 'browse') {
    nodes.push(createElement(SourceManagerDialog, { key: 'sources', t, state, controller }));
  }
  if (state.subdialog === 'browse') {
    nodes.push(createElement(SourceBrowseDialog, { key: 'browse', t, state, controller }));
  } else if (state.subdialog === 'confirm') {
    nodes.push(createElement(UpdateConfirmDialog, { key: 'confirm', t, state, controller }));
  } else if (state.subdialog === 'rollback') {
    nodes.push(createElement(UpdateRollbackDialog, { key: 'rollback', t, state, controller }));
  }

  // display:contents 的薄层：不生成盒子，所以既不影响滚动容器不变量，
  // 也让子弹窗与主弹窗成为同一覆盖层条目里的兄弟节点（子弹窗画在后面 = 在上层）。
  return createElement('div', {
    className: 'dshmu-dialog-layer',
    'data-dshmu-dialog-layer': state.subdialog === null ? 'main' : state.subdialog,
    // 0.2.13：来源管理 + 选择层同时在场时，这一处说真话（层容器是 display:contents，无副作用）。
    'data-dshmu-dialog-stacked': state.subdialog === 'browse' ? 'true' : 'false',
  }, nodes);
}

interface LocalUpdateOverlayProps {
  t?: Translate;
  localUpdate?: LocalUpdateController;
  [key: string]: unknown;
}

/**
 * 0.2.7：`shell.overlay` 槽里的唯一入口。未打开时不渲染任何节点，
 * 因此既不影响统计页布局，也不给 Tab 顺序添砖；打开时它是模态弹窗。
 */
function LocalUpdateOverlay(props: LocalUpdateOverlayProps) {
  const t: Translate = props && props.t ? props.t : dictionaryTranslate;
  const controller = props ? props.localUpdate : undefined;
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!controller) return undefined;
    return controller.subscribe(() => setTick((value) => value + 1));
  }, [controller]);

  if (!controller) return null;
  const state = controller.getState();
  if (!state || !state.open) return null;
  return createElement(LocalUpdateDialog, { t, state, controller });
}

interface HistoryNavSourceProps {
  /** 只有 day/week 有历史窗口；total/month 不使用本组件。 */
  period: 'day' | 'week';
  /** null = 实时当前窗口（今天 / 本周）。 */
  date: string | null;
  /** Host 的启用时刻，用来判断「还有没有更早的一段可看」。 */
  enabledAt?: string | null;
  /** 注入“现在”，便于测试；缺省 Date.now()。 */
  nowMs?: number;
  onDate: (date: string | null) => void;
}

interface HistoryNavProps extends HistoryNavSourceProps {
  t: Translate;
  tz: string;
  busy?: boolean;
  /** 真正的图表翻页控件；只有一页装不下（pageCount>1）时由 UsageChart 传进来。 */
  pager?: ReactElementLike | null;
}

/**
 * 0.2.4 日/周页脚导航：就在图下面那一行，取代原来的通用「上一页/下一页」。
 * - 左侧按钮文案按周期走：上一天/下一天、上一周/下一周（周一至周日整段移动）；
 * - 右侧同一行只有一个 <input type=date>：没有徽标、没有可见日期文字、
 *   没有区间说明、没有“今天/本周”按钮；无障碍名来自 aria-label；
 * - 到头只是 disabled，控件永不消失；enabledAt 缺失/非法时「上一段」保持可用；
 * - 「下一段」落到今天或本周即回到实时窗口（请求不带 date），随后自身禁用；
 * - pageCount>1 时才在同一行插入真正的图表翻页（span.dshmu-chart-pages）；
 * - 所有文案经 t()；宿主翻译器回吐裸键时由 createTranslator→safeTranslate 兜底。
 */
function HistoryNav(props: HistoryNavProps) {
  const { period, date, tz, t, onDate, pager } = props;
  const busy = props.busy === true;
  const enabledAt = props.enabledAt === undefined ? null : props.enabledAt;
  const nowMs = props.nowMs;
  const plan = planHistoryNav(period, date, tz, enabledAt, nowMs);
  const go = (step: HistoryNavStep): void => {
    if (busy || step.enabled === false) return;
    onDate(step.value);
  };
  const onInput = (event: { target?: { value?: unknown } } | null) => {
    const raw = event && event.target && typeof event.target.value === 'string' ? event.target.value : '';
    if (raw === '') {
      onDate(null);
      return;
    }
    if (parseCivilDate(raw) === null) return;
    // 今天与未来 → 实时窗口；周内任意一天等价于该周。Host 的 400 只是最后一道栅栏。
    onDate(normalizeHistoryDate(period, formatCivilDate(parseCivilDate(raw) as CivilDate), tz, nowMs));
  };
  return createElement(
    'div',
    {
      className: 'dshmu-chart-pager dshmu-chart-pager--history',
      role: 'group',
      'aria-label': t('history.group'),
      'data-history': plan.live ? 'live' : 'selected',
      'data-period': period,
      'data-earliest': plan.earliest === null ? '' : plan.earliest,
    },
    createElement('button', {
      type: 'button',
      className: 'dshmu-page-btn dshmu-history-prev',
      'aria-label': t('history.prevTip.' + period),
      'data-nav': 'prev',
      'data-nav-target': plan.prev.value === null ? '' : plan.prev.value,
      disabled: busy || plan.prev.enabled === false,
      onClick: () => go(plan.prev),
    }, t('history.prev.' + period)),
    createElement('button', {
      type: 'button',
      className: 'dshmu-page-btn dshmu-history-next',
      'aria-label': t('history.nextTip.' + period),
      'data-nav': 'next',
      'data-nav-target': plan.next.enabled === false
        ? ''
        : (plan.next.value === null ? 'live' : plan.next.value),
      disabled: busy || plan.next.enabled === false,
      onClick: () => go(plan.next),
    }, t('history.next.' + period)),
    pager ? pager : null,
    createElement('input', {
      type: 'date',
      className: 'dshmu-history-date',
      value: plan.inputValue,
      max: plan.today,
      'aria-label': t('history.dateAria'),
      'data-nav': 'date',
      disabled: busy,
      onChange: onInput,
    }),
  );
}

interface ModelUsagePageProps {
  t?: Translate;
  source?: SummarySource;
  /** 可选：apply 创建的本地更新控制器；缺省时页面保持旧行为（无更新入口）。 */
  localUpdate?: LocalUpdateController;
  [key: string]: unknown;
}

/** 主区独立统计页：标题 + 四档周期 + 折线趋势 + 明细表 + 启用说明。 */
function ModelUsagePage(props: ModelUsagePageProps) {
  const t: Translate = props && props.t ? props.t : dictionaryTranslate;
  const source = props ? props.source : undefined;
  const localUpdate = props ? props.localUpdate : undefined;
  const [, setLocalUpdateTick] = useState(0);
  const localUpdateState = localUpdate ? localUpdate.getState() : null;
  const [snap, setSnap] = useState<SummarySnapshot>(() =>
    source
      ? source.getSnapshot()
      : { period: 'total', page: null, date: null, granularity: DEFAULT_GRAIN, view: { kind: 'idle' } });
  // 图例隐藏状态提升到统计页：UsageChart 因翻页/换周期重挂载时仍保留模型可见性。
  const [hiddenSeries, setHiddenSeries] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!source) return undefined;
    setSnap(source.getSnapshot());
    const unsubscribe = source.subscribe(() => setSnap(source.getSnapshot()));
    source.ensureLoaded();
    return unsubscribe;
  }, [source]);

  const view: SummaryView = snap && snap.view ? snap.view : { kind: 'idle' };
  const data = view.kind === 'ready' ? view.data : null;
  const busy = view.kind === 'loading' || (view.kind === 'ready' && view.refreshing === true);

  // 轻量自动刷新：只在实时窗口的最新页、页面可见时，按下一时间节点安排一次检查。
  // 历史锚点或显式回看旧页时不调度；切换周期/手动刷新/回到可见都会重新验证。
  useEffect(() => {
    if (!source || !data || !data.timeline || snap.page !== null || snap.date) return undefined;
    const timeline = data.timeline;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    const clearTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };
    const schedule = () => {
      if (stopped || !pageIsVisible()) return;
      clearTimer();
      timer = setTimeout(() => {
        timer = null;
        if (stopped || !pageIsVisible()) return;
        // 到下一时间节点刷新；若边界尚远，也按 5 分钟上限做一次温和轮询，
        // 这样当前小时/自然日桶内的新增用量同样会更新（不会等到第二天）。
        source.refresh();
        schedule();
      }, nextAutoRefreshDelay(timeline, data.tz, Date.now()));
    };
    const onVisibility = () => {
      if (stopped) return;
      if (pageIsVisible()) {
        source.refresh();
        schedule();
      } else {
        clearTimer();
      }
    };
    schedule();
    const doc = typeof document !== 'undefined' ? document : null;
    if (doc && typeof doc.addEventListener === 'function') doc.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopped = true;
      clearTimer();
      if (doc && typeof doc.removeEventListener === 'function') {
        doc.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }, [source, data, snap.page, snap.date]);

  // 更新面板订阅放在既有 effects 之后，保持既有测试/行为对 source、auto-refresh 的下标。
  // 0.2.6：首屏打开的本机新版检查合并进同一条 [localUpdate] effect —— 不新增 effect 下标，
  // 也不排定时器：它只读、失败只写 check 状态，控制器内部再做并发合流与节流。
  useEffect(() => {
    if (!localUpdate) return undefined;
    setLocalUpdateTick((value) => value + 1);
    // 0.2.11：页面挂载与订阅变化**不**触发任何版本检查：既没有 latest，也没有列表读取。
    return localUpdate.subscribe(() => setLocalUpdateTick((value) => value + 1));
  }, [localUpdate]);

  const onTab = useCallback((period: PeriodId) => {
    if (source) source.setPeriod(period);
  }, [source]);
  const onRefresh = useCallback(() => {
    if (source) source.refresh();
    // 0.2.11：刷新统计**只**刷新统计。不再并行发出「本机新版检查」与「版本列表读取」
    // 这两条隐式通道 —— 任何版本发现都要用户在弹窗页脚显式点那唯一的「检查」。
  }, [source]);
  const onPage = useCallback((page: number | null) => {
    if (source) source.setPage(page);
  }, [source]);
  const onHistoryDate = useCallback((date: string | null) => {
    if (source && typeof source.setDate === 'function') source.setDate(date);
  }, [source]);
  // 0.2.8：粒度开关只写数据源（图粒度和页码都在 source 里管），页面本身不持状态。
  const onGrain = useCallback((grain: GrainId) => {
    if (source && typeof source.setGranularity === 'function') source.setGranularity(grain);
  }, [source]);
  const onToggleSeries = useCallback((key: string) => {
    setHiddenSeries((prev) => {
      const next: Record<string, boolean> = { ...prev };
      if (next[key]) delete next[key];
      else next[key] = true;
      return next;
    });
  }, []);

  const historyDate = snap.date === undefined ? null : snap.date;
  const historyTz = data && data.tz ? data.tz : resolveTimeZone();
  const isHistoryPeriod = snap.period === 'day' || snap.period === 'week';
  // 0.2.4：窗口标签行只有四个标签本身，历史导航完全搬到图的页脚行。
  const tabs = createElement(
    'div',
    { className: 'dshmu-tabs', role: 'tablist' },
    PERIODS.map((period) => createElement('button', {
      key: period,
      type: 'button',
      role: 'tab',
      'aria-selected': period === snap.period,
      className: period === snap.period ? 'dshmu-tab is-active' : 'dshmu-tab',
      title: t('tab.tip.' + period),
      onClick: () => onTab(period),
    }, t('tab.' + period))),
  );

  const updatedText = data && data.generatedAt
    ? t('page.updatedAt', { time: formatTimestamp(data.generatedAt) })
    : null;
  const meta = createElement(
    'div',
    { className: 'dshmu-meta' },
    updatedText ? createElement('span', { className: 'dshmu-updated' }, updatedText) : null,
    createElement('button', {
      type: 'button',
      className: 'dshmu-refresh',
      onClick: onRefresh,
      disabled: busy === true,
    }, busy ? t('page.refreshing') : t('page.refresh')),
    localUpdate && localUpdateState
      ? createElement(LocalUpdateButton, { t, state: localUpdateState, controller: localUpdate })
      : null,
    // 0.2.11：页眉那枚「发现本机可用版本」的轻量提示随 latest 通道一起删除：
    // 它就是「不打扰的第二处自动检查」的产物。这里只剩统计刷新与「更新（本地）」按钮。
  );

  let body: ReturnType<typeof createElement>;
  if (view.kind === 'loading' || (view.kind === 'idle' && busy)) {
    body = createElement('div', { className: 'dshmu-loading', role: 'status' },
      createElement('span', { className: 'dshmu-spinner', 'aria-hidden': true }),
      t('state.loading'));
  } else if (view.kind === 'idle') {
    body = createElement('div', { className: 'dshmu-loading', role: 'status' }, t('state.loading'));
  } else if (view.kind === 'error') {
    const detail = view.problem === 'http'
      ? t('error.http', { status: typeof view.status === 'number' ? view.status : 0 })
      : view.problem === 'parse'
        ? t('error.parse')
        : view.problem === 'protocol'
          ? t('error.protocol')
          : t('error.network');
    body = createElement('div', { className: 'dshmu-error', role: 'alert' },
      createElement('div', { className: 'dshmu-error-title' }, t('error.title')),
      createElement('div', { className: 'dshmu-error-detail' }, detail),
      createElement('button', { type: 'button', className: 'dshmu-refresh', onClick: onRefresh }, t('error.retry')));
  } else if (!data || data.rows.length === 0) {
    body = createElement('div', { className: 'dshmu-empty' },
      createElement('div', null, t('empty.title')),
      createElement('p', { className: 'dshmu-muted' }, t('empty.hint')));
  } else {
    body = createElement(UsageTable, { data, t });
  }

  const historyPeriod: 'day' | 'week' | null =
    snap.period === 'day' || snap.period === 'week' ? snap.period : null;
  /** 空/缺失 timeline 的兜底一页：保证日/周的页脚导航永不消失。 */
  const emptyTimeline = (unit: TimelineUnit): UsageTimeline => ({
    unit,
    page: 1,
    pageCount: 1,
    pageSize: PAGE_SIZE,
    points: [],
  });
  const chartTimeline = data === null ? null
    : data.timeline !== null ? data.timeline
      : historyPeriod === 'day' ? emptyTimeline('hour')
        : historyPeriod === 'week' ? emptyTimeline('day') : null;
  // 0.2.8：粒度只属于 total。其它周期传 null，图表页脚回到 0.2.7 的纯分页行。
  const activeGrain: GrainId | null = snap.period === 'total' ? normalizeGrain(snap.granularity) : null;
  const chart = data && chartTimeline
    ? createElement(UsageChart, {
      // period/page 切换强制重挂载：即使切回缓存页拿到同一 timeline 对象，
      // 也不会把旧 pin/hover/focus 当作当前提示复活。粒度同样是重挂载理由（0.2.8）。
      key: 'usage-chart:' + snap.period + ':' + (snap.date || 'live') + ':'
        + (snap.page === null ? 'latest' : snap.page) + ':' + data.tz
        + ':' + (snap.period === 'total' ? activeGrain : 'fixed'),
      timeline: chartTimeline,
      tz: data.tz,
      t,
      busy,
      requestedPage: snap.page,
      onPage,
      hidden: hiddenSeries,
      onToggleSeries,
      grain: activeGrain,
      onGrain,
      history: historyPeriod === null ? null : {
        period: historyPeriod,
        date: historyDate,
        enabledAt: data.enabledAt,
        onDate: onHistoryDate,
      },
    })
    : null;

  const enabledAt = data ? data.enabledAt : null;
  const note = enabledAt
    ? t('note.scope', { since: formatTimestamp(enabledAt) })
    : t('note.scopePlain');

  return createElement(
    // 根 = 主面板里唯一的 flex item + 唯一的竖向滚动容器（.dshmu-shell 的注释里有 DOM 依据）。
    // 内容列 .dshmu-page 保持原有类名与结构，只在滚动视口内水平居中。
    'div',
    { className: 'dshmu-shell' },
    createElement('div',
      { className: 'dshmu-page', 'aria-busy': busy === true },
      createElement('div', { className: 'dshmu-header' },
        createElement('div', null,
          createElement('h2', { className: 'dshmu-title' }, t('page.title')),
          createElement('p', { className: 'dshmu-subtitle' }, t('page.subtitle'))),
        meta),
      tabs,
      chart,
      body,
      createElement('p', { className: 'dshmu-footnote' }, note),
    ),
  );
}

/* ------------------------------------------------------------------ *
 * 插件入口
 * ------------------------------------------------------------------ */

exports.inject = ['slots', 'locale'];

exports.apply = function apply(ctx: ClientContextLike): void {
  const slots = ctx && ctx.slots;
  if (!slots || typeof slots.inject !== 'function' || typeof slots.register !== 'function') return;

  const t = createTranslator(ctx);
  const source = createSummarySource({ endpoint: ENDPOINT });
  if (typeof ctx.effect === 'function') {
    ctx.effect(() => () => { source.dispose(); }, 'dsh-model-usage: summary source');
  }
  const localUpdateFace = createLocalUpdateFace(ctx);
  const localUpdate = createLocalUpdateController(localUpdateFace);

  const styleEl = injectStylesOnce();
  if (styleEl && typeof ctx.effect === 'function') {
    ctx.effect(() => () => {
      try {
        if (typeof styleEl.remove === 'function') styleEl.remove();
      } catch {
        /* 元素已被模块系统按 data-plugin 回收。 */
      }
    }, 'dsh-model-usage: styles');
  }
  if (typeof ctx.effect === 'function') {
    ctx.effect(() => () => { localUpdate.dispose(); }, 'dsh-model-usage: local update');
  }

  // 侧边栏入口：顶部组内、排在 schedules(order 10) 之后、固定『更多』之前。
  slots.inject('sidebar.panellist', () => slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: PANEL_ORDER,
    label: () => t('panel.title'),
  }, ModelUsagePanelIcon));

  // 主区独立统计页：main 为键控根槽，key 与面板 id 同串。
  slots.inject('main', () => slots.register({
    name: 'main',
    key: PANEL_ID,
    inject: () => ({ t, source, localUpdate }),
  }, ModelUsagePage));

  // 0.2.7：本地更新弹窗注册在官方 shell.overlay（list 根槽）里。
  // 这是 additive 的一份条目：未打开时渲染 null，所以既不改主面板结构，
  // 也不会被 .dshmu-shell 的滚动容器裁掉；数据仍然只有 localUpdate 这一个来源。
  slots.inject(OVERLAY_SLOT, () => slots.register({
    name: OVERLAY_SLOT,
    id: OVERLAY_ID,
    order: OVERLAY_ORDER,
    inject: () => ({ t, localUpdate }),
  }, LocalUpdateOverlay));
};

/* ------------------------------------------------------------------ *
 * 测试出口（仅测试消费；对运行时无害）
 * ------------------------------------------------------------------ */

exports.__test = {
  PANEL_ID,
  PANEL_ORDER,
  PERIODS,
  ENDPOINT,
  PREVIEW_ENDPOINT,
  // 0.2.11：LATEST_ENDPOINT 连同整条 latest 通道一起删除（Host 侧 410 retired）。
  METADATA_ENDPOINT,
  METADATA_ERROR_KEYS,
  metadataErrorText,
  fetchUpdateMetadata,
  emptyMetadataChannel,
  ALLOWED_ROOTS_MAX,
  ALLOWED_ORIGIN_SET,
  normalizeHostDirectory,
  UPDATE_PACKAGE,
  UPDATE_PANEL_ID,
  previewLocalUpdate,
  // ---- v0.2.9：单输入框识别 + 远程预检（测试出口） ----
  classifyUpdateSource,
  isStagedArchiveSpec,
  previewRemoteUpdate,
  REMOTE_PREVIEW_ENDPOINT,
  REMOTE_PREVIEW_FIELD,
  REMOTE_SOURCE_KIND,
  UPDATE_HINT_ID,
  UPDATE_PATH_MAX_LENGTH,
  UPDATE_REMOTE_MAX_LENGTH,
  // ---- v0.2.10/0.2.11：多来源管理 + 串行检查 + 分层子弹窗（测试出口） ----
  SOURCE_STORAGE_KEY,
  SOURCE_STORE_VERSION,
  SOURCE_MAX_ITEMS,
  SOURCE_CHECK_MAX_CANDIDATES,
  SOURCE_CHECK_MAX_FAILURES,
  SOURCE_STORE_MAX_TEXT,
  SOURCE_INPUT_ID,
  SOURCE_MANAGER_TITLE_ID,
  // 0.2.13：来源管理的说明 id 随那段说明一起删除；新增选择层的两个 id。
  SOURCE_BROWSE_TITLE_ID,
  SOURCE_BROWSE_DESC_ID,
  SUBDIALOG_TITLE_ID,
  SUBDIALOG_DESC_ID,
  normalizeSourceLink,
  sourceKindOf,
  decodeSourceStore,
  encodeSourceStore,
  readSourceLinks,
  writeSourceLinks,
  bareArchivePath,
  mergedEntryFromPreview,
  mergedEntriesFromListing,
  dropSourceFromRun,
  buildDisplayRows,
  sourceCandidatesOf,
  RUN_KIND_KEYS,
  runFailureText,
  SOURCE_ERROR_KEYS,
  sourceErrorText,
  emptySourceRun,
  emptyUpdateSources,
  DISPLAY_VERSION_STATUS_KEYS,
  ROW_ORIGIN_KEYS,
  SourceRunStatus,
  SourceManagerDialog,
  // ---- v0.2.13：本地浏览选择层 + GitHub 仓库来源（测试出口） ----
  SourceBrowseDialog,
  emptyBrowseState,
  REMOTE_RELEASES_ENDPOINT,
  REMOTE_RELEASE_PREVIEW_ENDPOINT,
  REMOTE_RELEASES_REPO_FIELD,
  REMOTE_RELEASES_PAGE_FIELD,
  REMOTE_RELEASE_PREVIEW_TAG_FIELD,
  GITHUB_REPO_SLUG_RE,
  GITHUB_REPO_URL_RE,
  GITHUB_REPO_BARE_RE,
  REPO_SEGMENT_RE,
  RELEASE_TAG_RE,
  RELEASE_TAG_VERSION_RE,
  RELEASE_PAGE_HARD_MAX,
  RELEASE_ROWS_PER_SOURCE_MAX,
  RELEASE_REASONS_MAX,
  RELEASE_PAGINATION_SET,
  RELEASE_DIGEST_BASIS_SET,
  RELEASE_ASSET_NAME_RE,
  RELEASE_REPO_MAX_LENGTH,
  RELEASE_SOURCE_KIND,
  RELEASE_SOURCE_HOST,
  RELEASE_PREVIEW_HOST,
  RELEASE_HARD_REASONS,
  RELEASE_SOFT_REASONS,
  RELEASES_ERROR_KEYS,
  RELEASE_REASON_KEYS,
  normalizeRepoSlug,
  releaseTagVersionOf,
  releaseRowInstallable,
  releaseRowState,
  releaseRowLabel,
  releaseSoftLabels,
  releaseReasonText,
  releaseFailureText,
  releaseFailureCode,
  releaseFailure,
  releaseText,
  releaseCountOr,
  releaseDigestOr,
  parseReleaseAsset,
  parseReleaseRow,
  parseReleaseRate,
  parseReleaseNext,
  parseReleasesEnvelope,
  parseRepoPreview,
  fetchRemoteReleases,
  fetchReleasePreview,
  repoListingFromInfo,
  mergeRepoListing,
  findRepoListing,
  replaceRepoListing,
  repoListingCanLoadMore,
  releaseInstallTarget,
  archiveBaseName,
  displayRowBudget,
  UpdateConfirmDialog,
  UpdateRollbackDialog,
  SubDialogSurface,
  isHostAbsolutePath,
  isInstallSpec,
  createLocalUpdateFace,
  createLocalUpdateController,
  emptyLocalUpdateState,
  makeRequestId,
  updateErrorText,
  localUpdateResultText,
  LocalUpdateButton,
  LocalUpdatePanel,
  // ---- v0.2.7/0.2.11：显式目录列表 + 真弹窗（测试出口） ----
  VERSIONS_ENDPOINT,
  VERSIONS_DIR_PARAM,
  VERSIONS_MAX_ROWS,
  UPDATE_SOURCE_KIND,
  UPDATE_TITLE_ID,
  OVERLAY_SLOT,
  OVERLAY_ID,
  OVERLAY_ORDER,
  FOCUSABLE_SELECTOR,
  STRICT_SEMVER_RE,
  isSemver,
  parseSemverParts,
  comparePreIdentifier,
  compareSemverText,
  classifyLocalVersion,
  parseVersionsEntry,
  parseVersionsEnvelope,
  fetchLocalVersions,
  VERSIONS_ERROR_KEYS,
  versionsErrorText,
  findLocalVersionEntry,
  LOCAL_VERSION_STATUS_KEYS,
  LocalVersionsList,
  LocalUpdateDialog,
  LocalUpdateOverlay,
  dialogKeydown,
  focusableElements,
  currentFocusElement,
  PAGE_SIZE,
  CHART,
  POINT_RADIUS,
  POINT_HALO_RADIUS,
  POINT_HIT_RADIUS,
  TOTAL_POINT_RADIUS,
  TOOLTIP_ID,
  UI_CONTRACT,
  DICTS,
  detectLang,
  createTranslator,
  normalizeSummary,
  normalizeTimeline,
  sortRowsByTotalDesc,
  formatCount,
  formatExact,
  formatExactGrouped,
  formatTokenCompact,
  formatTimestamp,
  resolveTimeZone,
  buildSummaryUrl,
  createSummarySource,
  parseCivilDate,
  formatCivilDate,
  shiftCivilDate,
  weekStartOf,
  weekRangeOf,
  todayCivilDate,
  historyRangeFor,
  zoneParts,
  zonedTimeToUtc,
  formatTickLabel,
  formatTickTitle,
  computeNextBoundaryMs,
  nextAutoRefreshDelay,
  pageIsVisible,
  xPositions,
  cacheKey,
  // ---- v0.2.8：时间粒度（测试出口） ----
  TIMELINE_UNITS,
  SPAN_UNITS,
  MONTH_SEGMENT_DAYS,
  MONTH_SEGMENT_COUNT,
  WEEK_BUCKET_DAYS,
  GRAINS,
  GRAIN_SET,
  DEFAULT_GRAIN,
  GRAIN_UNIT,
  AXIS_FONT_SIZE,
  AXIS_CHAR_WIDTH,
  AXIS_LABEL_GAP,
  normalizeGrain,
  daysInMonth,
  monthSegmentIndex,
  monthSegmentRangeOf,
  bucketSpanOf,
  bucketSpanLabel,
  bucketSpanTitle,
  tickLabelChars,
  tickLabelWidth,
  pickTickIndices,
  ChartGrainBar,
  ChartFooter,
  buildYAxis,
  colorForSeries,
  seriesKey,
  buildChartModel,
  chartYFor,
  collectPointHitTargets,
  nearestPointAt,
  pointRefKey,
  samePointRef,
  pointTooltipText,
  // ---- v0.2.15：总量点与模型点同权（测试出口） ----
  pointTooltipLabelText,
  totalPointTooltipText,
  resolvePointTarget,
  isTotalSeriesKey,
  totalBucketIsNode,
  eventViewBoxPoint,
  tooltipBoxFor,
  splitSeriesValues,
  // ---- v0.2.13：总量线与确认 0 走线（测试出口） ----
  TOTAL_SERIES_KEY,
  // 0.2.16：TOTAL_COLOR 已删除（总量线不再有专属中性色），改出口为常规色板 + 取色函数。
  SERIES_COLORS,
  totalSeriesColor,
  buildTotalSeries,
  summarizeTimelinePage,
  seriesLabel,
  ModelUsagePanelIcon,
  ModelUsagePage,
  UsageChart,
  TimelinePager,
  HistoryNav,
  planHistoryNav,
  normalizeHistoryDate,
  enableBoundDay,
  looksLikeRawKey,
  safeTranslate,
  dictionaryTranslate,
  injectStylesOnce,
  // v0.2.5：布局测试直接读样式文本，不再复制 CSS 字面量。
  STYLE_TEXT,
  STYLE_ID,
};
