# DEEPSEA · 向僵尸开炮前期

Cocos Creator **3.8.7** / TypeScript / 720 × 1280 竖屏 2D 游戏。

## 玩法

玩家控制 DeepSeek 大肥鱼小队，在三条车道上向前跑：

- 左右换道选择门。每一排在三条车道里随机出现两扇门，空着的那条路直接穿过去。
- 小队自动向前射击，清理进入射程的飞飞鼠和可破坏武器箱。
- 武器箱被击破后提升武器档位：小水枪、双喷、强袭。
- 普通飞飞鼠会在接近后追击，坦克飞飞鼠拥有更高生命值。
- 敌人接触前线会消耗小队人数；人数归零失败，坚持约 72 秒则胜利。
- 支持键盘、鼠标、触屏、左右按钮和手势换道，局内可暂停并查看排行榜。
- **轻度肉鸽局外外循环**（局内核心玩法不变）：
  - **双货币系统**：基础货币 **米饭**（胜负均产出，失败有保底）与解锁货币 **VISA核心**（通关/首通/成就/词条/失败 3 次满充能产出）。
  - **局外系统**：永久天赋树（6 项可免费洗点）、武器库解锁与强化、3 个深海站点与 4 个危险词条、战前出发祝福三选一（支持米饭刷新）、随机/每日种子切换、8 项里程碑成就。

画面是身后透视的 3D 跑道。大肥鱼和飞飞鼠仍用现有像素图，作为面向相机的牌子立在路上。HUD 仍是 2D。

## 运行

用 Cocos Creator 3.8.7 打开项目，打开 `assets/scene/main.scene` 并点击预览。

也可以运行无需构建依赖的 Canvas 预览：

```sh
npm run preview
```

预览地址：

- `http://127.0.0.1:4173/`
- `http://127.0.0.1:4173/zombie-gate`

两者都指向当前前期战斗模式。

## 验证

```sh
npm run typecheck
npm test
```

测试覆盖门结算、换道、武器箱、自动射击、敌人追击、碰撞扣员、胜负、重开、绘制命令和场景配置。

## 结构

- `assets/scripts/ZombieGateConfig.ts`：门与武器箱配置表。
- `assets/scripts/ZombieGateLevel.ts`：关卡门行、武器箱和敌人生成曲线。
- `assets/scripts/ZombieGateModel.ts`：与 Cocos 无关的核心规则层（支持通过 `RunModifiers` 注入局外加成与关卡种子）。
- `assets/scripts/RogueliteMeta.ts`、`assets/scripts/MetaProgressService.ts`：轻度肉鸽局外双货币（米饭 / VISA核心）、天赋、武器库、站点词条、祝福池与持久化服务。
- `assets/scripts/OutOfMatchUi.ts`：大厅、战前祝福、天赋、武器库、站点、成就图鉴与结算界面描述。
- `assets/scripts/ZombieGatePresentation.ts`：地图、角色、门、敌人和 HUD 的绘制描述。
- `assets/scripts/ZombieGateGame.ts`：Cocos 输入、资源加载和渲染适配，主场景入口。
- `assets/scripts/LoadingUi.ts`、`MovePadUi.ts`、`CombatHudUi.ts`：加载、换道和战斗 HUD。
- `assets/scripts/LeaderboardService.ts`：本地及微信小游戏排行榜桥接。
- `preview/zombie-gate.html`、`tools/preview.cjs`：本地 Canvas 试玩工具。
- `tests/zombie-gate.cjs`：规则与表现层测试。
- `docs/design/`：玩法、空间、敌人和开发计划文档。

角色精灵和加载海报位于 `assets/resources/art/`。`library/`、`temp/` 是 Cocos 编辑器生成的导入缓存。
