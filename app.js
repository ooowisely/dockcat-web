/**
 * DockCat 官网全交互实时舞台
 * - 使用项目 CatVectorRenderer.swift 原生离屏导出的 9 行完整精灵表（7 品种）
 * - 默认采用小猫体型 CatSizePreset.small (0.8x)，可通过右键菜单切换 0.8x / 1.0x / 1.25x
 * - 完整移植原生交互：悬停摸头、点击蹦跳、睡醒惊跳+伸懒腰打哈欠、左键拖拽拎起晃尾、
 *   趴顶拍打 Dock（原生水波+随机符号）、逗蝴蝶、大雪积雪、右键菜单、
 *   开大会多猫剧本（贴贴/玩毛线球/弓背对峙/动漫烟雾大乱斗+贴创可贴）与真实七品种音效。
 */
(() => {
  'use strict';

  // MARK: - 1. 一键复制命令与 Toast
  const copyBtn = document.getElementById('copyCommand');
  const toastEl = document.getElementById('toast');
  function showToast(text) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.remove('show'), 1900);
  }
  copyBtn?.addEventListener('click', async () => {
    const cmdEl = document.getElementById('terminalCommand');
    if (!cmdEl) return;
    const text = cmdEl.textContent.trim();
    try {
      await navigator.clipboard.writeText(text);
      const old = copyBtn.textContent;
      copyBtn.textContent = '已复制';
      showToast('安装命令已复制');
      setTimeout(() => { copyBtn.textContent = old; }, 1800);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(cmdEl);
      const sel = getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      showToast('请按 ⌘C 复制选中的命令');
    }
  });

  // MARK: - 2. 7 个真实品种元数据与真实声线参数（对齐 CatSoundEffectService.swift）
  const BREEDS = {
    black: {
      name: '小黑猫', voice: '沉稳低磁「嗯喵~」', quote: '别慌，我帮你看着 Dock。',
      audio: { pitch: -290, rate: 0.94, gain: 0.72, lowFreq: 260, lowDB: 4.5, midFreq: 1200, midDB: -1.0, highFreq: 3600, highDB: -2.5, secondDelay: 0 }
    },
    siamese: {
      name: '暹罗猫', voice: '话痨鼻音「哇呜—喵！」（招牌二连叫）', quote: '哇呜—喵！今天代码写完了吗？',
      audio: { pitch: 130, rate: 0.88, gain: 0.76, lowFreq: 240, lowDB: -3.0, midFreq: 1350, midDB: 7.5, highFreq: 3200, highDB: 1.5, secondDelay: 0.56, dPitch: 110, dRate: 1.2, dGain: 0.82 }
    },
    calico: {
      name: '三花猫', voice: '娇甜软糯奶音「咪呀~」', quote: '今天也要开心喵。',
      audio: { pitch: 470, rate: 1.12, gain: 0.68, lowFreq: 220, lowDB: -4.0, midFreq: 1650, midDB: 1.5, highFreq: 2800, highDB: 4.0, secondDelay: 0 }
    },
    orange: {
      name: '橘猫', voice: '憨厚圆润「嗷呜~喵」', quote: '工作累了，先吃点小鱼干吧。',
      audio: { pitch: -440, rate: 0.82, gain: 0.78, lowFreq: 230, lowDB: 6.5, midFreq: 900, midDB: 1.0, highFreq: 3200, highDB: -4.0, secondDelay: 0 }
    },
    cow: {
      name: '奶牛猫', voice: '元气搞怪「喵！喵！」（二连上扬）', quote: '喵！喵！看我拍这个图标！',
      audio: { pitch: 250, rate: 1.32, gain: 0.72, lowFreq: 260, lowDB: -2.0, midFreq: 1850, midDB: 3.5, highFreq: 3500, highDB: 2.0, secondDelay: 0.32, dPitch: 160, dRate: 1.38, dGain: 0.92 }
    },
    silver: {
      name: '银渐层', voice: '优雅轻柔夹子音「咪~呜」', quote: '记得喝水，保持优雅哦。',
      audio: { pitch: 600, rate: 1.05, gain: 0.60, lowFreq: 240, lowDB: -5.0, midFreq: 1500, midDB: 1.0, highFreq: 3400, highDB: 4.5, secondDelay: 0 }
    },
    jianzhou: {
      name: '简州猫', voice: '中气十足「喵呜！」', quote: '有蝴蝶！交给我来抓！',
      audio: { pitch: -110, rate: 1.02, gain: 0.80, lowFreq: 300, lowDB: 2.0, midFreq: 720, midDB: 5.0, highFreq: 2300, highDB: 3.0, secondDelay: 0 }
    }
  };
  const BREED_KEYS = Object.keys(BREEDS);

  // 原生 CatVectorRenderer 精灵表尺寸与锚点（0.75x 移动端安全尺寸：2808×1080 ≈ 3.03MP）
  const SPRITE_EXPORT_SCALE = 0.75;
  const CELL_W = 117;
  const CELL_H = 108;
  const GROUND_FROM_TOP = 84; // 108 - 24
  const ANIMS = {
    walk:     { row: 0, frames: 24, fps: 30 },
    sit:      { row: 1, frames: 16, fps: 12 },
    sleep2:   { row: 2, frames: 20, fps: 5.5 },
    tap:      { row: 3, frames: 24, fps: 18 },
    jump:     { row: 4, frames: 12, fps: 20 },
    standoff: { row: 5, frames: 8,  fps: 10 },
    dangle:   { row: 6, frames: 16, fps: 12 },
    stretch:  { row: 7, frames: 16, fps: 10 },
    bandage:  { row: 8, frames: 16, fps: 20 },
    sleep1:   { row: 9, frames: 16, fps: 5.5 }
  };

  // 直接使用原生 HTMLImageElement + img.decode()，避免移动端 Safari/WebView 对
  // createImageBitmap() 大图纹理淘汰导致的静默空白（部分猫咪显示不出来）
  const SPRITE_VERSION = '6';
  const sprites = {};
  const spriteReady = {};
  const spriteRetries = {};
  function loadSprite(breed, forcePng = false) {
    const cached = sprites[breed];
    if (cached && !forcePng) return cached;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      spriteReady[breed] = true;
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {});
      }
    };
    img.onerror = () => {
      spriteReady[breed] = false;
      const attempt = (spriteRetries[breed] || 0) + 1;
      spriteRetries[breed] = attempt;
      if (!forcePng && attempt === 1) {
        // 兼容极老浏览器或 WebP 异常：自动无缝回退 PNG
        delete sprites[breed];
        loadSprite(breed, true);
      } else if (attempt <= 3) {
        delete sprites[breed];
        setTimeout(() => { loadSprite(breed, true); }, attempt * 900);
      }
    };
    img.src = forcePng
      ? `assets/sprites/${breed}.png?v=5`
      : `assets/sprites/${breed}.webp?v=${SPRITE_VERSION}`;
    sprites[breed] = img;
    return img;
  }
  // 首屏仅加载默认三花猫精灵表（约 371 KB），其余品种在切换毛色或开大会时按需加载，显著减轻弱网首屏压力
  loadSprite('calico');

  // MARK: - 3. Canvas 舞台状态与实体（纯视觉静音体验）
  const canvas = document.getElementById('dockCanvas');
  const stageEl = document.getElementById('catStage');
  const hintEl = document.getElementById('stageHint');
  const msgEl = document.getElementById('catMessage');
  if (!canvas || !stageEl) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1:1 动态跟随舞台真实 CSS 尺寸与 Retina DPR，彻底消除拉伸与模糊
  let W = 600;
  let H = 288;
  const DOCK = { x: 30, y: 226, w: 540, h: 50, r: 15 };
  const DOCK_PIXEL_RATIO = 0.85;
  // 固定使用小猫体型 0.8x（与 macOS 原生版「小巧 (0.8x)」一致），并补偿精灵表导出倍率
  const sizeScalePreset = 0.8;
  const getCatDrawScale = () => sizeScalePreset * DOCK_PIXEL_RATIO;
  const getSpriteDrawScale = () => getCatDrawScale() / SPRITE_EXPORT_SCALE;
  let WALK_Y = DOCK.y;
  let TRACK_MIN = DOCK.x + 42;
  let TRACK_MAX = DOCK.x + DOCK.w - 42;
  let cats = [];

  function syncCanvasSize() {
    const rect = stageEl.getBoundingClientRect();
    const cssW = Math.max(260, Math.round(canvas.clientWidth || rect.width));
    const cssH = Math.max(180, Math.round(canvas.clientHeight || rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const oldWalkY = WALK_Y;
    W = cssW;
    H = cssH;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const isMobile = window.matchMedia('(max-width: 620px)').matches;
    const dockW = W * (isMobile ? 0.94 : 0.90);
    const dockH = isMobile ? 42 : 50;
    DOCK.w = dockW;
    DOCK.h = dockH;
    DOCK.x = (W - dockW) * 0.5;
    DOCK.y = H - 12 - dockH;
    DOCK.r = isMobile ? 12 : 15;
    WALK_Y = DOCK.y;
    TRACK_MIN = DOCK.x + 36;
    TRACK_MAX = DOCK.x + DOCK.w - 36;

    for (const c of cats) {
      if (Math.abs(c.y - oldWalkY) < 4 || c.y > WALK_Y) c.y = WALK_Y;
      c.x = Math.max(TRACK_MIN, Math.min(TRACK_MAX, c.x));
    }
  }
  syncCanvasSize();
  if (window.ResizeObserver) {
    new ResizeObserver(syncCanvasSize).observe(canvas);
  }
  window.addEventListener('resize', syncCanvasSize);

  let currentBreed = 'calico';
  let partyMode = false;
  let snowMode = false;
  let butterflyMode = false;
  let tapDockMode = false;
  let hintDismissed = false;

  const mouse = { x: W * 0.5, y: H * 0.4, inside: false };
  const butterfly = { x: W * 0.62, y: DOCK.y - 96, phase: 0 };
  const particles = [];
  const snowflakes = [];
  let snowDepth = 0; // 0 ~ 1 积雪厚度（对齐原生 SolarTermEffects.swift）
  const smokeClouds = []; // 动漫烟雾大乱斗实体
  const yarnBalls = [];   // 玩毛线球实体
  let dragCat = null;
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  let dragStartPos = { x: 0, y: 0 };
  let didDragMove = false;

  // 1:1 复刻原生 SolarTermEffects.swift 三层景深雪花（远景微雪 / 中景轻雪 / 近景柔焦雪点）
  function makeSnowflake(randomY = false) {
    const roll = Math.random();
    let r, vy, opacity, layer;
    if (roll < 0.50) {
      layer = 0; // 远景微雪
      r = 0.9 + Math.random() * 0.6;
      vy = 14 + Math.random() * 10;
      opacity = 0.42 + Math.random() * 0.20;
    } else if (roll < 0.85) {
      layer = 1; // 中景轻雪
      r = 1.6 + Math.random() * 0.7;
      vy = 22 + Math.random() * 14;
      opacity = 0.65 + Math.random() * 0.20;
    } else {
      layer = 2; // 近景柔焦雪点（绘制在猫咪前方增强立体感）
      r = 2.4 + Math.random() * 1.0;
      vy = 30 + Math.random() * 16;
      opacity = 0.80 + Math.random() * 0.16;
    }
    return {
      x: Math.random() * W,
      y: randomY ? Math.random() * (DOCK.y + 4) : -r - Math.random() * 18,
      r,
      vy,
      driftAmp: 7 + Math.random() * 11,
      driftFreq: 0.8 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      opacity,
      layer
    };
  }
  for (let i = 0; i < 68; i++) {
    snowflakes.push(makeSnowflake(true));
  }

  function dismissHint() {
    if (!hintDismissed && hintEl) {
      hintDismissed = true;
      hintEl.classList.add('gone');
    }
  }

  function sizeLabel() {
    if (sizeScalePreset <= 0.85) return '小猫体型 0.8x';
    if (sizeScalePreset <= 1.05) return '标准体型 1.0x';
    return '大猫体型 1.25x';
  }

  function updateStatusUI(customMsg) {
    const pal = BREEDS[currentBreed] || BREEDS.calico;
    if (msgEl) msgEl.textContent = customMsg || pal.quote;
  }

  function spawnParticle(kind, x, y) {
    particles.push({
      kind,
      x,
      y,
      vx: (Math.random() - 0.5) * 26,
      vy: kind === 'zzz' ? -24 : -42 - Math.random() * 14,
      age: 0,
      life: kind === 'zzz' ? 1.5 : 0.95
    });
  }

  class WebCat {
    constructor(breed, x, facingRight = true) {
      this.breed = breed;
      this.x = x;
      this.y = WALK_Y;
      this.facingRight = facingRight;
      this.state = 'walk'; // walk | sit | nap | tap | jump | standoff | dangle | stretch | bandage | hidden
      this.stateTimer = 3.2 + Math.random() * 4.0;
      this.animTime = Math.random() * 4;
      this.jumpY = 0;
      this.fightCooldown = 2.0 + Math.random() * 2.5;
      this.zzzTimer = 1.1;
      this.heartCooldown = 0;
      this.bandageTimer = 0;
      this.nextStateAfterJump = null;
      this.sleepVariant = Math.random() < 0.5 ? 0 : 1;
    }

    isHovered(mx, my) {
      const s = getCatDrawScale();
      return Math.abs(mx - this.x) < 42 * s && my > this.y - this.jumpY - 82 * s && my < this.y - this.jumpY + 14 * s;
    }

    triggerJump(wakeFromNap = false) {
      this.state = 'jump';
      this.stateTimer = 0.56;
      this.animTime = 0;
      if (wakeFromNap) {
        spawnParticle('spark', this.x, this.y - 78);
        spawnParticle('spark', this.x + 18, this.y - 70);
        this.nextStateAfterJump = 'stretch';
      } else {
        spawnParticle('heart', this.x, this.y - 80);
        this.nextStateAfterJump = null;
      }
    }

    triggerNap(variant = null) {
      if (variant === 0 || variant === 1) {
        this.sleepVariant = variant;
      } else {
        this.sleepVariant = Math.random() < 0.5 ? 0 : 1;
      }
      this.state = 'nap';
      this.stateTimer = 10 + Math.random() * 6;
      this.animTime = 0;
      this.jumpY = 0;
      this.y = WALK_Y;
    }

    triggerTapDock() {
      this.state = 'tap';
      this.stateTimer = 6.5;
      this.animTime = 0;
      this.jumpY = 0;
      this.y = WALK_Y;
    }

    triggerStretch() {
      this.state = 'stretch';
      this.stateTimer = 1.9;
      this.animTime = 0;
      this.jumpY = 0;
    }

    update(dt) {
      this.animTime += dt;
      this.fightCooldown = Math.max(0, this.fightCooldown - dt);
      this.heartCooldown = Math.max(0, this.heartCooldown - dt);
      if (this.bandageTimer > 0) this.bandageTimer -= dt;

      if (this.state === 'hidden' || this.state === 'dangle') return;

      // 从高处松手后平滑落回 Dock 顶边
      if (this.y < WALK_Y) {
        this.y = Math.min(WALK_Y, this.y + 420 * dt);
      }

      const hovered = !dragCat && mouse.inside && this.isHovered(mouse.x, mouse.y);
      if (hovered && this.state === 'walk') {
        this.state = 'sit';
        this.stateTimer = 1.4;
      }
      if (hovered && this.heartCooldown <= 0 && this.state !== 'standoff') {
        spawnParticle('heart', this.x + (Math.random() - 0.5) * 22, this.y - 76 * sizeScalePreset / 0.8);
        this.heartCooldown = 0.65;
      }

      if (butterflyMode && this.state !== 'jump' && this.state !== 'standoff') {
        this.facingRight = butterfly.x >= this.x;
        const dist = Math.hypot(butterfly.x - this.x, butterfly.y - (this.y - 44));
        if (dist < 120) {
          this.state = 'jump';
          this.stateTimer = 0.58;
          this.animTime = 0;
          this.nextStateAfterJump = null;
          spawnParticle('spark', this.x + (this.facingRight ? 28 : -28), this.y - 72);
        } else {
          this.state = 'sit';
          this.stateTimer = 0.8;
        }
      }

      if (this.state === 'walk' || this.state === 'bandage') {
        const dir = this.facingRight ? 1 : -1;
        // 与原生 CatStateMachine.walkSpeed 比例严格对齐，消除滑步与顿挫感
        const walkSpeedPx = (2 * 6.2 / (0.56 * 0.8)) * getCatDrawScale();
        this.x += dir * walkSpeedPx * dt;
        this.jumpY = 0;
        if (this.x > TRACK_MAX) { this.x = TRACK_MAX; this.facingRight = false; }
        if (this.x < TRACK_MIN) { this.x = TRACK_MIN; this.facingRight = true; }
        if (this.state === 'bandage' && this.bandageTimer <= 0) {
          this.state = 'walk';
        }
        this.stateTimer -= dt;
        if (this.stateTimer <= 0 && this.state === 'walk') {
          const r = Math.random();
          if (r < 0.24) {
            this.triggerNap();
          } else if (r < 0.44 && !partyMode) {
            this.triggerTapDock();
          } else {
            this.state = 'sit';
            this.stateTimer = 2.2 + Math.random() * 2.2;
          }
        }
      } else if (this.state === 'sit') {
        this.jumpY = 0;
        if (!hovered && !butterflyMode) {
          this.stateTimer -= dt;
          if (this.stateTimer <= 0) {
            this.state = 'walk';
            this.stateTimer = 4 + Math.random() * 4;
          }
        }
      } else if (this.state === 'nap') {
        this.jumpY = 0;
        this.zzzTimer -= dt;
        if (this.zzzTimer <= 0) {
          spawnParticle('zzz', this.x + (this.facingRight ? 24 : -24), this.y - 44);
          this.zzzTimer = 1.65;
        }
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.triggerStretch();
        }
      } else if (this.state === 'stretch') {
        this.jumpY = 0;
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = 'walk';
          this.stateTimer = 4 + Math.random() * 4;
        }
      } else if (this.state === 'tap') {
        this.jumpY = 0;
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = 'walk';
          this.stateTimer = 4 + Math.random() * 4;
        }
      } else if (this.state === 'jump') {
        this.stateTimer -= dt;
        // 原生 jump 帧已包含完整抛物线跃起高度，避免重复叠加跳动
        this.jumpY = 0;
        if (this.stateTimer <= 0) {
          this.jumpY = 0;
          if (this.nextStateAfterJump === 'stretch') {
            this.nextStateAfterJump = null;
            this.triggerStretch();
          } else {
            this.state = butterflyMode ? 'sit' : 'walk';
            this.stateTimer = 3.2 + Math.random() * 4;
          }
        }
      } else if (this.state === 'standoff') {
        this.jumpY = 0;
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = 'walk';
          this.facingRight = !this.facingRight;
          this.stateTimer = 3 + Math.random() * 4;
        }
      }
    }
  }

  cats = [new WebCat(currentBreed, W * 0.5, true)];

  function rebuildCats() {
    smokeClouds.length = 0;
    yarnBalls.length = 0;
    if (partyMode) {
      const span = TRACK_MAX - TRACK_MIN;
      cats = BREED_KEYS.map((key, i) => {
        loadSprite(key);
        const cx = TRACK_MIN + (span * (i + 0.5)) / BREED_KEYS.length;
        return new WebCat(key, cx, i % 2 === 0);
      });
    } else {
      loadSprite(currentBreed);
      const keepX = cats[0] ? cats[0].x : W * 0.5;
      const keepDir = cats[0] ? cats[0].facingRight : true;
      cats = [new WebCat(currentBreed, Math.max(TRACK_MIN, Math.min(TRACK_MAX, keepX)), keepDir)];
    }
  }

  // MARK: - 5. 绘制原生精灵、烟雾大乱斗、毛线球、Dock 与粒子
  function drawCat(cat) {
    if (cat.state === 'hidden') return;
    const src = loadSprite(cat.breed);
    if (!src || !src.complete || src.naturalWidth === 0) return;

    const animKey = cat.state === 'nap' ? (cat.sleepVariant === 0 ? 'sleep1' : 'sleep2') : cat.state;
    const anim = ANIMS[animKey] || ANIMS.sit;
    let frameIndex;
    if (cat.state === 'jump') {
      const p = 1 - Math.max(0, cat.stateTimer / 0.56);
      frameIndex = Math.min(anim.frames - 1, Math.floor(p * anim.frames));
    } else if (cat.state === 'stretch') {
      const p = 1 - Math.max(0, cat.stateTimer / 1.9);
      frameIndex = Math.min(anim.frames - 1, Math.floor(p * anim.frames));
    } else {
      frameIndex = Math.floor(cat.animTime * anim.fps) % anim.frames;
    }

    const drawScale = getSpriteDrawScale();
    const sx = frameIndex * CELL_W;
    const sy = anim.row * CELL_H;
    const drawW = CELL_W * drawScale;
    const drawH = CELL_H * drawScale;
    const anchorY = GROUND_FROM_TOP * drawScale;

    ctx.save();
    ctx.translate(Math.round(cat.x * 2) * 0.5, Math.round((cat.y - cat.jumpY) * 2) * 0.5);
    if (!cat.facingRight) ctx.scale(-1, 1);
    ctx.drawImage(src, sx, sy, CELL_W, CELL_H, -drawW * 0.5, -anchorY, drawW, drawH);
    ctx.restore();
  }

  const DOCK_ICONS = [
    ['#4f9cf9', '#2b6de0'], ['#2c2c34', '#16161b'], ['#ff7a59', '#e54d2e'],
    ['#34c759', '#1f9d42'], ['#ffd166', '#f4a236'], ['#a78bfa', '#7c5ce6'],
    ['#38bdf8', '#0284c7'], ['#fb7185', '#e11d48'], ['#94a3b8', '#64748b']
  ];

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  // 1:1 复刻原生 SolarTermEffects.swift 的 Dock 顶边蓬松积雪层
  function drawDock() {
    if (snowDepth <= 0.01) return;
    const inset = Math.min(22, Math.max(12, DOCK.h * 0.28));
    const startX = DOCK.x + inset;
    const endX = DOCK.x + DOCK.w - inset;
    const span = endX - startX;
    if (span <= 24) return;

    const baseY = DOCK.y + 1;
    const peakH = Math.min(10.5, Math.max(6.0, DOCK.h * 0.19));
    const maxHeight = peakH * (0.28 + 0.72 * snowDepth);
    const taperSpan = Math.min(span * 0.22, Math.max(24, DOCK.h * 0.56));
    const steps = Math.max(64, Math.floor(span / 3.5));

    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = startX + span * t;
      const dist = Math.min(x - startX, endX - x);
      let edgeCurve = 1.0;
      if (dist < taperSpan) {
        const s = Math.max(0, Math.min(1, dist / taperSpan));
        edgeCurve = s * s * (3 - 2 * s);
      }
      const lowSlope = 0.72 + 0.13 * Math.sin(t * 11.3 + 0.4) + 0.09 * Math.sin(t * 23.7 + 1.8);
      const midBump = 0.07 * Math.sin(t * 47.1 + 0.9) + 0.05 * Math.cos(t * 79.3 + 2.5);
      const seed = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
      const microNoise = (seed - Math.floor(seed)) * 0.08 - 0.04;
      const h = Math.max(0, maxHeight * edgeCurve * Math.max(0.42, lowSlope + midBump + microNoise));
      pts.push({ x, y: baseY - h });
    }

    ctx.save();
    ctx.globalAlpha = Math.min(1, snowDepth * 1.4);

    // 蓬松积雪主体（底部平贴 Dock 顶边，顶部自然多频雪丘）
    const grad = ctx.createLinearGradient(0, baseY - maxHeight, 0, baseY);
    grad.addColorStop(0, 'rgba(242, 248, 255, 0.99)');
    grad.addColorStop(0.65, 'rgba(224, 237, 250, 0.98)');
    grad.addColorStop(1, 'rgba(196, 216, 238, 0.96)');

    ctx.beginPath();
    ctx.moveTo(startX, baseY);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.lineTo(endX, baseY);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // 顶部雪亮柔光描边
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.strokeStyle = 'rgba(252, 254, 255, 0.88)';
    ctx.lineWidth = 1.0;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore();
  }

  function drawSmokeClouds(dt) {
    for (let i = smokeClouds.length - 1; i >= 0; i--) {
      const s = smokeClouds[i];
      s.age += dt;
      if (s.age >= s.dur) {
        s.a.state = 'bandage'; s.a.bandageTimer = 6.0; s.a.stateTimer = 4.0; s.a.facingRight = false;
        s.b.state = 'bandage'; s.b.bandageTimer = 6.0; s.b.stateTimer = 4.0; s.b.facingRight = true;
        s.a.x = Math.max(TRACK_MIN, s.x - 36);
        s.b.x = Math.min(TRACK_MAX, s.x + 36);
        smokeClouds.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(s.x, DOCK.y - 36);
      const t = s.age * 11;
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 + t * 0.35;
        const rx = Math.cos(ang) * 26 + Math.sin(t + k) * 4;
        const ry = Math.sin(ang) * 14 + Math.cos(t + k) * 3;
        ctx.fillStyle = k % 2 === 0 ? 'rgba(255,254,248,0.95)' : 'rgba(232,235,222,0.92)';
        ctx.beginPath(); ctx.arc(rx, ry, 24 + Math.sin(t + k) * 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.font = '800 18px -apple-system, sans-serif';
      ctx.fillStyle = '#e86f51';
      ctx.fillText('✦', Math.sin(t) * 24 - 8, -22);
      ctx.fillStyle = '#2e2559';
      ctx.fillText('#@!', Math.cos(t * 0.8) * 12 - 16, 4);
      ctx.restore();
    }
  }

  function drawYarnBalls(dt) {
    for (let i = yarnBalls.length - 1; i >= 0; i--) {
      const y = yarnBalls[i];
      y.age += dt;
      if (y.age >= y.dur) { yarnBalls.splice(i, 1); continue; }
      const p = (y.age * 1.4) % 2;
      const t = p < 1 ? p : 2 - p;
      const bx = y.x1 + (y.x2 - y.x1) * t;
      const by = DOCK.y - 10 - Math.abs(Math.sin(y.age * 4.5)) * 12;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(y.age * 6);
      ctx.fillStyle = '#f28482';
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, 6, 0.2, 2.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 8, 3.0, 5.2); ctx.stroke();
      ctx.restore();
    }
  }

  function stepSnow(dt) {
    if (snowMode) {
      snowDepth = Math.min(1, snowDepth + dt * 0.26);
    } else {
      snowDepth = Math.max(0, snowDepth - dt * 0.85);
    }
    if (snowDepth <= 0.005 && !snowMode) return;
    for (let i = 0; i < snowflakes.length; i++) {
      const f = snowflakes[i];
      f.phase += f.driftFreq * dt;
      f.y += f.vy * dt;
      f.x += Math.sin(f.phase) * f.driftAmp * dt;
      if (f.y > DOCK.y + 2) {
        snowflakes[i] = makeSnowflake(false);
      } else if (f.x < -10) {
        f.x = W + 6;
      } else if (f.x > W + 10) {
        f.x = -6;
      }
    }
  }

  function drawSnowLayer(foreground) {
    if (snowDepth <= 0.005 && !snowMode) return;
    const masterAlpha = snowMode ? Math.min(1, snowDepth * 2.2 + 0.15) : snowDepth;
    ctx.save();
    for (const f of snowflakes) {
      if (foreground ? f.layer < 2 : f.layer >= 2) continue;
      const topFade = Math.min(1, Math.max(0, f.y / 28));
      const bottomFade = Math.min(1, Math.max(0, (DOCK.y + 2 - f.y) / 14));
      const a = f.opacity * topFade * bottomFade * masterAlpha;
      if (a <= 0.02) continue;

      // 冰蓝柔焦光晕 + 纯白雪芯（1:1 复刻原生绘制）
      const haloR = f.r * 1.55;
      ctx.fillStyle = `rgba(220, 238, 255, ${(a * 0.36).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(252, 254, 255, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawButterfly(dt) {
    if (!butterflyMode) return;
    butterfly.phase += dt * 18;
    const tx = mouse.inside ? mouse.x : W * 0.5 + Math.sin(butterfly.phase * 0.04) * 210;
    const ty = mouse.inside ? Math.min(DOCK.y - 54, mouse.y) : DOCK.y - 96 + Math.cos(butterfly.phase * 0.06) * 28;
    butterfly.x += (tx - butterfly.x) * Math.min(1, dt * 5);
    butterfly.y += (ty - butterfly.y) * Math.min(1, dt * 5);
    const flap = Math.abs(Math.sin(butterfly.phase)) * 0.7 + 0.3;
    ctx.save();
    ctx.translate(butterfly.x, butterfly.y);
    ctx.fillStyle = '#ff8a5b';
    ctx.beginPath(); ctx.ellipse(-7 * flap, -4, 9 * flap, 6, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(7 * flap, -4, 9 * flap, 6, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.ellipse(-5 * flap, 5, 6 * flap, 4.5, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(5 * flap, 5, 6 * flap, 4.5, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a2318';
    ctx.fillRect(-1.5, -6, 3, 12);
    ctx.restore();
  }

  function drawParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const alpha = 1 - p.age / p.life;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      if (p.kind === 'heart') {
        ctx.fillStyle = '#f26a8d';
        ctx.font = '700 20px -apple-system, sans-serif';
        ctx.fillText('♥', -7, 6);
      } else if (p.kind === 'zzz') {
        ctx.fillStyle = 'rgba(232, 224, 255, 0.92)';
        ctx.font = '800 18px -apple-system, sans-serif';
        ctx.fillText('Z', -5, 6);
      } else if (p.kind === 'spark') {
        ctx.fillStyle = '#f4b400';
        ctx.font = '800 20px -apple-system, sans-serif';
        ctx.fillText('✦', -7, 6);
      }
      ctx.restore();
    }
  }

  // 多猫偶遇互动剧本：贴贴 / 玩毛线球 / 弓背对峙 / 动漫烟雾大乱斗
  function stepMultiCatInteractions() {
    if (cats.length < 2) return;
    for (let i = 0; i < cats.length; i++) {
      const a = cats[i];
      if (a.state !== 'walk' || a.fightCooldown > 0) continue;
      for (let j = i + 1; j < cats.length; j++) {
        const b = cats[j];
        if (b.state !== 'walk' || b.fightCooldown > 0) continue;
        const dist = Math.abs(a.x - b.x);
        if (dist > 44 && dist < 88) {
          a.facingRight = b.x >= a.x;
          b.facingRight = !a.facingRight;
          a.fightCooldown = 7.0;
          b.fightCooldown = 7.0;
          const r = Math.random();
          if (r < 0.28) {
            // 动漫烟雾大乱斗（唯一播放吵架声的互动）
            a.state = 'hidden';
            b.state = 'hidden';
            smokeClouds.push({ x: (a.x + b.x) * 0.5, age: 0, dur: 2.3, a, b });
            updateStatusUI('噗咚！动漫烟雾大乱斗！');
          } else if (r < 0.56) {
            // 一起玩毛线球
            a.state = 'sit'; b.state = 'sit';
            a.stateTimer = 2.8; b.stateTimer = 2.8;
            yarnBalls.push({ x1: a.x, x2: b.x, age: 0, dur: 2.8 });
            updateStatusUI('拍毛线球~ 接住！', '两只小猫正在轮流拍玩毛线球。');
          } else if (r < 0.80) {
            // 贴贴蹭蹭冒爱心
            a.state = 'sit'; b.state = 'sit';
            a.stateTimer = 2.4; b.stateTimer = 2.4;
            spawnParticle('heart', (a.x + b.x) * 0.5, DOCK.y - 78);
            spawnParticle('heart', (a.x + b.x) * 0.5 + 14, DOCK.y - 68);
          } else {
            // 弓背炸毛对峙（安静不出声）
            a.state = 'standoff'; b.state = 'standoff';
            a.stateTimer = 2.0; b.stateTimer = 2.0;
          }
          break;
        }
      }
    }
  }

  // MARK: - 6. 指针交互（悬停摸头 / 点击蹦跳 / 拖拽拎起晃尾，所有按钮操作集中于右侧面板）
  function toCanvasCoords(evt) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: evt.clientX - rect.left,
      y: evt.clientY - rect.top
    };
  }

  stageEl.addEventListener('pointermove', (e) => {
    const pt = toCanvasCoords(e);
    mouse.x = pt.x;
    mouse.y = pt.y;
    mouse.inside = true;
    dismissHint();
    if (dragCat) {
      if (Math.hypot(pt.x - dragStartPos.x, pt.y - dragStartPos.y) > 6) {
        didDragMove = true;
        dragCat.state = 'dangle';
      }
      if (didDragMove) {
        dragCat.x = Math.max(TRACK_MIN, Math.min(TRACK_MAX, pt.x - dragOffsetX));
        dragCat.y = Math.max(72, Math.min(WALK_Y, pt.y - dragOffsetY));
      }
    }
  });

  stageEl.addEventListener('pointerleave', () => { mouse.inside = false; });

  stageEl.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return;
    const pt = toCanvasCoords(e);
    mouse.x = pt.x;
    mouse.y = pt.y;
    dismissHint();
    const hitCat = cats.find((c) => c.state !== 'hidden' && c.isHovered(pt.x, pt.y));
    if (hitCat) {
      dragCat = hitCat;
      dragOffsetX = pt.x - hitCat.x;
      dragOffsetY = pt.y - hitCat.y;
      dragStartPos = { x: pt.x, y: pt.y };
      didDragMove = false;
      stageEl.setPointerCapture?.(e.pointerId);
    } else if (cats[0] && !partyMode) {
      cats[0].facingRight = pt.x >= cats[0].x;
      cats[0].state = 'walk';
      cats[0].stateTimer = 3.5;
    }
  });

  stageEl.addEventListener('pointerup', () => {
    if (!dragCat) return;
    const c = dragCat;
    dragCat = null;
    if (didDragMove) {
      c.state = 'walk';
      c.stateTimer = 3.0;
    } else {
      const wasNapping = c.state === 'nap';
      c.triggerJump(wasNapping);
    }
  });

  // MARK: - 7. 控制区按钮绑定（开大会时禁用单猫互动选项）
  const breedPills = document.querySelectorAll('#breedPills .coat');
  const btnParty = document.getElementById('btnParty');
  const btnNap = document.getElementById('btnNap');
  const btnTapDock = document.getElementById('btnTapDock');
  const btnWag = document.getElementById('btnWag');
  const btnSnow = document.getElementById('btnSnow');

  function syncPartyDisabledState() {
    const disableOthers = partyMode;
    [btnTapDock, btnNap, btnWag].forEach((btn) => {
      if (!btn) return;
      btn.disabled = disableOthers;
      if (disableOthers) {
        btn.title = '开大会模式下暂不可用，请先关闭「喵喵队开大会」';
      } else {
        btn.removeAttribute('title');
      }
    });
  }

  function selectBreed(b) {
    if (!b || !BREEDS[b]) return;
    dismissHint();
    currentBreed = b;
    partyMode = false;
    btnParty?.setAttribute('aria-pressed', 'false');
    syncPartyDisabledState();
    breedPills.forEach((p) => p.setAttribute('aria-pressed', p.getAttribute('data-breed') === b ? 'true' : 'false'));
    rebuildCats();
    cats[0].triggerJump(false);
    updateStatusUI();
  }

  breedPills.forEach((pill) => {
    pill.addEventListener('click', () => selectBreed(pill.getAttribute('data-breed')));
  });

  btnParty?.addEventListener('click', () => {
    dismissHint();
    partyMode = !partyMode;
    btnParty.setAttribute('aria-pressed', String(partyMode));
    syncPartyDisabledState();
    rebuildCats();
    updateStatusUI(partyMode ? '朋友们，集合啦！' : undefined);
  });

  // 单次点击触发随机睡姿（睡姿1经典团子 / 睡姿2垂尾吹泡），若已在睡则切换另一种睡姿
  btnNap?.addEventListener('click', () => {
    if (partyMode) return;
    dismissHint();
    for (const c of cats) {
      const nextVariant = c.state === 'nap' ? (c.sleepVariant === 0 ? 1 : 0) : (Math.random() < 0.5 ? 0 : 1);
      c.triggerNap(nextVariant);
    }
    updateStatusUI('嘘……我打个盹。');
  });

  // 单次点击触发趴顶拍打 Dock，不保持选中状态
  btnTapDock?.addEventListener('click', () => {
    if (partyMode) return;
    dismissHint();
    for (const c of cats) {
      c.triggerTapDock();
    }
    updateStatusUI('哒哒哒，拍拍你的 Dock~');
  });

  btnWag?.addEventListener('click', () => {
    if (partyMode) return;
    dismissHint();
    for (const c of cats) { c.state = 'sit'; c.stateTimer = 4.5; }
    updateStatusUI('乖乖坐好，摇摇尾巴~');
  });

  btnSnow?.addEventListener('click', () => {
    dismissHint();
    snowMode = !snowMode;
    btnSnow.setAttribute('aria-pressed', String(snowMode));
    updateStatusUI(snowMode ? '下雪啦，伸爪接一片。' : undefined);
  });

  syncPartyDisabledState();
  updateStatusUI();

  // MARK: - 8. 60fps 主循环
  let lastTs = performance.now();
  function frame(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    ctx.clearRect(0, 0, W, H);
    stepSnow(dt);
    drawSnowLayer(false); // 远/中景飘雪在猫后
    drawDock();           // 蓬松积雪层在猫脚下

    stepMultiCatInteractions();
    for (const c of cats) {
      c.update(dt);
    }
    for (const c of cats) drawCat(c);
    drawYarnBalls(dt);
    drawSmokeClouds(dt);
    drawButterfly(dt);
    drawParticles(dt);
    drawSnowLayer(true);  // 近景柔焦大雪点在猫前

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // MARK: - 9. 下载热度与版本统计（独立于真实下载统计，不修改原始下载记录与接口）
  // 2026-12-26 短暂切换至 Cloudflare Worker 期间 KV 真实记录的 1 次下载（GitHub Releases 未包含）
  const HISTORICAL_WORKER_DOWNLOADS = 1;
  // 运营设定的「下载热度」起始分（独立存储，不计入实际下载次数）
  const DOWNLOAD_HEAT_BASE = 100;
  function pad2(n) { return String(n).padStart(2, '0'); }
  function formatAsOf(isoStr) {
    const d = isoStr ? new Date(isoStr) : new Date();
    if (Number.isNaN(d.getTime())) return '';
    return `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  function formatZhDate(isoStr) {
    const d = isoStr ? new Date(isoStr) : null;
    if (!d || Number.isNaN(d.getTime())) return '2026年12月26日';
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  }
  let lastDisplayedHeat = 0;
  let heatAnimRaf = 0;
  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function animateHeatScore(target) {
    const els = document.querySelectorAll('[data-stat-heat]');
    if (!els.length) return;
    if (heatAnimRaf) cancelAnimationFrame(heatAnimRaf);
    const startVal = lastDisplayedHeat;
    if (prefersReducedMotion || target <= startVal || startVal < 0) {
      lastDisplayedHeat = target;
      const text = target.toLocaleString('en-US');
      els.forEach((el) => { el.textContent = text; });
      return;
    }
    const delta = target - startVal;
    const duration = Math.min(1100, Math.max(600, 480 + delta * 6));
    const startTs = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - startTs) / duration);
      // easeOutCubic：起步干脆、收尾轻缓
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(startVal + delta * eased);
      const text = current.toLocaleString('en-US');
      els.forEach((el) => { el.textContent = text; });
      if (t < 1) {
        heatAnimRaf = requestAnimationFrame(tick);
      } else {
        lastDisplayedHeat = target;
        heatAnimRaf = 0;
      }
    };
    heatAnimRaf = requestAnimationFrame(tick);
  }
  function applyReleaseStats({ downloads, version, publishedAt, updatedAt, downloadUrl }) {
    if (typeof downloads === 'number') {
      const realDownloads = downloads + HISTORICAL_WORKER_DOWNLOADS;
      // 保留真实下载次数独立节点渲染（不叠加热度起始分）
      const realText = realDownloads.toLocaleString('en-US');
      document.querySelectorAll('[data-stat-downloads]').forEach((el) => {
        el.textContent = realText;
      });
      // 独立「下载热度」指标：初始起始分 100 + 真实下载次数
      const heatScore = DOWNLOAD_HEAT_BASE + realDownloads;
      animateHeatScore(heatScore);
    }
    const asOf = formatAsOf(updatedAt);
    const heatMetaText = asOf ? `下载热度 · 截至 ${asOf}` : '下载热度';
    document.querySelectorAll('[data-stat-heat-meta]').forEach((el) => {
      el.textContent = heatMetaText;
    });
    const downloadsMetaText = asOf ? `累计下载 · 截至 ${asOf}` : '累计下载';
    document.querySelectorAll('[data-stat-downloads-meta]').forEach((el) => {
      el.textContent = downloadsMetaText;
    });
    if (version) {
      document.querySelectorAll('[data-stat-version]').forEach((el) => {
        el.textContent = version;
      });
    }
    if (publishedAt) {
      const dateText = `最新版本 · ${formatZhDate(publishedAt)}`;
      document.querySelectorAll('[data-stat-version-meta]').forEach((el) => {
        el.textContent = dateText;
      });
    }
    if (downloadUrl) {
      document.querySelectorAll('[data-release-download]').forEach((a) => {
        a.setAttribute('href', downloadUrl);
      });
    }
  }
  async function fetchGitHubReleaseStats() {
    const apiUrl = 'https://api.github.com/repos/ooowisely/dockcat-web/releases?per_page=100';
    const res = await fetch(apiUrl, {
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json' }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const releases = await res.json();
    if (!Array.isArray(releases) || releases.length === 0) throw new Error('empty releases');
    let total = 0;
    for (const r of releases) {
      if (!Array.isArray(r.assets)) continue;
      for (const a of r.assets) {
        if (typeof a.download_count === 'number' && /\.(dmg|zip)$/i.test(a.name || '')) {
          total += a.download_count;
        }
      }
    }
    const latest = releases[0];
    const dmg = (latest.assets || []).find((a) => /\.dmg$/i.test(a.name || ''));
    return {
      downloads: total,
      version: latest.tag_name || 'v1.0.8',
      publishedAt: latest.published_at,
      updatedAt: new Date().toISOString(),
      downloadUrl: dmg?.browser_download_url
    };
  }
  async function fetchFallbackStats() {
    const res = await fetch(`stats.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }
  async function loadReleaseStats() {
    const [fileRes, apiRes] = await Promise.allSettled([
      fetchFallbackStats(),
      fetchGitHubReleaseStats()
    ]);
    const fileData = fileRes.status === 'fulfilled' ? fileRes.value : null;
    const apiData = apiRes.status === 'fulfilled' ? apiRes.value : null;
    if (apiData && fileData) {
      const merged = apiData.downloads >= (fileData.downloads || 0)
        ? apiData
        : { ...apiData, downloads: fileData.downloads };
      applyReleaseStats(merged);
    } else if (apiData) {
      applyReleaseStats(apiData);
    } else if (fileData) {
      applyReleaseStats(fileData);
    }
  }

  loadReleaseStats();
  // 用户点击下载后，延迟数秒静默重新向 GitHub Releases API 拉取最新真实计数
  document.querySelectorAll('[data-release-download]').forEach((a) => {
    a.addEventListener('click', () => {
      setTimeout(() => { fetchGitHubReleaseStats().then(applyReleaseStats).catch(() => {}); }, 2500);
      setTimeout(() => { fetchGitHubReleaseStats().then(applyReleaseStats).catch(() => {}); }, 7000);
    });
  });
})();
