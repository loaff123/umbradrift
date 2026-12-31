# UmbraDrift

[Open UmbraDrift · 在线体验](https://loaff123.github.io/umbradrift/)

In a simulated pass near Sydney on 22 July 2028, the moving observer spends about 274 seconds in totality. Staying at the first waypoint at the same height gives about 230 seconds. Edit the timing and see how that difference changes.

**Educational geometry only. Never use these results for eye safety, navigation or flight planning.** Numerical resolution says nothing about the precision of an actual eclipse forecast.

## Try a published location

Node.js 22.18+ with no package installation. Run `node cli.mjs --help` for bilingual usage. From the project root run

```sh
node cli.mjs --real | node cli.mjs -
```

This uses the 04:04 UT central path entry for 2028. The table gives 221.9 seconds. The output brackets the model duration between 221.9087 and 221.9098 seconds, rounded outwards. Both observers stay still. The input is

```json
{"event":"2028","height":0,"shift":0,"track":[[14100,-35.188333,152.98],[15180,-35.188333,152.98]]}
```

For the moving example, edit the saved JSON before running the next line.

```sh
node cli.mjs --example > track.json
node cli.mjs track.json > report.json
node cli.mjs --csv track.json > spans.csv
node cli.mjs --verify report.json
```

A successful replay prints `Verified`. It checks consistency with this engine. It cannot authenticate a report. Wrong inputs or mismatches exit with code 1. Use `node cli.mjs --batch < tracks.json` for an array of up to 250 tracks.

## Read the shadow plane

Serve the extracted site or source root with `python3 -m http.server 8000 --bind 127.0.0.1` and visit [localhost](http://127.0.0.1:8000/). Use a modern browser with JSON modules. The page runs the calculation locally. No account, maps or remote data are required.

1. Drag the time slider or use the arrow keys. The circle shows the shadow radius at the moving observer. The dashed line follows the fixed site in the moving shadow frame.
2. Change the time shift or split the longest leg. Both observers share a height and a time window. A fixed-site table alone cannot describe repeated crossings.
3. Try the grazing example and jump to the phase. A one-second grid misses this synthetic 0.139-second passage. Expand **Inspect intervals** to see unresolved edges. The track line is sampled for display only.
4. Save JSON before reloading. Importing a report recalculates its input. CSV lists both timelines. Files include coordinates or timing information, so check them before sharing.

## Input and output

| Field | Meaning |
| --- | --- |
| event | String `2028` for 22 July total, `2024` for 8 April total or `2023` for 14 October annular |
| height | Constant integer metres above the WGS84 ellipsoid, 0 to 20,000 |
| shift | Integer seconds added to all times, −1,800 to +1,800 |
| track | 2–64 rows of increasing integer UT seconds since midnight, geodetic latitude (−90 to 90) and east longitude (−180 to 180) in degrees |

Use exactly these keys and plain decimal numbers with up to six fractional places. Input is UTF-8 JSON up to 2 MiB (8 MiB for CLI verification). Base times must be within the same day. After shifting, the allowed UT window is 00:00–05:55 in 2028 and 15:00–20:55 otherwise. Legs interpolate degrees linearly with the shorter longitude change. Exactly 180° is ambiguous and rejected.

Each observer has contiguous `[start, end, state]` spans in shifted UT seconds. The lower duration counts `in`, the upper adds `uncertain`. `out` includes times below the model horizon. A zero upper bound excludes a central phase in the window. It does not exclude a partial eclipse. If `limited` is true, the work budget left some longer intervals unresolved.

## Reproduce the checks

```sh
python3 -m venv .venv
. .venv/bin/activate
sh tests/run.sh
npm ci --ignore-scripts --no-audit --no-fund
CHROMIUM=/usr/bin/chromium BENCH=1 BROWSER=1 sh tests/run.sh
```

Python 3.10+ uses only the standard library. The first suite runs offline. The extended suite needs the locked test packages and a Chromium executable. Results go to `dist/`. See [methods and limitations](REPORT.md) and [recorded runs](evidence/). The code is [MIT licensed](LICENSE).

Eclipse Predictions by Fred Espenak, NASA's GSFC

## 简体中文

在 2028 年 7 月 22 日悉尼附近的模拟案例中，沿轨迹移动时全食约持续 274 秒，在同一高度停留于起点约为 230 秒。调整时间偏移，可以看到两者的差距怎样变化。**仅供几何教学，切勿用于判断观测安全、导航或飞行规划。**

在项目根目录运行 `node cli.mjs --real | node cli.mjs -`，无需安装依赖。它复算 NASA 2028 年 04:04 UT 中心线表中的一个位置，原表为 221.9 秒。上文提供完整输入。运行 `node cli.mjs` 可直接查看模拟移动案例。

解压静态包后进入 umbradrift 目录，运行 `python3 -m http.server 8000 --bind 127.0.0.1`，打开 [本机页面](http://127.0.0.1:8000/) 并选择“简中”。用方向键移动时间，试试掠边案例，再展开“查看时段与边界”。页面在浏览器内计算。刷新前请导出 JSON，导入时会重新计算。分享前请检查位置和时间信息。

输入年份字符串为 2023、2024 或 2028。高度为 WGS84 椭球上方 0 到 20,000 整米，统一时间偏移不超过正负 1,800 整秒。每个航点依次填写当天世界时整秒、北纬度、东经度，南纬和西经取负，最多六位小数。时间严格递增，支持 2 到 64 个点。偏移后限于 2028 年 00:00–05:55 或其余两年 15:00–20:55。经纬度分段线性插值，经度取短向，正好相差 180° 时拒绝计算。

下限只累计确定在影内的时段，上限再加未判定时段。只计算时窗内、近似太阳方向高于几何地平线的全食或环食。结果没有计入星历偏差、月缘起伏、折射、地形和天气，也没有检查轨迹是否可行。复现实验请运行上方命令，详细误差和局限见[技术报告](REPORT.md)。
