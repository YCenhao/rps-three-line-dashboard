---
name: rps-daily-review
description: 计算沪深北 A 股收盘后的 RPS 三线红股票池，汇总在池、调入和调出，并生成复盘网页。用于“总结当日三线红”“跑三日红”“更新三线红网页”等请求。
---

# 三线红每日复盘

从 [三线红项目](https://github.com/YCenhao/rps-three-line-dashboard) 的根目录运行以下步骤。复用项目的 `full_market.py`，用本 Skill 附带的 `scripts/render.py` 生成离线可打开的 HTML。默认是沪深北非 ST A 股，5／10／20 个交易日 RPS 均 ≥95 分。用户指定其他参数时，计算和渲染传入相同参数。

1. **确定日期。** 按 Asia/Shanghai 取最新已收盘且日线已到达的 A 股交易日。上证综指日线提供交易日轴。盘中、休市或数据未到达时，使用最近可用收盘日并写明实际日期。指定交易日时核对 JSON 中的 `session`，如果回退，明确说明，避免把旧数据标成指定日期。进出池与前一交易日比较，两天使用同一批可比股票。
2. **准备上市名单。** 获取与复盘日对应的沪主板、科创板、深市 A 股、北交所上市名单。按项目 README 的“全市场复盘”段落准备四份 CSV。可用 AKShare 的 `stock_info_sh_name_code(symbol="主板A股")`、`stock_info_sh_name_code(symbol="科创板")`、`stock_info_sz_name_code(symbol="A股列表")`、`stock_info_bj_name_code()`。若深市接口失败，可下载[深交所名录 Excel](https://www.szse.cn/api/report/ShowReport?SHOWTYPE=xlsx&CATALOGID=1110&TABKEY=tab1&PAGENO=1) 后转换。名单或行情覆盖不足时，说明缺口，不能将子集结果标为全市场。
3. **计算并生成 HTML。** 用腾讯财经前复权日线横向排名。收盘价用未复权收盘价，收盘涨幅按同一只股票当日与上一交易日未复权收盘价计算。

   ```sh
   # date 为确认的复盘日期，listings 为四份 CSV 所在目录。
   # work_dir 为本次运行目录，cache 为本地可复用的 SQLite 文件。
   mkdir -p "$work_dir"
   python full_market.py \
     --listing "SH=$listings/sh-main.csv" --listing "SH=$listings/sh-star.csv" \
     --listing "SZ=$listings/sz.csv" --listing "BJ=$listings/bj.csv" \
     --date "$date" --periods 5 10 20 --threshold 95 --workers 4 --rate 6 \
     --cache "$cache" --output "$work_dir/snapshot.json"
   python .agents/skills/rps-daily-review/scripts/render.py \
     "$work_dir/snapshot.json" "$work_dir/index.html" --periods 5 10 20 --threshold 95
   ```

   用同一日期和缓存重试暂时缺失的记录。确认计算命令成功才渲染。核对基准日、可比样本数和行情缺失数。全部在池为 `after == 3`，调入为 `before < 3 and after == 3`，调出为 `before == 3 and after < 3`。核对网页显示这三组数量，以及名称、代码、状态、策略变化、行情和三条 RPS。
4. **交付网页和摘要。** 若当前请求授权更新既有 GitHub Pages，从最新的 `gh-pages` 分支建独立工作树，只提交生成的 `index.html`。历史复盘若需上线，使用独立日期路径，避免以旧数据覆盖最新首页。推送后读取线上页面，确认日期和最新内容后再给线上链接。首页地址为 https://ycenhao.github.io/rps-three-line-dashboard/ 。无法发布或部署仍在等待时，交付可独立打开的 HTML 并说明状态。发布范围只含页面展示字段，不提交原始日线、缓存或凭证。
5. **汇报。** 用中文给出实际复盘日、对比日、在池／调入／调出数，以及候选数与实际参加排名数。附网页或离线 HTML 链接，注明任何数据覆盖缺口。
