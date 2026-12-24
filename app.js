/**
 * DockCat 官网实时交互舞台（使用项目 CatVectorRenderer.swift 原生离屏导出的 7 品种精灵表）
 * 体型严格采用 macOS 版「小巧 (0.8x)」小猫比例，与真实 Dock 栏高度比例对齐。
 */
(() => {
  'use strict';

  // MARK: - 1. 一键复制命令与 Toast 提示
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

  // MARK: - 2. 7 个真实品种元数据与精灵表定义
  const BREEDS = {
    black:    { name: '小黑猫', voice: '沉稳低磁「嗯喵~」', quote: '别慌，我帮你看着 Dock。' },
    siamese:  { name: '暹罗猫', voice: '话痨鼻音「哇呜—喵！」（招牌二连叫）', quote: '哇呜—喵！今天代码写完了吗？' },
    calico:   { name: '三花猫', voice: '娇甜软糯奶音「咪呀~」', quote: '今天也要开心喵。' },
    orange:   { name: '橘猫',   voice: '憨厚圆润「嗷呜~喵」', quote: '工作累了，先吃点小鱼干吧。' },
    cow:      { name: '奶牛猫', voice: '元气搞怪「喵！喵！」（二连上扬）', quote: '喵！喵！看我拍这个图标！' },
    silver:   { name: '银渐层', voice: '优雅轻柔夹子音「咪~呜」', quote: '记得喝水，保持优雅哦。' },
    jianzhou: { name: '简州猫', voice: '中气十足「喵呜！」', quote: '有蝴蝶！交给我来抓！' }
  };
  const BREED_KEYS = Object.keys(BREEDS);

  // 原生 CatVectorRenderer.baseCanvasSize = (156, 144), baseGroundY = 32
  const CELL_W = 156;
  const CELL_H = 144;
  const GROUND_FROM_TOP = 112; // 144 - 32
  // 项目中 CatSizePreset.small.scale = 0.8（小猫体型）
  const KITTEN_SCALE_PRESET = 0.8;

  // 各动作在精灵表中的行号、帧数与播放帧率
  const ANIMS = {
    walk:     { row: 0, frames: 8, fps: 10 },
    sit:      { row: 1, frames: 6, fps: 4.5 },
    sleep:    { row: 2, frames: 6, fps: 2.1 },
    tap:      { row: 3, frames: 8, fps: 5.5 },
    jump:     { row: 4, frames: 4, fps: 7.5 },
    standoff: { row: 5, frames: 2, fps: 3.0 }
  };

  // 按品种缓存并预加载原生 PNG 精灵表
  const sprites = {};
  function loadSprite(breed) {
    if (sprites[breed]) return sprites[breed];
    const img = new Image();
    img.src = `assets/sprites/${breed}.png`;
    sprites[breed] = img;
    return img;
  }
  loadSprite('calico');
  // 空闲时顺手预加载其余品种，切换零闪白
  setTimeout(() => { BREED_KEYS.forEach(loadSprite); }, 350);

  // MARK: - 3. Canvas 舞台状态与实体
  const canvas = document.getElementById('dockCanvas');
  const stageEl = document.getElementById('catStage');
  const hintEl = document.getElementById('stageHint');
  const msgEl = document.getElementById('catMessage');
  const statusEl = document.getElementById('playStatus');
  if (!canvas || !stageEl) return;
  const ctx = canvas.getContext('2d');

  const W = 960;
  const H = 620;
  const DOCK = { x: 86, y: 492, w: 788, h: 92, r: 28 };
  // 真实 macOS Dock 高度约 68pt，映射到舞台 Dock 高度 92px，再乘以小猫体型 0.8x
  const DOCK_PIXEL_RATIO = DOCK.h / 68;
  const CAT_DRAW_SCALE = KITTEN_SCALE_PRESET * DOCK_PIXEL_RATIO;
  const WALK_Y = DOCK.y;
  const TRACK_MIN = DOCK.x + 62;
  const TRACK_MAX = DOCK.x + DOCK.w - 62;

  let currentBreed = 'calico';
  let partyMode = false;
  let snowMode = false;
  let butterflyMode = false;
  let tapDockMode = false;
  let hintDismissed = false;

  const mouse = { x: W * 0.5, y: H * 0.4, inside: false };
  const butterfly = { x: W * 0.62, y: 310, phase: 0 };
  const particles = [];
  const snowflakes = [];

  for (let i = 0; i < 42; i++) {
    snowflakes.push({
      x: DOCK.x + Math.random() * DOCK.w,
      y: Math.random() * (DOCK.y + 10),
      r: 2.0 + Math.random() * 3.0,
      vy: 36 + Math.random() * 34,
      vx: -10 + Math.random() * 20,
      sway: Math.random() * Math.PI * 2
    });
  }

  function dismissHint() {
    if (!hintDismissed && hintEl) {
      hintDismissed = true;
      hintEl.classList.add('gone');
    }
  }

  function updateStatusUI(customMsg, customStatus) {
    const pal = BREEDS[currentBreed] || BREEDS.calico;
    if (msgEl) msgEl.textContent = customMsg || pal.quote;
    if (statusEl) statusEl.textContent = customStatus || `${pal.name}（小猫体型 0.8x）已就位 · 声线：${pal.voice}`;
  }

  function spawnParticle(kind, x, y) {
    particles.push({
      kind,
      x,
      y,
      vx: (Math.random() - 0.5) * 24,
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
      this.state = 'walk'; // walk | sit | nap | tap | jump | standoff
      this.stateTimer = 3.2 + Math.random() * 4.2;
      this.animTime = Math.random() * 4;
      this.jumpY = 0;
      this.fightCooldown = 1.6 + Math.random() * 2.5;
      this.zzzTimer = 1.1;
      this.heartCooldown = 0;
    }

    isHovered(mx, my) {
      return Math.abs(mx - this.x) < 52 && my > this.y - this.jumpY - 96 && my < this.y - this.jumpY + 18;
    }

    triggerJump() {
      this.state = 'jump';
      this.stateTimer = 0.56;
      this.animTime = 0;
      spawnParticle('heart', this.x, this.y - 84);
    }

    triggerNap() {
      this.state = 'nap';
      this.stateTimer = 14 + Math.random() * 8;
      this.animTime = 0;
      this.jumpY = 0;
    }

    triggerTapDock() {
      this.state = 'tap';
      this.stateTimer = 24;
      this.animTime = 0;
      this.jumpY = 0;
    }

    update(dt) {
      this.animTime += dt;
      this.fightCooldown = Math.max(0, this.fightCooldown - dt);
      this.heartCooldown = Math.max(0, this.heartCooldown - dt);

      const hovered = mouse.inside && this.isHovered(mouse.x, mouse.y);
      if (hovered && this.state === 'walk') {
        this.state = 'sit';
        this.stateTimer = 1.4;
      }
      if (hovered && this.heartCooldown <= 0 && this.state !== 'standoff') {
        spawnParticle('heart', this.x + (Math.random() - 0.5) * 24, this.y - 84);
        this.heartCooldown = 0.6;
      }

      if (butterflyMode && this.state !== 'jump' && this.state !== 'standoff') {
        this.facingRight = butterfly.x >= this.x;
        const dist = Math.hypot(butterfly.x - this.x, butterfly.y - (this.y - 46));
        if (dist < 120) {
          this.state = 'jump';
          this.stateTimer = 0.58;
          this.animTime = 0;
        } else {
          this.state = 'sit';
          this.stateTimer = 0.8;
        }
      }

      if (this.state === 'walk') {
        const dir = this.facingRight ? 1 : -1;
        this.x += dir * 64 * KITTEN_SCALE_PRESET * 1.15 * dt;
        this.jumpY = 0;
        if (this.x > TRACK_MAX) { this.x = TRACK_MAX; this.facingRight = false; }
        if (this.x < TRACK_MIN) { this.x = TRACK_MIN; this.facingRight = true; }
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          const r = Math.random();
          if (r < 0.25) {
            this.triggerNap();
          } else if (r < 0.45 && !partyMode) {
            this.triggerTapDock();
          } else {
            this.state = 'sit';
            this.stateTimer = 2.4 + Math.random() * 2.2;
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
          spawnParticle('zzz', this.x + (this.facingRight ? 24 : -24), this.y - 48);
          this.zzzTimer = 1.65;
        }
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = 'walk';
          this.stateTimer = 4 + Math.random() * 4;
        }
      } else if (this.state === 'tap') {
        this.jumpY = 0;
        this.stateTimer -= dt;
        if (this.stateTimer <= 0 && !tapDockMode) {
          this.state = 'walk';
          this.stateTimer = 4 + Math.random() * 4;
        }
      } else if (this.state === 'jump') {
        this.stateTimer -= dt;
        const p = 1 - Math.max(0, this.stateTimer / 0.56);
        this.jumpY = Math.sin(p * Math.PI) * 18;
        if (this.stateTimer <= 0) {
          this.jumpY = 0;
          this.state = butterflyMode ? 'sit' : 'walk';
          this.stateTimer = 3.2 + Math.random() * 4;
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

  let cats = [new WebCat(currentBreed, W * 0.5, true)];

  function rebuildCats() {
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

  // MARK: - 4. 渲染真实原生精灵帧
  function drawCat(cat) {
    const img = loadSprite(cat.breed);
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const anim = ANIMS[cat.state] || ANIMS.sit;
    let frameIndex;
    if (cat.state === 'jump') {
      const p = 1 - Math.max(0, cat.stateTimer / 0.56);
      frameIndex = Math.min(anim.frames - 1, Math.floor(p * anim.frames));
    } else {
      frameIndex = Math.floor(cat.animTime * anim.fps) % anim.frames;
    }

    const sx = frameIndex * CELL_W;
    const sy = anim.row * CELL_H;
    const drawW = CELL_W * CAT_DRAW_SCALE;
    const drawH = CELL_H * CAT_DRAW_SCALE;
    const anchorY = GROUND_FROM_TOP * CAT_DRAW_SCALE;

    ctx.save();
    ctx.translate(cat.x, cat.y - cat.jumpY);
    if (!cat.facingRight) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(
      img,
      sx, sy, CELL_W, CELL_H,
      -drawW * 0.5, -anchorY, drawW, drawH
    );
    ctx.restore();
  }

  // MARK: - 5. 绘制 Dock 栏、大雪积雪、蝴蝶与粒子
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

  function drawDock() {
    ctx.save();
    roundRect(ctx, DOCK.x, DOCK.y, DOCK.w, DOCK.h, DOCK.r);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.44)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.76)';
    ctx.stroke();

    const count = DOCK_ICONS.length;
    const size = 56;
    const gap = 22;
    const totalW = count * size + (count - 1) * gap;
    const startX = DOCK.x + (DOCK.w - totalW) * 0.5;
    const iy = DOCK.y + (DOCK.h - size) * 0.5;
    for (let i = 0; i < count; i++) {
      const ix = startX + i * (size + gap);
      const grad = ctx.createLinearGradient(ix, iy, ix, iy + size);
      grad.addColorStop(0, DOCK_ICONS[i][0]);
      grad.addColorStop(1, DOCK_ICONS[i][1]);
      roundRect(ctx, ix, iy, size, size, 14);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      roundRect(ctx, ix + 6, iy + 6, size - 12, (size - 12) * 0.36, 8);
      ctx.fill();
    }

    if (snowMode) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      ctx.moveTo(DOCK.x + 18, DOCK.y + 8);
      ctx.lineTo(DOCK.x + 18, DOCK.y + 2);
      ctx.quadraticCurveTo(DOCK.x + DOCK.w * 0.25, DOCK.y - 10, DOCK.x + DOCK.w * 0.5, DOCK.y - 3);
      ctx.quadraticCurveTo(DOCK.x + DOCK.w * 0.75, DOCK.y - 11, DOCK.x + DOCK.w - 18, DOCK.y + 2);
      ctx.lineTo(DOCK.x + DOCK.w - 18, DOCK.y + 8);
      ctx.quadraticCurveTo(DOCK.x + DOCK.w * 0.72, DOCK.y + 15, DOCK.x + DOCK.w * 0.45, DOCK.y + 9);
      ctx.quadraticCurveTo(DOCK.x + DOCK.w * 0.22, DOCK.y + 14, DOCK.x + 18, DOCK.y + 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSnowflakes(dt) {
    if (!snowMode) return;
    ctx.save();
    for (const f of snowflakes) {
      f.sway += dt * 1.8;
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(f.sway) * 14) * dt;
      if (f.y > DOCK.y + 8) {
        f.y = -8;
        f.x = DOCK.x + Math.random() * DOCK.w;
      }
      if (f.x < DOCK.x - 20) f.x = DOCK.x + DOCK.w;
      if (f.x > DOCK.x + DOCK.w + 20) f.x = DOCK.x;
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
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
    const ty = mouse.inside ? Math.min(DOCK.y - 60, mouse.y) : 310 + Math.cos(butterfly.phase * 0.06) * 42;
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
        ctx.fillStyle = '#574c3b';
        ctx.font = '800 18px -apple-system, sans-serif';
        ctx.fillText('Z', -5, 6);
      }
      ctx.restore();
    }
  }

  function stepMultiCatInteractions() {
    if (cats.length < 2) return;
    for (let i = 0; i < cats.length; i++) {
      const a = cats[i];
      if (a.state !== 'walk' || a.fightCooldown > 0) continue;
      for (let j = i + 1; j < cats.length; j++) {
        const b = cats[j];
        if (b.state !== 'walk' || b.fightCooldown > 0) continue;
        const dist = Math.abs(a.x - b.x);
        if (dist > 48 && dist < 86) {
          a.state = 'standoff';
          b.state = 'standoff';
          a.stateTimer = 2.0;
          b.stateTimer = 2.0;
          a.facingRight = b.x >= a.x;
          b.facingRight = !a.facingRight;
          a.fightCooldown = 6.0;
          b.fightCooldown = 6.0;
          break;
        }
      }
    }
  }

  // MARK: - 6. 指针与按钮交互绑定（开大会时禁用其余三个互动选项）
  function toCanvasCoords(evt) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((evt.clientX - rect.left) / rect.width) * W,
      y: ((evt.clientY - rect.top) / rect.height) * H
    };
  }

  stageEl.addEventListener('pointermove', (e) => {
    const pt = toCanvasCoords(e);
    mouse.x = pt.x;
    mouse.y = pt.y;
    mouse.inside = true;
    dismissHint();
  });

  stageEl.addEventListener('pointerleave', () => { mouse.inside = false; });

  stageEl.addEventListener('pointerdown', (e) => {
    const pt = toCanvasCoords(e);
    mouse.x = pt.x;
    mouse.y = pt.y;
    dismissHint();
    let hit = false;
    for (const c of cats) {
      if (c.isHovered(pt.x, pt.y)) {
        c.triggerJump();
        hit = true;
      }
    }
    if (!hit && cats[0] && !partyMode) {
      cats[0].facingRight = pt.x >= cats[0].x;
      cats[0].state = 'walk';
      cats[0].stateTimer = 3.5;
    }
  });

  const breedPills = document.querySelectorAll('#breedPills .coat');
  const voiceCards = document.querySelectorAll('#voiceGrid .voice-card');
  const btnParty = document.getElementById('btnParty');
  const btnNap = document.getElementById('btnNap');
  const btnTapDock = document.getElementById('btnTapDock');
  const btnButterfly = document.getElementById('btnButterfly');
  const btnSnow = document.getElementById('btnSnow');

  function syncPartyDisabledState() {
    const disableOthers = partyMode;
    [btnNap, btnTapDock, btnButterfly].forEach((btn) => {
      if (!btn) return;
      btn.disabled = disableOthers;
      if (disableOthers) {
        btn.setAttribute('aria-pressed', 'false');
        btn.title = '开大会模式下暂不可用，请先关闭「喵喵队开大会」';
      } else {
        btn.removeAttribute('title');
      }
    });
    if (disableOthers) {
      tapDockMode = false;
      butterflyMode = false;
    }
  }

  function selectBreed(b, shouldScroll = false) {
    if (!b || !BREEDS[b]) return;
    dismissHint();
    currentBreed = b;
    partyMode = false;
    tapDockMode = false;
    btnParty?.setAttribute('aria-pressed', 'false');
    syncPartyDisabledState();
    breedPills.forEach((p) => p.setAttribute('aria-pressed', p.getAttribute('data-breed') === b ? 'true' : 'false'));
    voiceCards.forEach((c) => c.classList.toggle('active', c.getAttribute('data-breed') === b));
    rebuildCats();
    cats[0].triggerJump();
    updateStatusUI();
    if (shouldScroll) document.querySelector('#play')?.scrollIntoView({ behavior: 'smooth' });
  }

  breedPills.forEach((pill) => {
    pill.addEventListener('click', () => selectBreed(pill.getAttribute('data-breed'), false));
  });
  voiceCards.forEach((card) => {
    card.addEventListener('click', () => selectBreed(card.getAttribute('data-breed'), true));
  });

  btnParty?.addEventListener('click', () => {
    dismissHint();
    partyMode = !partyMode;
    btnParty.setAttribute('aria-pressed', String(partyMode));
    syncPartyDisabledState();
    rebuildCats();
    if (partyMode) updateStatusUI('朋友们，集合啦！', '7 只小猫（小猫体型 0.8x）已同框登场，其余三项单猫互动已禁用。');
    else updateStatusUI();
  });

  btnNap?.addEventListener('click', () => {
    if (partyMode) return;
    dismissHint();
    tapDockMode = false;
    btnTapDock?.setAttribute('aria-pressed', 'false');
    const allNapping = cats.every((c) => c.state === 'nap');
    btnNap.setAttribute('aria-pressed', String(!allNapping));
    for (const c of cats) {
      if (allNapping) c.triggerJump();
      else c.triggerNap();
    }
    if (!allNapping) updateStatusUI('嘘……我吹泡泡打个盹。', '已进入原生睡姿2：垂尾拱背吹泡，破泡惊醒。');
    else updateStatusUI();
  });

  btnTapDock?.addEventListener('click', () => {
    if (partyMode) return;
    dismissHint();
    tapDockMode = !tapDockMode;
    btnTapDock.setAttribute('aria-pressed', String(tapDockMode));
    btnNap?.setAttribute('aria-pressed', 'false');
    for (const c of cats) {
      if (tapDockMode) c.triggerTapDock();
      else { c.state = 'walk'; c.stateTimer = 3.5; }
    }
    if (tapDockMode) updateStatusUI('哒哒哒，拍拍你的 Dock~', '原生趴顶拍打动作：爪底双层水波 + 6 种随机互动符号。');
    else updateStatusUI();
  });

  btnButterfly?.addEventListener('click', () => {
    if (partyMode) return;
    dismissHint();
    butterflyMode = !butterflyMode;
    btnButterfly.setAttribute('aria-pressed', String(butterflyMode));
    if (butterflyMode) updateStatusUI('蝴蝶！别跑！', '在舞台里移动光标，小猫会紧盯并跃起扑抓蝴蝶。');
    else updateStatusUI();
  });

  btnSnow?.addEventListener('click', () => {
    dismissHint();
    snowMode = !snowMode;
    btnSnow.setAttribute('aria-pressed', String(snowMode));
    if (snowMode) updateStatusUI('下雪啦，伸爪接一片。', '已开启「大雪」节气预览：飘雪与 Dock 顶边积雪。');
    else updateStatusUI();
  });

  syncPartyDisabledState();
  updateStatusUI();

  // MARK: - 7. 60fps 主循环
  let lastTs = performance.now();
  function frame(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    ctx.clearRect(0, 0, W, H);
    drawSnowflakes(dt);
    drawDock();

    stepMultiCatInteractions();
    for (const c of cats) c.update(dt);
    for (const c of cats) drawCat(c);
    drawButterfly(dt);
    drawParticles(dt);

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
