const CLEARED_KEY = 'deepsea_cleared_stages';
const DAILY_KEY = 'deepsea_daily_score';

// Logical viewport matching LB_UI.viewportW x LB_UI.viewportH in assets/scripts/ui/combat/LeaderboardUi.ts
const LOGICAL_W = 516;
const LOGICAL_H = 382;

const COLORS = {
  bg: '#100b1e',
  row: '#21193b',
  row1: '#31234a',
  row2: '#272245',
  row3: '#2c2040',
  rowSelf: '#1a4f78',
  border: '#4f3f80',
  border1: '#f0b238',
  border2: '#9eb2cc',
  border3: '#d68849',
  borderSelf: '#ffe45c',
  text: '#fff7e8',
  white: '#ffffff',
  muted: '#8c80ab',
  cyan: '#8ef5ff',
  cyanBorder: '#3ed4f0',
  gold: '#ffe45c',
  divider: '#4a397a',
  selfCard: '#153b5c',
};

const AVATAR_COLORS = ['#f0b238', '#3ed4f0', '#4da6ff', '#c7a6ff', '#ff8a5c', '#69f2a8', '#9eb2cc'];
const avatarCache = Object.create(null);

let selfProfile = null;
let lastState = {
  tab: 'stages',
  page: 0,
  pageSize: 5,
  dateKey: todayKey(),
  selfCleared: 0,
  selfDailyScore: 0,
  users: [],
  loaded: false,
};

function todayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

function formatNumber(n) {
  const val = Math.max(0, Math.floor(Number(n) || 0));
  return String(val).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function formatMetric(value, tab) {
  return tab === 'daily' ? `${formatNumber(value)} 分` : `${Math.max(0, Math.floor(value || 0))} 关`;
}

function parseDailyScore(raw, dateKey) {
  if (!raw) return 0;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.date === dateKey) {
      return Math.max(0, Math.floor(Number(parsed.score) || 0));
    }
    return 0;
  } catch (_) {
    return 0;
  }
}

function truncateName(name, maxLen) {
  const s = String(name || '深海舰长').trim() || '深海舰长';
  return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
}

function drawSquareBox(ctx, x, y, w, h, fill, border, lineWidth) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
  }
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = lineWidth || 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  }
}

function fetchSelfProfile(cb) {
  if (selfProfile || typeof wx.getUserInfo !== 'function') {
    cb();
    return;
  }
  wx.getUserInfo({
    openIdList: ['selfOpenId'],
    success: (res) => {
      if (res && res.data && res.data[0]) {
        selfProfile = res.data[0];
      }
      cb();
    },
    fail: () => cb(),
  });
}

function getAvatarImage(url) {
  if (!url || typeof wx.createImage !== 'function') return null;
  const cached = avatarCache[url];
  if (cached) return cached.ready ? cached.img : null;
  const img = wx.createImage();
  const entry = { img, ready: false };
  avatarCache[url] = entry;
  img.onload = () => {
    entry.ready = true;
    renderCurrent();
  };
  img.onerror = () => {
    entry.ready = false;
  };
  img.src = url;
  return null;
}

function buildRows(state) {
  const isDaily = state.tab === 'daily';
  const rows = (state.users || []).map((user, idx) => {
    const kvList = user.KVDataList || [];
    const clearedItem = kvList.find((kv) => kv.key === CLEARED_KEY);
    const dailyItem = kvList.find((kv) => kv.key === DAILY_KEY);
    const cleared = Math.max(0, Math.floor(Number(clearedItem && clearedItem.value) || 0));
    const daily = parseDailyScore(dailyItem && dailyItem.value, state.dateKey);
    const isSelf = Boolean(
      selfProfile
      && ((selfProfile.openId && user.openid && selfProfile.openId === user.openid)
        || (selfProfile.avatarUrl && user.avatarUrl && selfProfile.avatarUrl === user.avatarUrl && selfProfile.nickName === user.nickname)),
    );
    return {
      name: user.nickname || '深海舰长',
      avatarUrl: user.avatarUrl || '',
      avatarColor: AVATAR_COLORS[idx % AVATAR_COLORS.length],
      value: isDaily ? daily : cleared,
      self: isSelf,
    };
  });

  // Ensure self always has a deterministic fallback value from main domain if cloud list lags
  const selfIdx = rows.findIndex((r) => r.self);
  const localVal = isDaily ? state.selfDailyScore : state.selfCleared;
  if (selfIdx >= 0) {
    rows[selfIdx].value = Math.max(rows[selfIdx].value, localVal);
  } else if (selfProfile || localVal > 0) {
    rows.push({
      name: (selfProfile && selfProfile.nickName) || '我',
      avatarUrl: (selfProfile && selfProfile.avatarUrl) || '',
      avatarColor: COLORS.gold,
      value: localVal,
      self: true,
    });
  }

  rows.sort((a, b) => {
    if (b.value !== a.value) return b.value - a.value;
    return a.self ? -1 : b.self ? 1 : 0;
  });
  return rows;
}

