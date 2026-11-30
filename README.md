# DEEPSEA · 向僵尸开炮前期

Cocos Creator **3.8.7** / TypeScript / 720 × 1280 竖屏 2D 游戏。

## 玩法

玩家控制 DeepSeek 大肥鱼小队，在五条格子车道上持续向前推进：

- 左右换道选择门，门的效果包括 `+N`、`−N`、`×2` 和 `÷2`。
- 小队自动向前射击，清理进入射程的飞飞鼠和可破坏武器箱。
- 武器箱被击破后提升武器档位：小水枪、双喷、强袭。
- 普通飞飞鼠会在接近后追击，坦克飞飞鼠拥有更高生命值。
- 敌人接触前线会消耗小队人数；人数归零失败，坚持约 72 秒则胜利。
- 支持键盘、鼠标、触屏、左右按钮和手势换道，局内可暂停并查看排行榜。

画面采用格子地面、像素砖块、角色精灵和 `Graphics` 2D 绘制，不使用 3D 模型或透视摄像机。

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
- `assets/scripts/ZombieGateModel.ts`：与 Cocos 无关的核心规则层。
- `assets/scripts/ZombieGatePresentation.ts`：地图、角色、门、敌人和 HUD 的绘制描述。
- `assets/scripts/ZombieGateGame.ts`：Cocos 输入、资源加载和渲染适配，主场景入口。
- `assets/scripts/LoadingUi.ts`、`MovePadUi.ts`、`CombatHudUi.ts`：加载、换道和战斗 HUD。
- `assets/scripts/LeaderboardService.ts`：本地及微信小游戏排行榜桥接。
- `preview/zombie-gate.html`、`tools/preview.cjs`：本地 Canvas 试玩工具。
- `tests/zombie-gate.cjs`：规则与表现层测试。
- `docs/design/`：玩法、空间、敌人和开发计划文档。

角色精灵和加载海报位于 `assets/resources/art/`。`library/`、`temp/` 是 Cocos 编辑器生成的导入缓存。
