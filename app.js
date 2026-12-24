/**
 * DockCat 网页版交互舞台与页面交互逻辑
 * 在 Canvas 上实时渲染 macOS Dock 栏、7 种毛色猫咪、摸头爱心、打盹呼噜、逗蝴蝶、喵喵队开大会打架与大雪积雪特效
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

  // MARK: - 2. 7 种猫咪色板与真实专属声线（与 macOS 原生版 1:1 对齐）
  const BREEDS = {
    black:    { name: '小黑猫', voice: '沉稳低磁「嗯喵~」', quote: '别慌，我帮你看着 Dock。', body: '#1e1e22', far: '#141418', outline: '#101014', earIn: '#eba0a8', eye: '#f4d35e', nose: '#e89ba3', sock: null,      tail: '#1e1e22' },
    siamese:  { name: '暹罗猫', voice: '话痨鼻音「哇呜—喵！」（招牌二连叫）', quote: '哇呜—喵！今天代码写完了吗？', body: '#f0e5d1', far: '#dfd2bc', outline: null,      earIn: '#d99a98', eye: '#6db5e8', nose: '#3f2c23', sock: '#463127', tail: '#463127' },
    calico:   { name: '三花猫', voice: '娇甜软糯奶音「咪呀~」', quote: '今天也要开心喵。', body: '#fcf8f5', far: '#ebe4df', outline: '#3f3735', earIn: '#f0aaa0', eye: '#b5ce74', nose: '#f4a9a3', sock: null,      tail: '#f6b684' },
    orange:   { name: '橘猫',   voice: '憨厚圆润「嗷呜~喵」', quote: '工作累了，先吃点小鱼干吧。', body: '#f3b26b', far: '#df9951', outline: null,      earIn: '#f4a89d', eye: '#3b2b1d', nose: '#e68c82', sock: '#fff3df', tail: '#f3b26b' },
    cow:      { name: '奶牛猫', voice: '元气搞怪「喵！喵！」（二连上扬）', quote: '喵！喵！看我拍这个图标！', body: '#ffffff', far: '#e6e4e0', outline: '#222227', earIn: '#f0a6ad', eye: '#70b868', nose: '#ea98a0', sock: null,      tail: '#222227' },
    silver:   { name: '银渐层', voice: '优雅轻柔夹子音「咪~呜」', quote: '记得喝水，保持优雅哦。', body: '#eef2f5', far: '#d4dce3', outline: '#58616a', earIn: '#efb0b6', eye: '#3aa876', nose: '#e08e96', sock: null,      tail: '#b9c2cb' },
    jianzhou: { name: '简州猫', voice: '中气十足「喵呜！」', quote: '有蝴蝶！交给我来抓！', body: '#8b8884', far: '#726f6b', outline: '#343230', earIn: '#eca4a4', eye: '#b7c762', nose: '#e58686', sock: '#f9f8f6', tail: '#8b8884' }
  };
  const BREED_KEYS = Object.keys(BREEDS);
  const TAP_SYMBOLS = ['star', 'note', 'heart', 'question', 'exclaim', 'dots'];

  // MARK: - 3. Canvas 舞台状态与实体
  const canvas = document.getElementById('dockCanvas');
  const stageEl = document.getElementById('catStage');
  const hintEl = document.getElementById('stageHint');
  if (!canvas || !stageEl) return;
  const ctx = canvas.getContext('2d');

  const W = 960;
  const H = 620;
  const DOCK = { x: 86, y: 492, w: 788, h: 92, r: 28 };
  const WALK_Y = DOCK.y;
  const TRACK_MIN = DOCK.x + 56;
  const TRACK_MAX = DOCK.x + DOCK.w - 56;

  let currentBreed = 'calico';
  let partyMode = false;
  let snowMode = false;
  let butterflyMode = false;
  let tapDockMode = false;
  let hintDismissed = false;
  const msgEl = document.getElementById('catMessage');
  const statusEl = document.getElementById('playStatus');

  function updateStatusUI(customMsg, customStatus) {
    const pal = BREEDS[currentBreed] || BREEDS.calico;
    if (msgEl) msgEl.textContent = customMsg || pal.quote;
    if (statusEl) statusEl.textContent = customStatus || `${pal.name}已就位 · 声线：${pal.voice}`;
  }

  const mouse = { x: W * 0.5, y: H * 0.4, inside: false };
  const butterfly = { x: W * 0.62, y: 290, phase: 0 };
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

  class WebCat {
    constructor(breed, x, facingRight = true) {
      this.breed = breed;
      this.x = x;
      this.y = WALK_Y;
      this.facingRight = facingRight;
      this.state = 'walk'; // walk | sit | nap | jump | standoff | brawl
      this.stateTimer = 3 + Math.random() * 4;
      this.walkPhase = Math.random() * Math.PI * 2;
      this.tailPhase = Math.random() * Math.PI * 2;
      this.breathPhase = Math.random() * Math.PI * 2;
      this.jumpY = 0;
      this.arch = 0;
      this.reach = 0;
      this.sit = 0;
      this.sleep = 0;
      this.fightCooldown = 1.5 + Math.random() * 2.5;
      this.isInitiator = false;
      this.zzzTimer = 0.8;
      this.heartCooldown = 0;
      this.tapPhase = 0;
      this.tapSymbolTimer = 0.9;
      this.bubblePhase = 0;
    }

    isHovered(mx, my) {
      return Math.abs(mx - this.x) < 58 && my > this.y - this.jumpY - 108 && my < this.y - this.jumpY + 14;
    }

    triggerJump() {
      this.state = 'jump';
      this.stateTimer = 0.56;
      this.arch = 0;
      this.reach = 0;
      this.sleep = 0;
      spawnParticle('heart', this.x, this.y - 96);
    }

    triggerNap() {
      this.state = 'nap';
      this.stateTimer = 14 + Math.random() * 8;
      this.arch = 0;
      this.reach = 0;
      this.bubblePhase = 0;
    }

    triggerTapDock() {
      this.state = 'tap';
      this.stateTimer = 24;
      this.arch = 0;
      this.sleep = 0;
      this.sit = 0;
      this.tapPhase = 0;
      this.tapSymbolTimer = 0.7;
    }

    update(dt) {
      this.tailPhase += dt * (this.state === 'brawl' || this.state === 'standoff' ? 10 : 4.2);
      this.breathPhase += dt * 2.4;
      this.fightCooldown = Math.max(0, this.fightCooldown - dt);
      this.heartCooldown = Math.max(0, this.heartCooldown - dt);

      const hovered = mouse.inside && this.isHovered(mouse.x, mouse.y);
      if (hovered && this.state === 'walk') {
        this.state = 'sit';
        this.stateTimer = 1.4;
      }
      if (hovered && this.heartCooldown <= 0 && this.state !== 'brawl') {
        spawnParticle('heart', this.x + (Math.random() - 0.5) * 28, this.y - 98);
        this.heartCooldown = 0.55;
      }

      if (butterflyMode && this.state !== 'jump' && this.state !== 'brawl') {
        this.facingRight = butterfly.x >= this.x;
        const dist = Math.hypot(butterfly.x - this.x, butterfly.y - (this.y - 54));
        if (dist < 115) {
          this.state = 'jump';
          this.stateTimer = 0.62;
          this.reach = 0.95;
          spawnParticle('spark', this.x + (this.facingRight ? 36 : -36), this.y - 86);
        } else {
          this.state = 'sit';
          this.stateTimer = 0.8;
        }
      }

      let targetSit = 0;
      let targetSleep = 0;
      let targetArch = 0;
      let targetReach = 0;

      if (this.state === 'walk') {
        const dir = this.facingRight ? 1 : -1;
        this.x += dir * 68 * dt;
        this.walkPhase += dt * 9.5;
        this.jumpY = 0;
        if (this.x > TRACK_MAX) { this.x = TRACK_MAX; this.facingRight = false; }
        if (this.x < TRACK_MIN) { this.x = TRACK_MIN; this.facingRight = true; }
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          if (Math.random() < 0.35) {
            this.triggerNap();
          } else {
            this.state = 'sit';
            this.stateTimer = 2.4 + Math.random() * 2.4;
          }
        }
      } else if (this.state === 'sit') {
        targetSit = 1;
        this.jumpY = 0;
        if (!hovered && !butterflyMode) {
          this.stateTimer -= dt;
          if (this.stateTimer <= 0) {
            this.state = 'walk';
            this.stateTimer = 4 + Math.random() * 5;
          }
        }
      } else if (this.state === 'nap') {
        targetSleep = 1;
        this.jumpY = 0;
        this.bubblePhase += dt * 1.35;
        this.zzzTimer -= dt;
        if (this.zzzTimer <= 0 && this.sleep > 0.7) {
          spawnParticle('zzz', this.x + (this.facingRight ? 26 : -26), this.y - 54);
          this.zzzTimer = 1.45;
        }
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = 'walk';
          this.stateTimer = 4 + Math.random() * 5;
        }
      } else if (this.state === 'tap') {
        targetSleep = 0.78;
        this.jumpY = 0;
        this.tapPhase += dt * 6.8;
        const hit = Math.sin(this.tapPhase);
        targetReach = 0.25 + Math.max(0, hit) * 0.22;
        this.tapSymbolTimer -= dt;
        if (this.tapSymbolTimer <= 0) {
          const sym = TAP_SYMBOLS[Math.floor(Math.random() * TAP_SYMBOLS.length)];
          spawnParticle(sym, this.x + (this.facingRight ? 18 : -18), this.y - 84);
          this.tapSymbolTimer = 1.05 + Math.random() * 0.7;
        }
        this.stateTimer -= dt;
        if (this.stateTimer <= 0 && !tapDockMode) {
          this.state = 'walk';
          this.stateTimer = 4 + Math.random() * 4;
        }
      } else if (this.state === 'jump') {
        this.stateTimer -= dt;
        const p = 1 - Math.max(0, this.stateTimer / 0.56);
        this.jumpY = Math.sin(p * Math.PI) * 46;
        targetReach = butterflyMode ? Math.sin(p * Math.PI) * 0.95 : 0;
        if (this.stateTimer <= 0) {
          this.jumpY = 0;
          this.state = butterflyMode ? 'sit' : 'walk';
          this.stateTimer = 3.5 + Math.random() * 4;
        }
      } else if (this.state === 'standoff') {
        targetArch = 1;
        this.jumpY = 0;
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = 'walk';
          this.facingRight = !this.facingRight;
          this.stateTimer = 3 + Math.random() * 4;
        }
      } else if (this.state === 'brawl') {
        this.stateTimer -= dt;
        const p = 1 - Math.max(0, this.stateTimer / 2.2);
        if (p < 0.24) {
          targetArch = 0.9;
          targetReach = 0;
          this.jumpY = 0;
        } else if (p < 0.86) {
          const bt = (p - 0.24) / 0.62;
          const wave = Math.max(0, Math.sin(bt * Math.PI * 4.5 + (this.isInitiator ? 0 : Math.PI)));
          targetArch = 0;
          targetReach = wave * 0.94;
          this.jumpY = wave * 24;
          if (Math.random() < dt * 3.5) {
            spawnParticle('spark', this.x + (this.facingRight ? 40 : -40), this.y - 68);
          }
        } else {
          targetArch = 0;
          targetReach = 0;
          this.jumpY = 0;
        }
        if (this.stateTimer <= 0) {
          this.jumpY = 0;
          this.state = 'walk';
          if (this.isInitiator) this.facingRight = !this.facingRight;
          this.stateTimer = 3 + Math.random() * 4;
        }
      }

      const rate = Math.min(1, dt * 10);
      this.sit += (targetSit - this.sit) * rate;
      this.sleep += (targetSleep - this.sleep) * Math.min(1, dt * 6);
      this.arch += (targetArch - this.arch) * rate;
      this.reach += (targetReach - this.reach) * Math.min(1, dt * 16);
    }
  }

  let cats = [new WebCat(currentBreed, W * 0.5, true)];

  function spawnParticle(kind, x, y) {
    particles.push({
      kind,
      x,
      y,
      vx: (Math.random() - 0.5) * 26,
      vy: kind === 'zzz' ? -28 : -44 - Math.random() * 18,
      age: 0,
      life: kind === 'zzz' ? 1.5 : 0.95
    });
  }

  function rebuildCats() {
    if (partyMode) {
      const span = TRACK_MAX - TRACK_MIN;
      cats = BREED_KEYS.map((key, i) => {
        const cx = TRACK_MIN + (span * (i + 0.5)) / BREED_KEYS.length;
        return new WebCat(key, cx, i % 2 === 0);
      });
    } else {
      const keepX = cats[0] ? cats[0].x : W * 0.5;
      const keepDir = cats[0] ? cats[0].facingRight : true;
      cats = [new WebCat(currentBreed, Math.max(TRACK_MIN, Math.min(TRACK_MAX, keepX)), keepDir)];
    }
  }

  // MARK: - 4. 纯矢量猫咪绘制（贴合 DockCat 圆润大头与 7 品种标志性花纹）
  function drawCat(cat) {
    const pal = BREEDS[cat.breed] || BREEDS.black;
    const dir = cat.facingRight ? 1 : -1;
    const s = 2.05; // 舞台缩放系数，清晰展示五官与毛色细节
    const breath = Math.sin(cat.breathPhase);
    const sit = cat.sit;
    const slp = cat.sleep;
    const arch = cat.arch * (1 - Math.min(1, cat.reach * 1.4));
    const reach = cat.reach;

    ctx.save();
    ctx.translate(cat.x, cat.y - cat.jumpY);

    // 地面投影（同步原生端压扁优化：2.6px）
    const shadowW = (44 + slp * 10) * s * Math.max(0.45, 1 - cat.jumpY / 100);
    ctx.fillStyle = 'rgba(42, 32, 16, 0.20)';
    ctx.beginPath();
    ctx.ellipse(0, cat.jumpY + 1.5, shadowW * 0.5, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 趴顶拍打 Dock 图标时：爪底柔和双层同心水波涟漪
    if (cat.state === 'tap') {
      const cyc = cat.tapPhase % (Math.PI * 2);
      if (cyc > 0.3 && cyc < 2.9) {
        const p = (cyc - 0.3) / 2.6;
        const rx = (12 + p * 38);
        const ry = (3.5 + p * 9.5);
        const px = dir * 44;
        ctx.save();
        ctx.strokeStyle = `rgba(110, 178, 224, ${(1 - p) * 0.62})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(px, 4, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(176, 222, 248, ${(1 - p) * 0.45})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(px, 4, rx * 0.62, ry * 0.62, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.scale(dir * s, s);
    if (reach > 0.02) {
      ctx.translate(0, -14);
      ctx.rotate(-reach * 0.34);
      ctx.translate(0, 14);
    }

    const step = cat.state === 'walk' ? Math.sin(cat.walkPhase) * 4.5 : 0;
    const stepOpp = cat.state === 'walk' ? Math.sin(cat.walkPhase + Math.PI) * 4.5 : 0;

    // 1. 尾巴
    const sway = Math.sin(cat.tailPhase) * (3 + sit * 3.5);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (slp > 0.5) {
      ctx.moveTo(-15, -6);
      ctx.bezierCurveTo(-24, -4, -14, -1, 6, -3);
    } else if (sit > 0.5) {
      ctx.moveTo(8, -4);
      ctx.bezierCurveTo(18, -3, 21 + sway * 0.5, -16, 17 + sway, -27);
    } else {
      const rootX = -14 + arch * 2;
      const rootY = -17 - arch * 4;
      ctx.moveTo(rootX, rootY);
      ctx.bezierCurveTo(
        rootX - 5 + arch * 3, rootY - 12,
        rootX - 9 + sway * 0.6 + arch * 6, rootY - 24 - arch * 4,
        rootX - 3 + sway + arch * 4, rootY - 31 - arch * 6
      );
    }
    if (pal.outline) {
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 8.4;
      ctx.stroke();
    }
    ctx.strokeStyle = pal.tail;
    ctx.lineWidth = 6.4;
    ctx.stroke();
    // 三花/简州尾巴花色细节
    if (cat.breed === 'calico' || cat.breed === 'jianzhou') {
      ctx.strokeStyle = cat.breed === 'calico' ? '#2d2827' : '#4a4745';
      ctx.setLineDash([4.5, 5.5]);
      ctx.lineWidth = 6.2;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // 2. 远侧双腿
    if (slp < 0.6) {
      drawLeg(ctx, -7 + arch * 1.8, -10 - arch * 3.2, -7 + arch * 1.8 + stepOpp, 0, pal.far, pal.sock, pal.outline, false, 0);
      if (sit < 0.4) {
        drawLeg(ctx, 9, -12, 9 + step, 0, pal.far, pal.sock, pal.outline, true, reach * 0.82);
      }
    }

    // 3. 躯干
    ctx.save();
    ctx.beginPath();
    if (slp > 0.55) {
      ctx.ellipse(-2, -9 + breath * 0.5, 19, 10.5, 0, 0, Math.PI * 2);
    } else if (sit > 0.55) {
      ctx.ellipse(0, -12, 13.5, 12.2, 0, 0, Math.PI * 2);
    } else {
      const backArchY = -25 - arch * 8.5 + breath * 0.4;
      const bellyY = -6.5 - arch * 5.2;
      ctx.moveTo(-15 + arch * 2, -13 - arch * 2);
      ctx.bezierCurveTo(-17 + arch * 2, -25 - arch * 4, -8, backArchY, 6, -24 - arch * 2);
      ctx.bezierCurveTo(15, -22, 16 - arch * 1.4, -12, 12 - arch * 1.4, -8);
      ctx.bezierCurveTo(5, bellyY, -8, bellyY, -15 + arch * 2, -13 - arch * 2);
    }
    ctx.closePath();
    ctx.fillStyle = pal.body;
    ctx.fill();

    // 躯干专属花纹（裁剪在躯干内）
    ctx.save();
    ctx.clip();
    if (cat.breed === 'calico') {
      ctx.fillStyle = '#f6b684';
      ctx.beginPath(); ctx.ellipse(-7, -20 - arch * 4, 9.5, 8.5, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2d2827';
      ctx.beginPath(); ctx.ellipse(-13, -15 - arch * 3, 6.2, 7.0, 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -24 - arch * 5, 5.2, 6.0, 0, 0, Math.PI * 2); ctx.fill();
    } else if (cat.breed === 'cow') {
      ctx.fillStyle = '#222227';
      ctx.beginPath(); ctx.ellipse(-5, -22 - arch * 5, 13.5, 9.5, 0, 0, Math.PI * 2); ctx.fill();
    } else if (cat.breed === 'orange' || cat.breed === 'jianzhou' || cat.breed === 'silver') {
      ctx.strokeStyle = cat.breed === 'orange' ? '#d97d35' : (cat.breed === 'silver' ? '#9ea8b3' : '#4a4745');
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      for (const sx of [-11, -5.5, 0]) {
        ctx.beginPath();
        ctx.moveTo(sx, -25 - arch * 6);
        ctx.lineTo(sx - 1, -17 - arch * 5);
        ctx.stroke();
      }
      if (cat.breed === 'jianzhou') {
        ctx.fillStyle = '#f9f8f6';
        ctx.beginPath(); ctx.ellipse(10, -14, 5.5, 7.5, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();

    if (pal.outline) {
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }
    ctx.restore();

    // 4. 近侧双腿
    if (slp < 0.6) {
      if (sit < 0.55) {
        drawLeg(ctx, -10.5 + arch * 1.8, -10.5 - arch * 3.2, -10.5 + arch * 1.8 + step, 0, pal.body, pal.sock, pal.outline, false, 0);
        drawLeg(ctx, 6.8, -12, 6.8 + stepOpp, 0, pal.body, pal.sock, pal.outline, true, reach);
      } else {
        drawLeg(ctx, -3.2, -14, -3.2, 0, pal.body, pal.sock, pal.outline, true, 0);
        drawLeg(ctx, 3.2, -14, 3.2, 0, pal.body, pal.sock, pal.outline, true, 0);
      }
    } else {
      // 打盹垫头小前爪
      ctx.fillStyle = pal.sock || pal.body;
      ctx.beginPath();
      ctx.ellipse(14, -2.5, 4.8, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      if (pal.outline) { ctx.strokeStyle = pal.outline; ctx.lineWidth = 1.0; ctx.stroke(); }
    }

    // 5. 大圆头与双耳（压在肩膀最外层，杜绝穿模）
    const hx = (sit > 0.5 ? 0 : 10.2) + slp * 1.5 + arch * 1.4;
    const hy = (sit > 0.5 ? -28 : -23.5) + slp * 9.5 + arch * 3.8 + breath * 0.4;
    const rx = 12.4;
    const ry = 10.6;

    drawEar(ctx, hx - 6.8, hy - 6.8, hx - 9.2, hy - 18.2, hx - 2.6, hy - 8.2, pal, cat.breed);
    drawEar(ctx, hx + 6.4, hy - 6.8, hx + 8.8, hy - 18.0, hx + 2.4, hy - 8.2, pal, cat.breed);

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(hx, hy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = pal.body;
    ctx.fill();

    // 头部专属花纹
    ctx.save();
    ctx.clip();
    if (cat.breed === 'siamese') {
      const grad = ctx.createRadialGradient(hx + (sit > 0.5 ? 0 : 3), hy + 1, 2, hx + (sit > 0.5 ? 0 : 3), hy + 1, 10.5);
      grad.addColorStop(0, '#3e2a21');
      grad.addColorStop(0.68, 'rgba(62,42,33,0.78)');
      grad.addColorStop(1, 'rgba(62,42,33,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(hx - rx, hy - ry, rx * 2, ry * 2);
    } else if (cat.breed === 'calico') {
      ctx.fillStyle = '#f6b684';
      ctx.beginPath(); ctx.ellipse(hx - 7, hy - 4, 8, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2d2827';
      ctx.beginPath(); ctx.ellipse(hx + 6, hy - 6, 8, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(hx - 4, hy - 8, 6.5, 5, 0, 0, Math.PI * 2); ctx.fill();
    } else if (cat.breed === 'cow') {
      ctx.fillStyle = '#222227';
      ctx.beginPath(); ctx.ellipse(hx, hy - 5.5, rx * 1.15, ry * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(hx + (sit > 0.5 ? 0 : 3), hy + 1);
      ctx.lineTo(hx + rx, hy + 5);
      ctx.lineTo(hx + rx, hy + ry + 2);
      ctx.lineTo(hx - rx, hy + ry + 2);
      ctx.lineTo(hx - rx, hy + 5);
      ctx.closePath();
      ctx.fill();
    } else if (cat.breed === 'jianzhou') {
      const cx = hx + (sit > 0.5 ? 0 : 3);
      ctx.fillStyle = '#f9f8f6';
      ctx.beginPath();
      ctx.moveTo(cx, hy - 5);
      ctx.lineTo(cx + 8, hy + 3);
      ctx.lineTo(hx + rx, hy + ry + 2);
      ctx.lineTo(hx - rx, hy + ry + 2);
      ctx.lineTo(cx - 8, hy + 3);
      ctx.closePath();
      ctx.fill();
    } else if (cat.breed === 'orange' || cat.breed === 'silver') {
      ctx.strokeStyle = cat.breed === 'orange' ? '#d97d35' : '#96a0ab';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      for (const ox of [-2.4, 0, 2.4]) {
        ctx.beginPath();
        ctx.moveTo(hx + (sit > 0.5 ? 0 : 2.2) + ox, hy - ry + 1);
        ctx.lineTo(hx + (sit > 0.5 ? 0 : 2.2) + ox * 0.7, hy - ry + 4.8);
        ctx.stroke();
      }
    }
    ctx.restore();

    if (pal.outline) {
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }
    ctx.restore();

    // 6. 五官（支持开心眯眼、打盹闭眼、对峙/打架凶眼斜眉裁剪）
    const eyeBaseX = hx + (sit > 0.5 ? 0 : 3.2);
    const leftEyeX = eyeBaseX - (sit > 0.5 ? 4.8 : 3.4);
    const rightEyeX = eyeBaseX + (sit > 0.5 ? 4.8 : 3.4);
    const eyeY = hy + 0.2;
    const isAngry = cat.state === 'standoff' || cat.state === 'brawl';
    const isHappy = cat.state === 'jump' || (cat.state === 'sit' && mouse.inside && cat.isHovered(mouse.x, mouse.y));

    if (slp > 0.55) {
      ctx.strokeStyle = '#2a221c';
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      for (const ex of [leftEyeX, rightEyeX]) {
        ctx.beginPath(); ctx.arc(ex, eyeY - 0.5, 2.2, 0.2, Math.PI - 0.2); ctx.stroke();
      }
    } else if (isHappy) {
      ctx.strokeStyle = '#2a221c';
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      for (const ex of [leftEyeX, rightEyeX]) {
        ctx.beginPath(); ctx.arc(ex, eyeY + 1.2, 2.2, Math.PI + 0.25, -0.25); ctx.stroke();
      }
    } else {
      for (const [idx, ex] of [leftEyeX, rightEyeX].entries()) {
        const inward = idx === 0 ? 1 : -1;
        ctx.save();
        if (isAngry) {
          // 同款斜眉线下半平面裁剪，绝不出现梯形色块穿帮
          ctx.beginPath();
          ctx.moveTo(ex - inward * 4, eyeY - 2.4);
          ctx.lineTo(ex + inward * 4, eyeY + 0.6);
          ctx.lineTo(ex + inward * 4, eyeY + 6);
          ctx.lineTo(ex - inward * 4, eyeY + 6);
          ctx.closePath();
          ctx.clip();
        }
        ctx.fillStyle = pal.eye;
        ctx.beginPath(); ctx.ellipse(ex, eyeY, 2.8, 3.0, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#141418';
        ctx.beginPath(); ctx.ellipse(ex + (butterflyMode ? 0.5 : 0.2), eyeY + (isAngry ? 0.3 : 0), 1.65, 2.0, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(ex - 0.5, eyeY - 0.7 + (isAngry ? 0.5 : 0), 0.72, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        if (isAngry) {
          ctx.strokeStyle = '#1f1a17';
          ctx.lineWidth = 1.15;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ex - inward * 3.4, eyeY - 2.3);
          ctx.lineTo(ex + inward * 3.4, eyeY + 0.5);
          ctx.stroke();
        }
      }
    }

    // 粉鼻头与小嘴
    const nx = hx + (sit > 0.5 ? 0 : 3.4);
    const ny = hy + 3.6;
    ctx.fillStyle = pal.nose;
    ctx.beginPath();
    ctx.moveTo(nx - 1.3, ny - 0.5);
    ctx.lineTo(nx + 1.3, ny - 0.5);
    ctx.lineTo(nx, ny + 0.9);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#2a221c';
    ctx.lineWidth = 0.95;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (isAngry) {
      ctx.moveTo(nx, ny + 0.9); ctx.lineTo(nx, ny + 1.9);
      ctx.moveTo(nx - 2.2, ny + 3.0); ctx.quadraticCurveTo(nx, ny + 1.4, nx + 2.2, ny + 3.0);
    } else {
      ctx.moveTo(nx, ny + 0.9); ctx.lineTo(nx, ny + 2.0);
      ctx.moveTo(nx - 2.2, ny + 2.1); ctx.quadraticCurveTo(nx - 1.0, ny + 3.2, nx, ny + 2.0);
      ctx.quadraticCurveTo(nx + 1.0, ny + 3.2, nx + 2.2, ny + 2.1);
    }
    ctx.stroke();

    // 腮红
    ctx.fillStyle = 'rgba(244, 152, 168, 0.28)';
    ctx.beginPath(); ctx.ellipse(leftEyeX - 2.5, ny + 0.6, 2.2, 1.1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(rightEyeX + 2.5, ny + 0.6, 2.2, 1.1, 0, 0, Math.PI * 2); ctx.fill();

    // 睡姿鼻涕泡（呼吸鼓胀效果）
    if (cat.state === 'nap' && slp > 0.72) {
      const bp = 0.5 + 0.5 * Math.sin(cat.bubblePhase);
      const r = 3.2 + bp * 5.2;
      ctx.save();
      ctx.fillStyle = 'rgba(182, 222, 250, 0.58)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(nx + r * 0.82, ny + 0.4 - r * 0.15, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(nx + r * 0.55, ny - r * 0.42, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  function drawEar(ctx, x1, y1, tx, ty, x2, y2, pal, breed) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + tx) * 0.5 - 1, (y1 + ty) * 0.5, tx, ty);
    ctx.quadraticCurveTo((x2 + tx) * 0.5 + 1, (y2 + ty) * 0.5, x2, y2);
    ctx.closePath();
    ctx.fillStyle = (breed === 'calico' || breed === 'cow') ? '#262324' : (breed === 'siamese' ? '#463127' : pal.body);
    ctx.fill();
    if (pal.outline) { ctx.strokeStyle = pal.outline; ctx.lineWidth = 1.2; ctx.stroke(); }

    ctx.beginPath();
    ctx.moveTo(x1 + (x2 - x1) * 0.25, y1 - 0.5);
    ctx.lineTo(tx, ty + 2.6);
    ctx.lineTo(x1 + (x2 - x1) * 0.75, y2 - 0.5);
    ctx.closePath();
    ctx.fillStyle = pal.earIn;
    ctx.fill();
    ctx.restore();
  }

  function drawLeg(ctx, hx, hy, fx, fy, fill, sock, outline, isFront, reach) {
    ctx.save();
    let endX = fx;
    let endY = fy;
    if (isFront && reach > 0.02) {
      endX = hx + (21 - hx) * reach + Math.sin(reach * Math.PI) * 4;
      endY = hy + (-11 - hy) * reach;
    }
    ctx.lineCap = 'round';
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = 7.8;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(endX, endY - 2.6); ctx.stroke();
    }
    ctx.strokeStyle = fill;
    ctx.lineWidth = 5.8;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(endX, endY - 2.6); ctx.stroke();
    if (sock) {
      ctx.fillStyle = sock;
      ctx.beginPath(); ctx.arc(endX, endY - 2.4, 3.0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // MARK: - 5. 绘制 Dock 栏、大雪积雪、蝴蝶与粒子
  const DOCK_ICONS = [
    ['#4f9cf9', '#2b6de0'], ['#2c2c34', '#16161b'], ['#ff7a59', '#e54d2e'],
    ['#34c759', '#1f9d42'], ['#ffd166', '#f4a236'], ['#a78bfa', '#7c5ce6'],
    ['#38bdf8', '#0284c7'], ['#fb7185', '#e11d48'], ['#94a3b8', '#64748b']
  ];

  function drawDock() {
    ctx.save();
    // Dock 毛玻璃底座
    ctx.fillStyle = 'rgba(255, 253, 247, 0.58)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2;
    roundRect(ctx, DOCK.x, DOCK.y, DOCK.w, DOCK.h, DOCK.r);
    ctx.fill();
    ctx.stroke();

    // 模拟 macOS 图标列
    const iconSize = 58;
    const gap = 22;
    const totalW = DOCK_ICONS.length * iconSize + (DOCK_ICONS.length - 1) * gap;
    let ix = DOCK.x + (DOCK.w - totalW) * 0.5;
    const iy = DOCK.y + (DOCK.h - iconSize) * 0.5;

    for (const [c1, c2] of DOCK_ICONS) {
      const g = ctx.createLinearGradient(ix, iy, ix, iy + iconSize);
      g.addColorStop(0, c1);
      g.addColorStop(1, c2);
      ctx.fillStyle = g;
      roundRect(ctx, ix, iy, iconSize, iconSize, 15);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      roundRect(ctx, ix + 8, iy + 8, iconSize - 16, 16, 7);
      ctx.fill();
      ix += iconSize + gap;
    }

    // 大雪节气：Dock 顶边水平直边内缓坡积雪（与原生版同款算法）
    if (snowMode) {
      const inset = 24;
      const sx = DOCK.x + inset;
      const ex = DOCK.x + DOCK.w - inset;
      const span = ex - sx;
      const baseY = DOCK.y + 1;
      ctx.beginPath();
      ctx.moveTo(sx, baseY);
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = sx + span * u;
        const edge = Math.min(1, Math.min(u, 1 - u) / 0.08);
        const taper = edge * edge * (3 - 2 * edge);
        const hill = (11 + Math.sin(u * 24) * 2.2 + Math.cos(u * 43) * 1.4) * taper;
        ctx.lineTo(x, baseY - hill);
      }
      ctx.lineTo(ex, baseY);
      ctx.closePath();
      const sg = ctx.createLinearGradient(0, baseY - 15, 0, baseY);
      sg.addColorStop(0, '#ffffff');
      sg.addColorStop(1, '#dce9f8');
      ctx.fillStyle = sg;
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSnowflakes(dt) {
    if (!snowMode) return;
    ctx.save();
    for (const f of snowflakes) {
      f.sway += dt * 1.6;
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(f.sway) * 14) * dt;
      if (f.y > DOCK.y) {
        f.y = -10;
        f.x = DOCK.x + Math.random() * DOCK.w;
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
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
    const ty = mouse.inside ? Math.min(DOCK.y - 60, mouse.y) : 290 + Math.cos(butterfly.phase * 0.06) * 45;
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
        ctx.font = '700 22px -apple-system, sans-serif';
        ctx.fillText('♥', -8, 6);
      } else if (p.kind === 'zzz') {
        ctx.fillStyle = '#574c3b';
        ctx.font = '800 20px -apple-system, sans-serif';
        ctx.fillText('Z', -6, 6);
      } else if (p.kind === 'note') {
        ctx.fillStyle = '#38a3f1';
        ctx.font = '800 22px -apple-system, sans-serif';
        ctx.fillText('♪', -7, 6);
      } else if (p.kind === 'star') {
        ctx.fillStyle = '#f4b400';
        ctx.font = '800 23px -apple-system, sans-serif';
        ctx.fillText('✨', -10, 6);
      } else if (p.kind === 'question') {
        ctx.fillStyle = '#8b6cd9';
        ctx.font = '800 22px -apple-system, sans-serif';
        ctx.fillText('?', -6, 6);
      } else if (p.kind === 'exclaim') {
        ctx.fillStyle = '#f07152';
        ctx.font = '800 22px -apple-system, sans-serif';
        ctx.fillText('!', -4, 6);
      } else if (p.kind === 'dots') {
        ctx.fillStyle = '#6c7a66';
        ctx.font = '800 22px -apple-system, sans-serif';
        ctx.fillText('…', -9, 4);
      } else {
        ctx.fillStyle = '#ff9f1c';
        ctx.font = '800 22px -apple-system, sans-serif';
        ctx.fillText('✦', -8, 6);
      }
      ctx.restore();
    }
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  // MARK: - 6. 多猫偶遇对峙/打架调度
  function stepMultiCatInteractions() {
    if (cats.length < 2) return;
    for (let i = 0; i < cats.length; i++) {
      const a = cats[i];
      if (a.state !== 'walk' || a.fightCooldown > 0) continue;
      for (let j = i + 1; j < cats.length; j++) {
        const b = cats[j];
        if (b.state !== 'walk' || b.fightCooldown > 0) continue;
        const dist = Math.abs(a.x - b.x);
        if (dist > 56 && dist < 108) {
          const isBrawl = Math.random() < 0.58;
          const dur = isBrawl ? 2.2 : 1.9;
          a.state = isBrawl ? 'brawl' : 'standoff';
          b.state = a.state;
          a.stateTimer = dur;
          b.stateTimer = dur;
          a.facingRight = b.x >= a.x;
          b.facingRight = !a.facingRight;
          a.isInitiator = true;
          b.isInitiator = false;
          a.fightCooldown = 5.5;
          b.fightCooldown = 5.5;
          break;
        }
      }
    }
  }

  // MARK: - 7. 指针与按钮交互绑定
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

  stageEl.addEventListener('pointerleave', () => {
    mouse.inside = false;
  });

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
    if (!hit && cats[0]) {
      cats[0].facingRight = pt.x >= cats[0].x;
      cats[0].state = 'walk';
      cats[0].stateTimer = 3.5;
    }
  });

  const breedPills = document.querySelectorAll('#breedPills .coat');
  const voiceCards = document.querySelectorAll('#voiceGrid .voice-card');

  function selectBreed(b, shouldScroll = false) {
    if (!b || !BREEDS[b]) return;
    dismissHint();
    currentBreed = b;
    partyMode = false;
    tapDockMode = false;
    document.getElementById('btnParty')?.setAttribute('aria-pressed', 'false');
    document.getElementById('btnTapDock')?.setAttribute('aria-pressed', 'false');
    document.getElementById('btnNap')?.setAttribute('aria-pressed', 'false');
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

  const btnParty = document.getElementById('btnParty');
  const btnNap = document.getElementById('btnNap');
  const btnTapDock = document.getElementById('btnTapDock');
  const btnButterfly = document.getElementById('btnButterfly');
  const btnSnow = document.getElementById('btnSnow');

  btnParty?.addEventListener('click', () => {
    dismissHint();
    partyMode = !partyMode;
    tapDockMode = false;
    btnParty.setAttribute('aria-pressed', String(partyMode));
    btnTapDock?.setAttribute('aria-pressed', 'false');
    rebuildCats();
    if (partyMode) updateStatusUI('朋友们，集合啦！', '7 只小猫已同框登场，偶遇会弓背对峙与挥猫猫拳。');
    else updateStatusUI();
  });

  btnNap?.addEventListener('click', () => {
    dismissHint();
    tapDockMode = false;
    btnTapDock?.setAttribute('aria-pressed', 'false');
    const allNapping = cats.every((c) => c.state === 'nap');
    btnNap.setAttribute('aria-pressed', String(!allNapping));
    for (const c of cats) {
      if (allNapping) c.triggerJump();
      else c.triggerNap();
    }
    if (!allNapping) updateStatusUI('嘘……我吹泡泡打个盹。', '已进入打盹模式，鼻涕泡随呼吸起伏，呼噜声准备就绪。');
    else updateStatusUI();
  });

  btnTapDock?.addEventListener('click', () => {
    dismissHint();
    tapDockMode = !tapDockMode;
    btnTapDock.setAttribute('aria-pressed', String(tapDockMode));
    btnNap?.setAttribute('aria-pressed', 'false');
    for (const c of cats) {
      if (tapDockMode) c.triggerTapDock();
      else { c.state = 'walk'; c.stateTimer = 3.5; }
    }
    if (tapDockMode) updateStatusUI('哒哒哒，拍拍你的 Dock~', '趴顶拍打模式：爪底泛起双层水波，随机弹出 6 种互动符号。');
    else updateStatusUI();
  });

  btnButterfly?.addEventListener('click', () => {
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

  updateStatusUI();

  // MARK: - 8. 60fps 主循环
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
