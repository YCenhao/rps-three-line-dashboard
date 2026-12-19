# 三线红 · 每日复盘

沪深 A 股收盘复盘看板。查看当前在池、新进池和退出池，切换数据列表与日 K 宫格，按名称、代码、252 日新高或 VCP 候选筛选。页面可回看最近最多 20 个有可比数据的交易日。

## 部署

使用 Docker 启动演示版，浏览器打开 `http://localhost:3000`。

```sh
docker build -t rps-daily-review .
docker run --rm -p 3000:3000 rps-daily-review
```

也可以使用 Python 3.12。

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 0.0.0.0 --port 3000
```

默认模式使用固定的合成日线和真实代码演示交互。托管时使用单个 Uvicorn worker，由该进程更新和保存内存快照。重启后重新向数据源取数，近期复盘按当前候选池重算。容器健康检查使用 `/api/health`，数据是否可用可通过 `/api/pool` 的状态、复盘日期及覆盖数判断。

## 接入同花顺 iFinD

1. 在 [同花顺 iFinD 数据接口](https://quantapi.51ifind.com/)开通 HTTP API 以及沪深股票和上证综指历史行情权限。
2. 复制 `.env.example` 为 `.env`，设置 `MARKET_PROVIDER=ifind` 和 `IFIND_REFRESH_TOKEN`。也可以只提供 `IFIND_ACCESS_TOKEN`，到期后需替换。使用 Docker 时给 `docker run` 添加 `--env-file .env`。使用 Python 启动时，将它们导出到服务进程环境。
3. 部署后访问 `/api/pool`，确认 `source` 为「同花顺 iFinD」，并检查 `status`、复盘日期和样本覆盖。

服务使用官方 `cmd_history_quotation` 日频 OHLCV 接口。股票使用前复权（现金分红），上证综指使用不复权并提供交易日轴。请求省略非交易日和停牌填充值。提供 Refresh Token 时使用 `get_access_token` 获取当前令牌，失效后续取并重试一次。凭证仅由后端读取。公开演示站使用合成数据，与正式行情部署分开。

## 备选数据源：长桥券商

1. 在长桥开通 [OpenAPI](https://open.longbridge.com/docs/getting-started) 及沪深股票、指数日 K 权限。凭证通过服务器环境变量传入。
2. 将 `.env.example` 复制为 `.env`，设置 `MARKET_PROVIDER=longbridge`，填入 `LONGBRIDGE_APP_KEY`、`LONGBRIDGE_APP_SECRET`、`LONGBRIDGE_ACCESS_TOKEN`。无需交易接口权限。Docker 启动时添加 `--env-file .env`。Python 启动时，将这些变量导出到进程环境。
3. 默认使用 `universe.csv` 中的小样本。替换候选池时，保留 `symbol,name` 表头和 `600519.SH`、`000001.SZ` 形式的代码，使用 `UNIVERSE_FILE` 配置容器内路径，并将自定义 CSV 以只读卷挂载。长桥对日 K 的标的数有按月额度，扩池前请查看账户配额。

服务使用官方 `longbridge` Python SDK 的日 K 接口。启动后检查最近交易日，默认每 15 分钟检查一次。上海时间 16:00 前只使用前一已收盘交易日及其历史，16:00 后才接受当天已到达的日 K。上证综指 `000001.SH` 的未复权日线提供沪深交易日轴。交易日未变化且上个快照完整时，只检查指数，避免重复拉取个股。更新异常时保留当前进程内已有的快照并显示状态。真实行情保持在自托管或私有网络，并遵守行情授权范围。

[长桥证券代码规则](https://open.longbridge.com/docs/quote/overview) · [长桥日 K 权限及额度](https://open.longbridge.com/docs/quote/pull/candlestick)

## 策略口径

南京路彼岸在历史讨论中把 RPS 领先解读为价格领先和资金聚焦，并关注率先达到三线红的方向。公开资料未确认其周期、阈值或候选池。截图中的模塑科技同时提及三线红、VCP 和历史新高。本项目将后两项作为独立观察条件。

- **RPS**。默认 `10,20,50` 个交易日，阈值为 `90`，可用 `RPS_PERIODS` 和 `RPS_THRESHOLD` 更改。用前复权收盘价计算区间收益，按候选池横截面从 0 到 100 排名，并列取平均秩。筛选用未舍入分数。
- **进出池**。复盘日和上一交易日使用同一批有可比数据的股票。缺少所需日期或当日无成交的标的退出这两天的排名样本，页面显示参与排名数。新进池表示红线数从少于三条变为三条，退出池表示相反变化。不同复盘日的可比样本可以变化。
- **价格及形态**。收盘价、日涨跌及日 K 均按前复权数据计算。252 日新高比较当日最高价和之前 251 根日 K 的最高价。VCP 候选用最近三个连续 5 日分组的区间振幅和平均成交量是否依次收缩作为筛选条件。
- **复盘范围**。历史日期使用当前配置和当前可取日线回算，覆盖范围随候选池、复权数据、停牌及行情权限变化。

[雪球 RPS 讨论](https://xueqiu.com/7273692735/352217527) · [雪球 RPS 入门帖](https://xueqiu.com/7273692735/351552761) · [雪球三线红讨论](https://xueqiu.com/7273692735/357254287)

## 校验

```sh
python -m unittest -v
```

## 全市场复盘

`full_market.py` 可以从上交所、深交所和北交所上市名单生成沪深北 A 股复盘快照。沪市主板与科创板分开提供，科创板存托凭证（689 段）剔除。用最新名单的证券简称去掉 ST、*ST 和 S*ST。名单需要对应复盘日，旧日期请使用当时的上市名单。

每份 CSV 保留代码列和简称列，代码允许缺少前导零。沪市和北交所使用 `证券代码,证券简称`，深市使用 `A股代码,A股简称`。可从交易所网站下载，也可使用 AKShare 的交易所股票列表接口导出。深交所 Excel 请先转换为 CSV。

```sh
python full_market.py \
  --listing SH=sh-main.csv --listing SH=sh-star.csv \
  --listing SZ=sz.csv --listing BJ=bj.csv \
  --cache market-cache.sqlite --output market-review.json
```

此命令用腾讯财经公开日线，复用三线红策略。默认 5、10、20 个交易日的排名均达到 95 分，以前一交易日收盘作为进出池基准。完整刷新需逐股读取历史前复权日线，重复运行可复用 SQLite 缓存。首次下载可能需要数分钟。默认按已到达的收盘日计算，可用 `--date` 固定截止日。结果区分非 ST 候选数、ST 剔除数、日线获取失败数和实际参加排名数，并输出未复权收盘价与当日收盘涨幅；RPS 排名仍用前复权收盘价。网页快照包含股票代码、简称、收盘价、收盘涨幅、RPS 和策略变化。

[上交所股票列表](https://www.sse.com.cn/assortment/stock/list/share/) · [深交所股票列表](https://www.szse.cn/market/product/stock/list/index.html) · [北交所上市公司列表](https://www.bse.cn/nq/listedcompany.html)
