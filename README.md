# dsh-x-trends · X 热榜

> X（推特）全球各区域热搜榜 → 中文翻译 + 今日主题总结 → DSH 侧栏「X 热榜」面板 + Markdown 存档。

一个 [DeepSeek Harness](https://github.com/deepseek-ai) 插件：**免密钥**抓取 X 各区域完整热搜榜，跨区域去重排序，调用你本机已配置的 DSH 模型把英文热词翻成中文、生成当日主题总结，并在侧栏提供一个可筛选、可搜索、可一键跳转 X 的整页面板。每天定时自动跑一轮，结果同时落盘成 Markdown。

![icon](icon.svg)

---

## 功能特性

- **全球多区域**：内置 65 个区域（全球、美国、日本、韩国、英国……），`regions: all` 一次抓全。
- **完整榜单**：抓取数据源提供的全部趋势条目，默认不截断（`count: 0`）；需要时也可按 N 条截断。
- **跨区聚合**：同一热词在多个地区出现时合并，按「覆盖地区数」排序，展开可见每个地区的排名。
- **中文翻译**：调用本机 DSH 模型批量翻译（30 条/批、并发 4），并**复用上一轮已译词条**，只补新增。
- **今日总结**：一句话头条 + 若干主题 + 值得关注，帮助快速把握当天舆论焦点。
- **侧栏面板**：区域筛选、关键词搜索（原文 / 译名 / 地区）、分页、统计、运行/刷新按钮，每 5 秒轮询状态。
- **一键跳转 X**：热词主标题链接到 `x.com/search`，辅助链接保留 getdaytrends 原始来源。
- **定时 + 存档**：每日定时抓取（默认 08:30 Asia/Shanghai），Markdown / 状态 / 调试日志落盘到 `~/.dsh/x-trends/`。
- **零运行时依赖**：宿主端只用 Node 内置模块，客户端用 DSH 提供的 React；不引入第三方 npm 包。

## 数据源与口径

| 项 | 说明 |
| --- | --- |
| 榜单来源 | `https://getdaytrends.com/<区域>/`，免密钥、HTML 解析 |
| 区域数 | 配置 65 个；实际成功数由数据源可用性决定 |
| 条目数 | 抓取页面完整趋势榜，`count: 0` 不截断 |
| 翻译 / 总结 | 本机 DSH 已配置的模型（默认 `es / deepseek-v4.1-flash-1017`，可在配置里改） |

> ⚠️ **诚实口径**：getdaytrends 是第三方镜像站，区域可用性会波动。最近一次全量实测 65 个配置区域中 **63 个成功**，芬兰（finland）与孟加拉国（bangladesh）返回 HTTP 404。插件不会把失败区域伪装成成功，状态里会如实记录。
>
> ⚠️ **AI 内容局限**：翻译与总结由模型生成，仅供快速浏览；热词的具体背景、事件细节请以 X 原帖为准，插件不编造背景。

## 安装

### 方式一：插件商店（推荐）

DSH 侧栏「插件」→ 插件商店 → 搜索 `dsh-x-trends` → 一键安装。

### 方式二：本地链接（开发 / 自创作）

把本仓库克隆到本地后，在 profile 的 `cordis.patch.yml` 里以 `link:` 方式登记，或用 `plugin_manager` 安装本地包。安装后在「插件」页把 `dsh-x-trends` 启用即可。

> 改了 `index.js` 后，需在插件管理里把插件 **关一次再开**，Host 才会重载宿主端代码。

## 面板使用

侧栏入口 **X 热榜**（位于「GitHub 趋势」下方），点开是整页面板：

- **顶部**：最近抓取时间、成功区域 / 原始条目 / 去重词数统计、运行按钮、刷新。
- **聚合榜**：按跨区域覆盖度排序；可按区域筛选、搜索原文 / 译名 / 地区；展开每个热词可见其出现的地区与排名。
- **跳转**：点击热词主标题跳转 X 搜索；辅助链接保留 getdaytrends 来源。
- **今日总结**：一句话头条 + 主题 + 值得关注；页面说明聚合口径、数据来源与 AI 内容局限。
- **实时**：每 5 秒自动轮询状态，抓取中即可查看已落盘的部分结果。

## 配置

编辑 `~/.dsh/profiles/desktop/cordis.patch.yml` 中 `dsh-x-trends` 的 `config`：

```yaml
- insert:
    - id: dsh-x-trends
      name: dsh-x-trends
      config:
        regions: all          # all 或区域 slug 数组，如 ["global","united-states","japan"]
        count: 0              # 0 = 抓全部条目；>0 才按 N 截断
        translate: true       # 翻译成中文
        summarize: true       # 生成今日主题总结
        concurrency: 4        # 抓取并发
        timeoutMs: 45000      # 单区域超时
        retries: 2            # 失败重试次数
        schedule:
          enabled: true
          time: "08:30"       # 每日触发时刻（HH:MM）
          timezone: Asia/Shanghai
        model:
          provider: es        # 留空则回落到 agent 默认模型 / 首个可用 provider
          model: deepseek-v4.1-flash-1017
        output:
          dir: ""             # 留空用 ~/.dsh/x-trends/
        cleanup:
          enabled: true       # 每次成功抓取后自动清除旧数据
          delayMs: 6000       # 新数据显示后延迟多少毫秒再清理（无感）
          logs: true          # 同时把 debug.log 截断到最近若干行
          logKeepLines: 200
```

| 键 | 默认 | 含义 |
| --- | --- | --- |
| `regions` | `all` | `all` 或区域 slug 数组 |
| `count` | `0` | 每区域保留条数，`0` = 全部 |
| `translate` | `true` | 是否翻译成中文 |
| `summarize` | `true` | 是否生成今日总结 |
| `concurrency` | `4` | 抓取并发数 |
| `timeoutMs` | `45000` | 单区域请求超时（毫秒） |
| `retries` | `2` | 单区域失败重试次数 |
| `schedule.enabled` | `true` | 是否每日定时抓取 |
| `schedule.time` | `08:30` | 触发时刻 `HH:MM` |
| `schedule.timezone` | `Asia/Shanghai` | 时区 |
| `model.provider` / `model.model` | 空 | 指定翻译/总结模型；空则自动回落 |
| `output.dir` | 空 | 产物目录，空则 `~/.dsh/x-trends/` |
| `cleanup.enabled` | `true` | 每次成功抓取后是否自动清除旧数据 |
| `cleanup.delayMs` | `6000` | 新数据落盘后延迟多少毫秒再清理（保证面板先显示新数据） |
| `cleanup.logs` | `true` | 是否同时截断 `debug.log` |
| `cleanup.logKeepLines` | `200` | 截断后保留的日志行数 |

## 本机接口

仅监听本机 DSH webServer，不对外暴露：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/local/x-trends/state` | 当前状态与数据（running / lastError / lastRunAt / schedule / count / regions / state） |
| POST | `/api/local/x-trends/run?reason=manual` | 立即跑一轮；已在运行则返回 202 且 `started:false` |

> 配置通过 `cordis.patch.yml` 修改，没有独立的写配置 HTTP 接口。

## 产物

落盘目录默认 `~/.dsh/x-trends/`（可用 `output.dir` 或环境变量 `DSH_HOME` 改）：

- `x-trends-YYYY-MM-DD.md` —— 当日 Markdown 存档（含每条热词的 X 搜索链接）。
- `state.json` —— 最新状态与聚合数据。
- `debug.log` —— 抓取 / 翻译 / 模型调用调试日志。

## 数据保留与自动清理

默认开启「无感自动清理」：每次**成功**抓取并把新数据落盘后，延迟 `cleanup.delayMs`（默认 6 秒，大于面板 5 秒轮询）再清除旧数据，确保你先看到新榜单、不会闪空。

- 删除 `~/.dsh/x-trends/` 里**除当前这一轮以外**的所有 `x-trends-*.md` 旧存档（设了 `output.dir` 时那边同样清理）。
- `state.json` 始终只保留最新一轮；当前轮的 `.md` 与 `state.json` **绝不删除**。
- `cleanup.logs: true` 时把 `debug.log` 截断到最近 `logKeepLines` 行，避免无限增长。
- 抓取**失败**（没有新数据）时**不清理**，旧数据原样保留，避免越清越空。
- 新一轮开始时会取消上一轮尚未触发的清理定时器；插件停用时也会清掉定时器。
- 想保留历史：把 `cleanup.enabled` 设为 `false` 即恢复「按天永久累积」的旧行为。

## 工作原理

1. **抓取**：按 `regions` 并发请求 getdaytrends 各区域页，解析完整趋势榜（`parseTrends` / `fetchRegion`）。
2. **落盘原始榜**：抓完先存 `running:true, phase:'enriching'` 的全量原始结果，面板可即时看到。
3. **聚合去重**：按热词合并跨区域记录，统计覆盖地区数与各区排名。
4. **翻译**：按名合并上一轮已译缓存，只对新增词条批量调模型翻译。
5. **总结**：基于当日聚合榜生成一句话头条 + 主题 + 值得关注。
6. **存档**：写 `state.json` 与当日 Markdown，记录耗时与模型。
7. **定时**：每 30 秒检查一次本地时间，命中 `schedule.time` 当天首次即触发。
8. **清理**：成功落盘后延迟 `cleanup.delayMs` 清除旧存档（见「数据保留与自动清理」）。

## 实测成本

2026-12-11 全量一轮（63 个可用区域，完整榜单）：

- 抓取 65 个配置区域，63 成功、2 个 404（芬兰、孟加拉国），约 30 秒（并发 4，限速偶发重试）。
- 原始 **1,979** 条区域记录，跨区去重后 **1,650** 个热词。
- 翻译 30 条/批、并发 4，复用上一轮已译词条，加总结，总耗时约 **475 秒**。
- 后续轮次命中翻译缓存、只补新增词条，会明显更快、更省。

## 隐私与安全

- 只读取公开的热搜榜单页，不登录 X、不读取你的 X 凭据。
- 翻译/总结调用的是**你本机 DSH 已配置的模型**，热词文本会随 prompt 发给该模型 provider。
- 宿主端零第三方依赖，无 `eval`、无子进程、无破坏性文件操作；产物只写 `~/.dsh/x-trends/`。
- 接口仅本机监听，不对外网开放。

## 开发与测试

```bash
node test-panel.mjs   # 面板聚合/筛选/搜索/分页/链接（离线）
node test-data.mjs    # 全量解析/不截断/X 与来源链接（离线 fixture）
node test-host.mjs    # 联网集成测试：会写真实 state.json，谨慎运行
```

宿主端导出 `parseTrends(html, slug)`、`fetchRegion(region, opts)`、`renderMarkdown(state)` 便于离线测试。

## 已知限制

- 数据源为第三方镜像，区域可用性波动；个别区域可能 404。
- 不抓取 X 官方 Trending API（受权限/地区限制），以 getdaytrends 镜像为准。
- AI 翻译/总结可能滞后或不够精确，背景以 X 原帖为准。

## 更新日志

- **0.1.0**（2026-12-11）：首个公开版本。全球多区域完整榜单抓取、跨区去重、中文翻译 + 今日总结、侧栏面板、每日定时与 Markdown 存档。详见 [CHANGELOG.md](CHANGELOG.md)。

## 许可

[MIT](LICENSE) © tianzhenpy