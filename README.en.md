# dsh-x-trends · X Trends

> X (Twitter) regional trending topics → Chinese translation + daily topic summary → a DSH sidebar "X Trends" panel + Markdown archive.

A [DeepSeek Harness](https://github.com/deepseek-ai) plugin that scrapes the **full** trending list for X regions **without any API key**, deduplicates and ranks topics across regions, translates them into Chinese and generates a daily topic summary using your locally configured DSH model, and exposes a full-page sidebar panel you can filter, search and jump to X from. It runs on a daily schedule and archives results to Markdown.

## Features

- **Multi-region**: 65 built-in regions (worldwide, US, Japan, Korea, UK, …); `regions: all` fetches them all.
- **Full lists**: keeps every trend the source provides; no truncation by default (`count: 0`).
- **Cross-region aggregation**: merges the same topic across regions, ranks by region coverage, expandable per-region ranks.
- **Chinese translation**: batch translation via your local DSH model (30/batch, concurrency 4), reusing previously translated terms.
- **Daily summary**: one-line headline + themes + what-to-watch.
- **Sidebar panel**: region filter, keyword search (original / translated / region), pagination, stats, run/refresh, 5s polling.
- **Jump to X**: topic title links to `x.com/search`; a secondary link keeps the getdaytrends source.
- **Scheduled + archived**: daily run (default 08:30 Asia/Shanghai); Markdown / state / debug log under `~/.dsh/x-trends/`.
- **Zero runtime dependencies**: host uses only Node builtins; client uses the React provided by DSH.

## Data source & caveats

| Item | Detail |
| --- | --- |
| Source | `https://getdaytrends.com/<region>/`, keyless HTML parsing |
| Regions | 65 configured; actual success depends on source availability |
| Items | full trend list, `count: 0` = no truncation |
| Translate / summarize | your local DSH model (default `es / deepseek-v4.1-flash-1017`) |

> ⚠️ getdaytrends is a third-party mirror; region availability fluctuates. In the latest full run, **63 of 65** regions succeeded; Finland and Bangladesh returned HTTP 404. Failures are recorded honestly, never faked as success.
>
> ⚠️ Translation and summary are model-generated for quick browsing only; verify event background against the original X posts. The plugin does not fabricate context.

## Install

- **Plugin store (recommended)**: DSH sidebar "Plugins" → Plugin Store → search `dsh-x-trends` → one-click install.
- **Local link (development)**: clone this repo and register it via `link:` in your profile `cordis.patch.yml`, then enable it on the Plugins page.

> After editing `index.js`, toggle the plugin off and on in the plugin manager so the host reloads.

## Configuration

Edit `dsh-x-trends.config` in `~/.dsh/profiles/desktop/cordis.patch.yml`:

```yaml
regions: all          # all, or an array of region slugs
count: 0              # 0 = keep all; >0 truncates to N per region
translate: true
summarize: true
concurrency: 4
timeoutMs: 45000
retries: 2
schedule:
  enabled: true
  time: "08:30"
  timezone: Asia/Shanghai
model:
  provider: es        # empty falls back to agent default / first available provider
  model: deepseek-v4.1-flash-1017
output:
  dir: ""             # empty = ~/.dsh/x-trends/
cleanup:
  enabled: true       # purge old data after each successful run
  delayMs: 6000       # wait this long after new data is saved (seamless)
  logs: true          # also trim debug.log
  logKeepLines: 200
```

## Local API

Bound to the local DSH webServer only:

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/local/x-trends/state` | current state and data |
| POST | `/api/local/x-trends/run?reason=manual` | trigger a run; returns 202 `started:false` if already running |

Configuration is changed via `cordis.patch.yml`; there is no separate config-write endpoint.

## Artifacts

Under `~/.dsh/x-trends/` (override with `output.dir` or `DSH_HOME`):

- `x-trends-YYYY-MM-DD.md` — daily Markdown archive (each topic links to X search).
- `state.json` — latest state and aggregated data.
- `debug.log` — fetch / translation / model-call debug log.

## Retention & auto-cleanup

Auto-cleanup is on by default and seamless: after each **successful** run saves new data, it waits `cleanup.delayMs` (default 6s, longer than the panel's 5s poll) before purging old data, so you always see the new list first.

- Deletes every `x-trends-*.md` archive **except the current run's** under `~/.dsh/x-trends/` (and under `output.dir` if set).
- `state.json` always holds only the latest run; the current `.md` and `state.json` are **never deleted**.
- With `cleanup.logs: true`, `debug.log` is trimmed to the last `logKeepLines` lines.
- On a **failed** run (no new data) nothing is purged — old data is preserved.
- Set `cleanup.enabled: false` to restore the old "accumulate per day forever" behavior.

## Measured cost

Full run on 2026-12-11 (63 available regions, full lists):

- 65 regions fetched, 63 ok / 2 × 404, ~30s (concurrency 4).
- **1,979** raw regional records → **1,650** distinct topics after dedup.
- Translation 30/batch, concurrency 4, reusing cached terms, plus summary: ~**475s** total.
- Later runs hit the translation cache and only translate new terms — much faster and cheaper.

## Privacy & security

- Reads only public trending pages; no X login, no X credentials.
- Translation/summary uses **your locally configured DSH model**; topic text is sent to that model provider in the prompt.
- Zero third-party host dependencies; no `eval`, no child processes, no destructive file ops; writes only under `~/.dsh/x-trends/`.
- API is local-only.

## Development

```bash
node test-panel.mjs   # panel aggregation/filter/search/pagination/links (offline)
node test-data.mjs    # full parsing/no truncation/X & source links (offline fixture)
node test-host.mjs    # online integration test: writes real state.json, run with care
```

Host exports `parseTrends(html, slug)`, `fetchRegion(region, opts)`, `renderMarkdown(state)` for offline testing.

## Changelog

- **0.1.0** (2026-12-11): first public release — full multi-region lists, cross-region dedup, Chinese translation + daily summary, sidebar panel, daily schedule and Markdown archive. See [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE) © tianzhenpy