function getSharedCanvas() {
  if (typeof wx !== 'undefined' && typeof wx.getSharedCanvas === 'function') {
    return wx.getSharedCanvas();
  }
  return typeof sharedCanvas !== 'undefined' ? sharedCanvas : null;
}

function renderCurrent() {
  const canvas = getSharedCanvas();
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const cw = canvas.width || LOGICAL_W;
  const ch = canvas.height || LOGICAL_H;

  ctx.save();
  ctx.clearRect(0, 0, cw, ch);
  ctx.scale(cw / LOGICAL_W, ch / LOGICAL_H);

  // Inner viewport background (matches main domain clean sharp pixel well)
  drawSquareBox(ctx, 0, 0, LOGICAL_W, LOGICAL_H, COLORS.bg, '#322757', 2);

  if (!lastState.loaded) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = 'bold 18px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('正在同步微信好友榜...', LOGICAL_W / 2, LOGICAL_H / 2);
    ctx.restore();
    return;
  }

  const allRows = buildRows(lastState);
  const pageSize = Math.max(1, lastState.pageSize || 5);
  const totalPages = Math.max(1, Math.ceil(allRows.length / pageSize));
  const safePage = Math.max(0, Math.min(totalPages - 1, lastState.page || 0));
  const startIdx = safePage * pageSize;
  const visible = allRows.slice(startIdx, startIdx + pageSize);

  const rowW = 500;
  const rowH = 50;
  const rowX = (LOGICAL_W - rowW) / 2;

  if (!visible.length) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = 'bold 20px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lastState.tab === 'daily' ? '今日暂无好友上榜' : '暂无好友通关数据', LOGICAL_W / 2, 146);
  } else {
    visible.forEach((row, index) => {
      const rank = startIdx + index + 1;
      const cy = 32 + index * 58;
      const top = cy - rowH / 2;

      // Clean, uniform, flat itemTpl row (matches main domain calm hierarchy)
      const rowFill = row.self ? '#182e4a' : index % 2 === 0 ? '#1b1530' : '#17112a';
      const rowStroke = row.self ? '#3b88bf' : '#2d244d';
      drawSquareBox(ctx, rowX, top, rowW, rowH, rowFill, rowStroke, row.self ? 2 : 1.5);

      // Subtle left accent bar only for Top 3 or Self
      const accentBar = row.self
        ? '#5ce8ff'
        : rank === 1 ? '#f5c542' : rank === 2 ? '#cad8ea' : rank === 3 ? '#d98445' : null;
      if (accentBar) {
        ctx.fillStyle = accentBar;
        ctx.fillRect(rowX + 1, top + 2, 4, rowH - 4);
      }

      // Compact Rank Medal Badge (Top 3 carry gold/silver/bronze; 4+ stay quiet)
      if (rank <= 3) {
        const badgeFill = rank === 1 ? '#f5c542' : rank === 2 ? '#cad8ea' : '#d98445';
        drawSquareBox(ctx, rowX + 25, cy - 13, 34, 26, badgeFill, '#07040f', 2);
        ctx.fillStyle = '#1c1204';
        ctx.font = 'bold 16px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(rank), rowX + 42, cy + 1);
      } else {
        ctx.fillStyle = row.self ? COLORS.cyan : '#8f83b3';
        ctx.font = 'bold 16px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(rank), rowX + 42, cy + 1);
      }

      // Uniform calm avatar frame (real WeChat image or quiet monogram)
      const avX = rowX + 75;
      const avY = cy - 15;
      const img = getAvatarImage(row.avatarUrl);
      if (img) {
        ctx.drawImage(img, avX, avY, 30, 30);
        drawSquareBox(ctx, avX, avY, 30, 30, null, row.self ? '#5ce8ff' : '#43366e', 1.5);
      } else {
        drawSquareBox(ctx, avX, avY, 30, 30, row.self ? '#22466e' : '#251e40', row.self ? '#5ce8ff' : '#43366e', 1.5);
        ctx.fillStyle = row.self ? COLORS.gold : '#d0c6eb';
        ctx.font = 'bold 15px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateName(row.name, 1), avX + 15, cy + 1);
      }

      // Nickname
      ctx.fillStyle = row.self ? COLORS.white : '#ede6ff';
      ctx.font = 'bold 17px Arial';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const baseName = truncateName(row.name, row.self ? 7 : 8);
      const label = row.self && baseName !== '我' ? `${baseName} (我)` : baseName;
      ctx.fillText(label, rowX + 120, cy + 1);

      // Metric value
      ctx.fillStyle = row.self || rank === 1 ? COLORS.gold : COLORS.cyan;
      ctx.font = 'bold 18px Arial';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatMetric(row.value, lastState.tab), rowX + rowW - 18, cy + 1);
    });
  }

  // Divider + Calm Pinned Self Summary Bar
  ctx.fillStyle = '#35295c';
  ctx.fillRect(rowX, 300, rowW, 2);

  const selfIndex = allRows.findIndex((r) => r.self);
  const selfRow = selfIndex >= 0
    ? allRows[selfIndex]
    : { name: '我', value: lastState.tab === 'daily' ? lastState.selfDailyScore : lastState.selfCleared, self: true };
  const selfRank = selfIndex >= 0 && selfRow.value > 0 ? selfIndex + 1 : null;
  const isFirst = selfRank === 1;

  let hint = lastState.tab === 'daily' ? '完成任意一局即可上榜' : '通关第 1 关即可上榜';
  if (selfRow.value > 0) {
    if (isFirst) {
      hint = lastState.tab === 'daily' ? '已登顶今日积分榜！' : '已登顶好友通关榜！';
    } else if (selfIndex > 0) {
      const target = allRows[selfIndex - 1];
      const delta = Math.max(1, target.value - selfRow.value);
      const deltaText = lastState.tab === 'daily' ? `${formatNumber(delta)} 分` : `${delta} 关`;
      hint = `距「${truncateName(target.name, 6)}」还差 ${deltaText}`;
    } else {
      hint = '继续冲刺更高名次';
    }
  }

  const cardY = 309;
  const cardH = 64;
  drawSquareBox(ctx, rowX, cardY, rowW, cardH, '#152942', isFirst ? '#f5c542' : '#3a8abf', 2);
  ctx.fillStyle = isFirst ? COLORS.gold : '#5ce8ff';
  ctx.fillRect(rowX + 1, cardY + 2, 4, cardH - 4);
  drawSquareBox(
    ctx,
    rowX + 18,
    cardY + 16,
    60,
    32,
    isFirst ? '#f5c542' : '#0f2036',
    isFirst ? '#07040f' : '#3a8abf',
    1.5,
  );
  ctx.fillStyle = isFirst ? '#1c1204' : COLORS.cyan;
  ctx.font = selfRank ? 'bold 17px Arial' : 'bold 13px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(selfRank ? `#${selfRank}` : '未上榜', rowX + 48, cardY + 32);

  ctx.fillStyle = COLORS.white;
  ctx.font = 'bold 15px Arial';
  ctx.textAlign = 'left';
  ctx.fillText('我的当前战绩', rowX + 94, cardY + 21);

  ctx.fillStyle = COLORS.cyan;
  ctx.font = 'bold 13px Arial';
  ctx.fillText(hint, rowX + 94, cardY + 44);

  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 20px Arial';
  ctx.textAlign = 'right';
  ctx.fillText(formatMetric(selfRow.value, lastState.tab), rowX + rowW - 18, cardY + 32);

  ctx.restore();
}

