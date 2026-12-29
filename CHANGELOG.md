## v0.1.7 (2026-12-29)

### Breaking Changes
- 修改 `ADMIN_PASSWORD` 后重启不再改变已有管理员的密码；请更新 `.env` 并重建容器，再执行 `npm run admin:reset-password`。
- 不再提供默认管理员密码：需要创建管理员而 `ADMIN_PASSWORD` 未设置或少于 8 位时，启动会报错退出。
- 可能丢失数据的 schema 变更默认会中止启动并保持数据库不变；备份后可用 `PRISMA_ACCEPT_DATA_LOSS=true` 执行一次。
- `/api/upload`、`/api/import`、`/api/export` 需要管理员登录会话，未登录返回 401。

### Features
- 新增 `npm run admin:reset-password`，用于重置已有管理员的密码。

### Fixes
- 后台 server actions、后台页面及上传、导入、导出接口统一在服务端校验登录会话。
- 修复每次启动都会重置后台内容、页面开关和管理员密码的问题；演示车辆、FAQ 与导航仅在首次初始化时写入。
- 修复 `/api/export` 在构建时被静态化，导致导出内容为空的问题。

### Improvements
- 导入数据增加字段校验；上传限制为 5 MB，按文件内容识别 JPG/PNG，并由服务端生成文件名。
- 同步更新 README、部署手册与环境变量模板。

### Others
- 停止跟踪本地 SQLite 数据库，并新增 `.dockerignore` 避免数据库文件进入镜像。
- 新增 ESLint 配置与自动化测试（`npm test`）。
- 数据库 schema 无变更；回退到 v0.1.6 或更早版本前请先备份数据目录，旧版本启动时会重置后台内容和管理员密码。

Tests: `npm run lint`, `npm test`, `npm run build`

## v0.1.6 (2026-06-07)

### Breaking Changes
- 无

### Features
- 无

### Fixes
- 优化车辆卡片标题展示：名称为空或占位符时回退显示品牌，并依据字段可见性控制副标题。

### Improvements
- 调整车辆卡片标题区域布局与多行截断样式，提升长标题可读性。

### Others
- 无

Tests: not run (not requested)

## v0.1.5 (2026-06-07)

### Breaking Changes
- 无

### Features
- 无

### Fixes
- 修复 Docker 运行镜像缺少法务模板目录，导致容器内 seed 无法读取 Markdown 模板的问题。

### Improvements
- 无

### Others
- 无

Tests: not run (not requested)

## v0.1.4 (2026-06-07)

### Breaking Changes
- 无

### Features
- 无

### Fixes
- 修复反向代理场景下的 Auth.js 回调异常（UnknownAction），并识别 X-Forwarded 请求头。
- 修复 Server Actions 在 Docker 部署中的加密密钥不一致问题，避免登录/退出动作失效。

### Improvements
- 将登录与退出逻辑集中到 server actions，简化页面组件调用方式。
- 补充 AUTH_SECRET、NEXT_SERVER_ACTIONS_ENCRYPTION_KEY 等生产环境配置说明与排障指南。

### Others
- 无

Tests: not run (not requested)

## v0.1.3 (2026-06-07)

### Breaking Changes
- 无

### Features
- 重构后台运营流程：车辆改为列表与独立编辑页，支持发布/下架/删除与字段可见性配置。
- 移除博客模块，FAQ 与导航支持完整增删改，首页内容改为按语言维护。
- 新增租赁 CTA 跳转策略（电话/邮件/WhatsApp/链接）与前台 FAQ 展示。
- 媒体存储迁移至 `data/uploads`，通过 `/api/media` 提供访问，并新增启动/部署自动升级脚本。

### Fixes
- 无

### Improvements
- 法务页统一采用 Vditor Markdown 编辑，特商法模板迁移为 Markdown 表格。
- 前台法务渲染改用 markdown-it，并补充表格样式与保存反馈体验。

### Others
- 同步更新部署文档、环境变量模板与种子数据。

Tests: not run (not requested)

## v0.1.2 (2026-04-28)

### Breaking Changes
- 无

### Features
- 无

### Fixes
- 修正容器化部署中的鉴权主机信任配置，降低公网域名场景下登录与回调异常风险。

### Improvements
- 调整部署流程细节：单架构镜像构建、容器首启自动执行种子初始化，并补充部署文档与环境模板说明。

### Others
- 无

Tests: not run (not requested)

## v0.1.1 (2026-04-28)

### Breaking Changes
- 无

### Features
- 无

### Fixes
- 无

### Improvements
- 调整容器构建阶段执行顺序，在构建前先完成 Prisma 数据库推送，降低构建阶段因数据库上下文缺失导致的失败概率。

### Others
- 无

Tests: not run (not requested)

## v0.1.0 (2026-04-28)

### Breaking Changes
- 无

### Features
- 新增多语言路由与法务、公司信息管理能力，覆盖前后台核心页面。
- 新增可配置的页脚区域标题与站点列表，支持按语言维护。
- 完善前后台多语言文案接入，并新增语言切换组件。
- 新增站点信息后台、图片上传字段与 Markdown 编辑器，提升运营配置能力。

### Fixes
- 优化容器构建与运行链路，补充 Prisma 生成与运行依赖，降低部署失败风险。

### Improvements
- 统一后台登录页与后台表单输入样式，增强编辑态可感知性与界面一致性。
- 补充全局与按语言错误页，提升异常场景下的可恢复性。
- 将默认内容与种子数据切换为日本市场语境，并同步 SEO 与展示文案。

### Others
- 清理旧版静态站点资源与入口文件，统一项目结构到新应用架构。
- 新增容器发布流水线与部署模板，支持镜像构建推送与快速落地。
- 补充项目说明文档与 README 更新，完善交付信息。

Tests: not run (not requested)
