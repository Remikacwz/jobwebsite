# 水木观畴 Offer（jobwebsite / career-web）

面向应届生与求职者的 **2027 校招网申汇总、实证就业薪资查询与个人投递管理工作台**（纯本地 Node + SQLite 架构，零大模型依赖、零外部 API 成本、毫秒级响应，完整适配电脑端 / 平板 / 手机端）。

## 核心功能模块

1. **品牌首页概览 & 赛道实时联动**：
   - 深天鹅绒紫金首屏与「水木生长」立体光片动效，切换 5 大校招赛道实时联动实证薪资标尺、近期闭网直达与标杆雇主；
   - 双端「轻点逐层剥离」Offer 含金量交互演示、交互式截止月历预览、14 大专业首年现金年薪分布图谱与全局 `⌘K` 快捷检索；
   - 手机端自动切换为极简顶栏 + iOS 风格 5 槽毛玻璃底栏、横滑阻尼开卷卡组与上滑 Bottom Sheet 抽屉。
2. **2027 届校招岗位 & 网申投递广场**：
   - 收录 12,829 条 2027 届秋招/提前批/实习岗位，保留 10 大分视图与企业真实 Logo；
   - 自动关联重点雇主往届薪资与官网域名，支持按个人画像一键筛岗，一键加入「我的投递」或直达网申入口。
3. **个人化网申投递管理中心（`我的投递`）**：
   - 本地独立 SQLite（`data/user_tracker.db`，启动自动创建且不入库保护个人隐私）持久化保存个人求职画像与投递记录；
   - 7 阶段漏斗管理 + **流程看板（Kanban）、提醒月历（支持叠加 2027 总表截止与 `.ics` 系统日历导出）、多维进度表、截止时间轴** 四大视图，支持 CSV/JSON 导出备份。
4. **Offer 薪资横向对比器（`Offer 对比`）**：
   - 支持 2–4 个 Offer 并排拆解对比，透明剥离签字费与股票水分，核算税后到手、双边免税公积金、扣除城市房租后的年净存款、税后时薪与 3 年总价值，并直连往届实证样本定位分位。
5. **单位查岗查薪 & 企业名录**：
   - 122 家重点校招雇主（381 条岗位线）本/硕/博参考待遇与 Base 矩阵，覆盖 4,001 家企业档案与 262 家本地预缓存高清企业 Logo；
   - 五层企业详情抽屉（重点岗位线 + 2027 在招岗位 + Base 矩阵 + 往届真实 Offer + 公开行情与同集团成员）。
6. **地区 × 行业查薪 & 产业链全景**：
   - 覆盖 20 大标准行业与核心城市/城市群，自由切换「本硕博待遇表」与「产业链细分环节名录」。
7. **往届真实 Offer 库**：
   - 1,832 条清洗后的真实学生校招 Offer，统一「首年税前现金年薪」口径，支持院校层次、专业大类、学历、城市、单位性质与多词筛选。

## 本地快速启动

> 环境要求：Node.js 22.5+（使用内置 `node:sqlite`，无需额外编译 C++ 原生依赖）。

```bash
git clone https://github.com/Remikacwz/jobwebsite.git
cd jobwebsite
npm install

# 1. 本地开发（单进程启动 Vite 热更新 + 内置 SQLite API，默认 http://127.0.0.1:5173）
npm run dev

# 2. 类型检查与生产打包构建
npm run build

# 3. 生产单端口启动（同时提供 dist 静态资源与 /api/*，默认 http://127.0.0.1:3001）
npm start
```

### 数据维护脚本

```bash
# 拿到新版 2027 届招聘总表 Excel 时，一键重建 data/jobs_2027.db
npm run import:jobs -- /path/to/2027届招聘岗位总表.xlsx

# 同步/补全本地企业高清 Logo 缓存到 public/logos/
npm run sync:logos
```

## 目录结构

- `src/`：React 19 + TypeScript + Vite 前端源码与双端视觉系统
- `server/`：本地零依赖 Node HTTP + SQLite API 服务（`db.mjs`、`jobs.mjs`、`employers.mjs`、`offers.mjs`、`regionIndustry.mjs`、`tracker.mjs`、`router.mjs`、`index.mjs`）
- `public/`：品牌 Logo 与 `public/logos/`（262 家已校验高清企业 Logo 静态缓存）
- `data/`：本地实证就业数据源（`index.db`、`jobs_2027.db`、`employer_positions_seed.json`、`web_offer_benchmarks.json`、`industry_taxonomy.json` 等；个人 `user_tracker.db` 自动生成并已加入 `.gitignore`）
- `scripts/`：Excel 岗位导入脚本与企业 Logo 批量校验脚本