wx.onMessage((message) => {
  if (!message) return;
  if (message.type === 'engine' && message.event === 'viewport') {
    renderCurrent();
    return;
  }
  if (message.type !== 'leaderboard') return;
  const tab = message.tab === 'daily' ? 'daily' : 'stages';
  const page = Math.max(0, Math.floor(Number(message.page) || 0));
  const pageSize = Math.max(1, Math.floor(Number(message.pageSize) || 5));
  const dateKey = typeof message.dateKey === 'string' && message.dateKey ? message.dateKey : todayKey();
  const clearedKey = message.clearedKey || CLEARED_KEY;
  const dailyScoreKey = message.dailyScoreKey || DAILY_KEY;

  lastState.tab = tab;
  lastState.page = page;
  lastState.pageSize = pageSize;
  lastState.dateKey = dateKey;
  lastState.selfCleared = Math.max(0, Math.floor(Number(message.selfCleared) || 0));
  lastState.selfDailyScore = Math.max(0, Math.floor(Number(message.selfDailyScore) || 0));

  fetchSelfProfile(() => {
    wx.getFriendCloudStorage({
      keyList: [clearedKey, dailyScoreKey],
      success: (result) => {
        lastState.users = (result && result.data) || [];
        lastState.loaded = true;
        renderCurrent();
      },
      fail: () => {
        lastState.users = [];
        lastState.loaded = true;
        renderCurrent();
      },
    });
  });
});

// Initial dark-purple placeholder so SubContextView never flashes blank white.
renderCurrent();
