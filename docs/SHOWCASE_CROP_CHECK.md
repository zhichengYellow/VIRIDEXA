# 五种作物来源核对 · 2026-12-15

[技术看板入口](https://viridexa.366001769.workers.dev/technology#crop-evidence)展示本次核对快照。检索按公开植物 ID 和学名定位。展示名仅用于课设导航，例如本次“油菜”特指 Brassica napus。

| 展示名 | 名录中文名 | 接受学名 | COL 中国2022 行 | WFO 2026-06 | NHM 中国植物志 / 合集记录序号 | 两份记录非空性状字段数 |
|---|---|---|---:|---|---|---:|
| 向日葵 | 向日葵 | Helianthus annuus | 137259 | wfo-0000088131 | 10367 / 26193 | 18 + 27 |
| 水稻 | 稻 | Oryza sativa | 117433 | wfo-0000882438 | 14547 / 37661 | 10 + 12 |
| 玉米 | 玉蜀黍 | Zea mays | 118035 | wfo-0000907754 | 22621 / 58879 | 9 + 17 |
| 油菜 | 欧洲油菜 | Brassica napus | 126227 | wfo-0000571271 | 2321 / 7880 | 22 + 28 |
| 油茶 | 油茶 | Camellia oleifera | 128960 | wfo-0000582552 | 4072 / 9269 | 25 + 25 |

五株在《中国生物物种名录》2022 表格中均有唯一种级接受名，在 WFO 的 name.tsv 与 taxon.tsv 通过 nameID 关联，NHM 原始行的 WFO 标识一致。TiDB 公开目录和在线详情、名称来源、名录哈希及行号一致。首次访问四株遇到 504，服务恢复后复测取得全部响应。

从 NHM 两份 resource.csv 按含表头的记录序号还原 10 条记录。两个压缩包的 SHA-256 与数据库登记一致。逐项比对学名、来源标识、原始性状和标准化结果，共 193 个非空性状字段，包含重复信息。归一化复用了现有提取器，因此只能证明结果可复现。合集可能包含中国植物志数据，不能当作独立重复研究。

未做标本鉴定、图像物种鉴定、性状语义判定、油脂或营养测量审核。两个 NHM 数据源许可均为 UNKNOWN，快照仅含标识、计数、定位与文件摘要。未写入审核事件。核对时生产正式科学事实为 0。

## 复查

需要本地授权的原始文件、Python 3.11+、openpyxl 和可访问的公开 API。从仓库根目录执行以下命令，禁止将原始数据加入 Git。

```sh
python3 scripts/pipeline/check_showcase_names.py --check
python3 scripts/pipeline/check_showcase_evidence.py
```

第一条命令读取原始工作簿和 WFO 压缩包，对照 apps/web/src/ui/showcase-names.json。第二条读取公开接口与 NHM 原始文件，输出可与 apps/web/src/ui/showcase-evidence.json 比对的 JSON。均不修改数据或审核状态。
