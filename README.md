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

- `assets/scripts/ZombieGateGame.ts`：Cocos 主场景入口（保留原路径与 `.meta` UUID 绑定）。
- `assets/scripts/core/`：与 Cocos 无关的局内核心规则层（`ZombieGateConfig.ts`、`ZombieGateLevel.ts`、`ZombieGateModel.ts`）。
- `assets/scripts/meta/`：轻度肉鸽局外系统（`MetaTypes.ts`、`MetaDefs.ts`、`MetaSave.ts`、`MetaLogic.ts`、`MetaProgressService.ts`）。
- `assets/scripts/ui/out/`：局外共享控制器（`OutOfMatchController.ts`）、主题组件、图标与独立页面（`pages/`）。
- `assets/scripts/ui/combat/`：局内 2D 表现、HUD、换道垫、加载页与排行榜 UI。
- `assets/scripts/render3d/`：3D 跑道渲染（`CombatTrack3D.ts`）、像素贴图与体素模型（`voxel/`）。
- `assets/scripts/platform/`：Cocos `DrawCommand` 节点池渲染器（`DrawCommandRenderer.ts`）、按钮封装与微信排行榜桥接。
- `preview/zombie-gate.html`、`tools/preview.cjs`：本地 Canvas 试玩工具（自动解析子目录依赖）。
- `tests/`：按领域拆分的自动化测试（`combat.test.cjs`、`meta.test.cjs`、`ui.test.cjs`、`voxel.test.cjs`）。
- `docs/design/`：玩法、空间、敌人和开发计划文档。

角色精灵和加载海报位于 `assets/resources/art/`。`library/`、`temp/` 是 Cocos 编辑器生成的导入缓存。
