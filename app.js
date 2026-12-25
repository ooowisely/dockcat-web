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

  // 原生 CatVectorRenderer 精灵表尺寸与锚点
  const CELL_W = 156;
  const CELL_H = 144;
  const GROUND_FROM_TOP = 112; // 144 - 32
  const ANIMS = {
    walk:     { row: 0, frames: 20, fps: 25 },
    sit:      { row: 1, frames: 12, fps: 10 },
    sleep:    { row: 2, frames: 16, fps: 4.5 },
    tap:      { row: 3, frames: 20, fps: 14 },
    jump:     { row: 4, frames: 8,  fps: 14 },
    standoff: { row: 5, frames: 6,  fps: 8 },
    dangle:   { row: 6, frames: 12, fps: 10 },
    stretch:  { row: 7, frames: 12, fps: 8 },
    bandage:  { row: 8, frames: 12, fps: 16 }
  };

  const sprites = {};
  const spriteReady = {};
  function loadSprite(breed) {
    if (sprites[breed]) return sprites[breed];
    const img = new Image();
    img.decoding = 'async';
    img.src = `assets/sprites/${breed}.png?v=2`;
    // 预解码纹理，避免切换毛色或动作瞬间掉帧卡顿
    img.decode?.().then(() => { spriteReady[breed] = true; }).catch(() => { spriteReady[breed] = true; });
    img.onload = () => { spriteReady[breed] = true; };
    sprites[breed] = img;
    return img;
  }
  loadSprite('calico');
  setTimeout(() => { BREED_KEYS.forEach(loadSprite); }, 250);

  // MARK: - 3. Web Audio 真实猫叫声 / 打呼噜 / 大乱斗吵架声引擎
  let soundEnabled = false;
  let audioCtx = null;
  let meowBuffer = null;
  let fightBuffer = null;
  let purrBuffer = null;
  let purrSource = null;
  let purrGain = null;
  let lastMeowTime = 0;

  async function ensureAudioReady() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      audioCtx = new Ctx();
      purrGain = audioCtx.createGain();
      purrGain.gain.value = 0;
      purrGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume().catch(() => {});
    }
    if (!meowBuffer) {
      const load = async (url) => {
        const res = await fetch(url);
        const arr = await res.arrayBuffer();
        return audioCtx.decodeAudioData(arr);
      };
      try {
        [meowBuffer, fightBuffer, purrBuffer] = await Promise.all([
          load('assets/audio/cat_meow.mp3'),
          load('assets/audio/cat_fight.m4a'),
          load('assets/audio/cat_purr.m4a')
        ]);
      } catch {
        return false;
      }
    }
    return true;
  }

  function playMeowShot(cfg, delaySec, pitchShift, rateMul, gainScale) {
    if (!audioCtx || !meowBuffer) return;
    const now = audioCtx.currentTime + delaySec;
    const src = audioCtx.createBufferSource();
    src.buffer = meowBuffer;
    const jitter = (Math.random() - 0.5) * 40;
    src.playbackRate.value = Math.max(0.55, Math.min(1.85, cfg.rate * rateMul));
    src.detune.value = cfg.pitch + pitchShift + jitter;

    const low = audioCtx.createBiquadFilter();
    low.type = 'lowshelf'; low.frequency.value = cfg.lowFreq; low.gain.value = cfg.lowDB;
    const mid = audioCtx.createBiquadFilter();
    mid.type = 'peaking'; mid.frequency.value = cfg.midFreq; mid.Q.value = 1.2; mid.gain.value = cfg.midDB;
    const high = audioCtx.createBiquadFilter();
    high.type = 'highshelf'; high.frequency.value = cfg.highFreq; high.gain.value = cfg.highDB;
    const g = audioCtx.createGain();
    g.gain.value = cfg.gain * gainScale * 0.55;

    src.connect(low).connect(mid).connect(high).connect(g).connect(audioCtx.destination);
    src.start(now);
  }

  async function playBreedMeow(breed, force = false) {
    if (!soundEnabled && !force) return;
    const now = performance.now();
    if (!force && now - lastMeowTime < 380) return;
    lastMeowTime = now;
    const ok = await ensureAudioReady();
    if (!ok) return;
    const cfg = (BREEDS[breed] || BREEDS.calico).audio;
    playMeowShot(cfg, 0, 0, 1.0, 1.0);
    if (cfg.secondDelay > 0) {
      playMeowShot(cfg, cfg.secondDelay, cfg.dPitch || 0, cfg.dRate || 1.15, cfg.dGain || 0.85);
    }
  }

  async function playFightSound(breedA, breedB) {
    if (!soundEnabled) return;
    const ok = await ensureAudioReady();
    if (!ok) return;
    if (fightBuffer) {
      const s = audioCtx.createBufferSource();
      s.buffer = fightBuffer;
      const g = audioCtx.createGain();
      g.gain.value = 0.28;
      s.connect(g).connect(audioCtx.destination);
      s.start();
    }
    const a = (BREEDS[breedA] || BREEDS.orange).audio;
    const b = (BREEDS[breedB] || BREEDS.black).audio;
    playMeowShot(a, 0.05, 110, 1.28, 0.72);
    playMeowShot(b, 0.34, 90, 1.22, 0.72);
  }

  function updatePurrSound(sleepingCount) {
    if (!soundEnabled || !audioCtx || !purrBuffer || !purrGain) {
      if (purrGain && audioCtx) {
        purrGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.15);
      }
      return;
    }
    if (sleepingCount > 0 && !purrSource) {
      purrSource = audioCtx.createBufferSource();
      purrSource.buffer = purrBuffer;
      purrSource.loop = true;
      purrSource.connect(purrGain);
      purrSource.start();
    }
    const target = sleepingCount > 0 ? Math.min(0.42, 0.26 + (sleepingCount - 1) * 0.05) : 0;
    purrGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.22);
  }

  const soundToggleBtn = document.getElementById('soundToggle');
  const soundIconEl = document.getElementById('soundIcon');
  const soundLabelEl = document.getElementById('soundLabel');
  soundToggleBtn?.addEventListener('click', async () => {
    soundEnabled = !soundEnabled;
    soundToggleBtn.setAttribute('aria-pressed', String(soundEnabled));
    if (soundIconEl) soundIconEl.textContent = soundEnabled ? '🔊' : '🔇';
    if (soundLabelEl) soundLabelEl.textContent = soundEnabled ? '音效开' : '音效关';
    if (soundEnabled) {
      await ensureAudioReady();
      playBreedMeow(currentBreed, true);
      showToast('已开启真实七品种猫叫声');
    } else {
      updatePurrSound(0);
    }
  });

  // MARK: - 4. Canvas 舞台状态与实体
  const canvas = document.getElementById('dockCanvas');
  const stageEl = document.getElementById('catStage');
  const hintEl = document.getElementById('stageHint');
  const msgEl = document.getElementById('catMessage');
  const statusEl = document.getElementById('playStatus');
  if (!canvas || !stageEl) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const W = 960;
  const H = 620;
  const DOCK = { x: 86, y: 492, w: 788, h: 92, r: 28 };
  const DOCK_PIXEL_RATIO = DOCK.h / 68;
  // 默认小猫体型 0.8x（可在右键菜单切换 0.8 / 1.0 / 1.25）
  let sizeScalePreset = 0.8;
  const getCatDrawScale = () => sizeScalePreset * DOCK_PIXEL_RATIO;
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
  const smokeClouds = []; // 动漫烟雾大乱斗实体
  const yarnBalls = [];   // 玩毛线球实体
  let dragCat = null;
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  let dragStartPos = { x: 0, y: 0 };
  let didDragMove = false;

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

  function sizeLabel() {
    if (sizeScalePreset <= 0.85) return '小猫体型 0.8x';
    if (sizeScalePreset <= 1.05) return '标准体型 1.0x';
    return '大猫体型 1.25x';
  }

  function updateStatusUI(customMsg, customStatus) {
    const pal = BREEDS[currentBreed] || BREEDS.calico;
    if (msgEl) msgEl.textContent = customMsg || pal.quote;
    if (statusEl) statusEl.textContent = customStatus || `${pal.name}（${sizeLabel()}）· 声线：${pal.voice}`;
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
    }

    isHovered(mx, my) {
      const s = getCatDrawScale();
      return Math.abs(mx - this.x) < 42 * s && my > this.y - this.jumpY - 82 * s && my < this.y - this.jumpY + 14 * s;
    }

    triggerJump(withMeow = true, wakeFromNap = false) {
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
      if (withMeow) playBreedMeow(this.breed);
    }

    triggerNap() {
      this.state = 'nap';
      this.stateTimer = 14 + Math.random() * 8;
      this.animTime = 0;
      this.jumpY = 0;
      this.y = WALK_Y;
    }

    triggerTapDock() {
      this.state = 'tap';
      this.stateTimer = 24;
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
        if (this.stateTimer <= 0 && !tapDockMode) {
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

  let cats = [new WebCat(currentBreed, W * 0.5, true)];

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
    const img = loadSprite(cat.breed);
    if (!img || (!spriteReady[cat.breed] && (!img.complete || img.naturalWidth === 0))) return;

    const anim = ANIMS[cat.state] || ANIMS.sit;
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

    const drawScale = getCatDrawScale();
    const sx = frameIndex * CELL_W;
    const sy = anim.row * CELL_H;
    const drawW = CELL_W * drawScale;
    const drawH = CELL_H * drawScale;
    const anchorY = GROUND_FROM_TOP * drawScale;

    ctx.save();
    ctx.translate(cat.x, cat.y - cat.jumpY);
    if (!cat.facingRight) ctx.scale(-1, 1);
    ctx.drawImage(img, sx, sy, CELL_W, CELL_H, -drawW * 0.5, -anchorY, drawW, drawH);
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

  function drawSnowflakes(dt) {
    if (!snowMode) return;
    ctx.save();
    for (const f of snowflakes) {
      f.sway += dt * 1.8;
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(f.sway) * 14) * dt;
      if (f.y > DOCK.y + 8) { f.y = -8; f.x = DOCK.x + Math.random() * DOCK.w; }
      if (f.x < DOCK.x - 20) f.x = DOCK.x + DOCK.w;
      if (f.x > DOCK.x + DOCK.w + 20) f.x = DOCK.x;
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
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
            playFightSound(a.breed, b.breed);
            updateStatusUI('噗咚！动漫烟雾大乱斗！', '打完会贴上创可贴胶布委屈走路~');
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
    if (dragCat) {
      if (Math.hypot(pt.x - dragStartPos.x, pt.y - dragStartPos.y) > 6) {
        didDragMove = true;
        dragCat.state = 'dangle';
      }
      if (didDragMove) {
        dragCat.x = Math.max(TRACK_MIN, Math.min(TRACK_MAX, pt.x - dragOffsetX));
        dragCat.y = Math.max(120, Math.min(WALK_Y, pt.y - dragOffsetY));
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
      playBreedMeow(c.breed);
    } else {
      const wasNapping = c.state === 'nap';
      c.triggerJump(true, wasNapping);
      if (wasNapping) updateStatusUI('哇！被戳醒啦，伸个大懒腰~', '打盹惊醒冒星芒，自动衔接伸懒腰打哈欠。');
    }
  });

  // MARK: - 7. 控制区按钮绑定（开大会时禁用单猫互动选项）
  const breedPills = document.querySelectorAll('#breedPills .coat');
  const voiceCards = document.querySelectorAll('#voiceGrid .voice-card');
  const sizeBtns = document.querySelectorAll('#sizePills .size-btn');
  const btnParty = document.getElementById('btnParty');
  const btnNap = document.getElementById('btnNap');
  const btnTapDock = document.getElementById('btnTapDock');
  const btnButterfly = document.getElementById('btnButterfly');
  const btnPet = document.getElementById('btnPet');
  const btnWag = document.getElementById('btnWag');
  const btnSnow = document.getElementById('btnSnow');

  sizeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = parseFloat(btn.getAttribute('data-size'));
      if (!next) return;
      sizeScalePreset = next;
      sizeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      updateStatusUI();
      showToast(`已切换为${sizeLabel()}`);
    });
  });

  btnPet?.addEventListener('click', () => {
    dismissHint();
    cats[0]?.triggerJump(true, cats[0]?.state === 'nap');
    updateStatusUI('喵~ 摸摸好舒服！', `${BREEDS[currentBreed]?.name || '小猫'}开心蹦跳并冒出爱心。`);
  });

  btnWag?.addEventListener('click', () => {
    dismissHint();
    for (const c of cats) { c.state = 'sit'; c.stateTimer = 4.5; }
    playBreedMeow(currentBreed);
    updateStatusUI('乖乖坐好，摇摇尾巴~', '已切换为正坐摇尾巴姿态。');
  });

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

  function selectBreed(b, shouldScroll = false, playAudio = false) {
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
    cats[0].triggerJump(soundEnabled || playAudio, false);
    if (playAudio && soundEnabled) playBreedMeow(b, true);
    updateStatusUI();
    if (shouldScroll) document.querySelector('#play')?.scrollIntoView({ behavior: 'smooth' });
  }

  breedPills.forEach((pill) => {
    pill.addEventListener('click', () => selectBreed(pill.getAttribute('data-breed'), false, true));
  });
  voiceCards.forEach((card) => {
    card.addEventListener('click', () => selectBreed(card.getAttribute('data-breed'), true, true));
  });

  btnParty?.addEventListener('click', () => {
    dismissHint();
    partyMode = !partyMode;
    btnParty.setAttribute('aria-pressed', String(partyMode));
    syncPartyDisabledState();
    rebuildCats();
    if (partyMode) updateStatusUI('朋友们，集合啦！', '7 只小猫同框登场：会贴贴、玩毛线球、弓背对峙与烟雾大乱斗（其余三项已禁用）。');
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
      if (allNapping) c.triggerJump(true, true);
      else c.triggerNap();
    }
    if (!allNapping) updateStatusUI('嘘……我吹泡泡打个盹。', '已进入原生睡姿2：垂尾拱背吹泡，点击可惊醒并伸大懒腰。');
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

  // MARK: - 8. 60fps 主循环
  let lastTs = performance.now();
  function frame(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    ctx.clearRect(0, 0, W, H);
    drawSnowflakes(dt);
    drawDock();

    stepMultiCatInteractions();
    let sleepingCount = 0;
    for (const c of cats) {
      c.update(dt);
      if (c.state === 'nap') sleepingCount++;
    }
    updatePurrSound(sleepingCount);
    for (const c of cats) drawCat(c);
    drawYarnBalls(dt);
    drawSmokeClouds(dt);
    drawButterfly(dt);
    drawParticles(dt);

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // MARK: - 9. 真实 GitHub Releases 下载量与版本统计（实时 API 优先，stats.json 兜底）
  function pad2(n) { return String(n).padStart(2, '0'); }
  function formatAsOf(isoStr) {
    const d = isoStr ? new Date(isoStr) : new Date();
    if (Number.isNaN(d.getTime())) return '';
    return `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  function formatZhDate(isoStr) {
    const d = isoStr ? new Date(isoStr) : null;
    if (!d || Number.isNaN(d.getTime())) return '2026年12月25日';
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  }
  function applyReleaseStats({ downloads, version, publishedAt, updatedAt, downloadUrl }) {
    if (typeof downloads === 'number') {
      const formatted = downloads.toLocaleString('en-US');
      document.querySelectorAll('[data-stat-downloads]').forEach((el) => {
        el.textContent = formatted;
      });
    }
    const asOf = formatAsOf(updatedAt);
    const metaText = asOf ? `累计下载 · 截至 ${asOf}` : '累计下载';
    document.querySelectorAll('[data-stat-downloads-meta]').forEach((el) => {
      el.textContent = metaText;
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
  async function loadReleaseStats() {
    const apiUrl = 'https://api.github.com/repos/ooowisely/dockcat-web/releases';
    try {
      const res = await fetch(apiUrl, { headers: { Accept: 'application/vnd.github+json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const releases = await res.json();
      if (!Array.isArray(releases) || releases.length === 0) throw new Error('empty releases');
      let total = 0;
      for (const r of releases) {
        if (!Array.isArray(r.assets)) continue;
        for (const a of r.assets) {
          if (typeof a.download_count === 'number' && /\.dmg$/i.test(a.name || '')) {
            total += a.download_count;
          }
        }
      }
      const latest = releases[0];
      const dmg = (latest.assets || []).find((a) => /\.dmg$/i.test(a.name || ''));
      applyReleaseStats({
        downloads: total,
        version: latest.tag_name || 'v1.0.4',
        publishedAt: latest.published_at,
        updatedAt: new Date().toISOString(),
        downloadUrl: dmg?.browser_download_url
      });
      return;
    } catch {
      // GitHub 公共 API 限流或离线时，回退读取由 GitHub Actions 同步的真实 stats.json
    }
    try {
      const res = await fetch(`stats.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      applyReleaseStats(data);
    } catch {
      // 保持占位符，绝不展示虚假数字
    }
  }
  loadReleaseStats();

  // MARK: - 10. 首屏右侧暮光紫 Dock 上 7 只原生小猫实时散步
  const heroCanvas = document.getElementById('heroWalkCanvas');
  if (heroCanvas) {
    const hctx = heroCanvas.getContext('2d', { alpha: true });
    hctx.imageSmoothingEnabled = true;
    hctx.imageSmoothingQuality = 'high';
    const HW = heroCanvas.width;   // 900
    const HH = heroCanvas.height;  // 160
    const HERO_MIN = 56;
    const HERO_MAX = HW - 56;
    const HERO_SCALE = 1.02;
    const HERO_DRAW_W = CELL_W * HERO_SCALE;
    const HERO_DRAW_H = CELL_H * HERO_SCALE;
    // 对齐 Dock 顶边基线（预留 10px 阴影余量）
    const HERO_ANCHOR_Y = GROUND_FROM_TOP * HERO_SCALE;
    const HERO_GROUND_Y = HH - 8;
    // 严格对齐原生步态速度
    const HERO_BASE_SPEED = (2 * 6.2 / (0.56 * 0.8)) * HERO_SCALE;

    const heroCats = BREED_KEYS.map((breed, i) => {
      loadSprite(breed);
      const spacing = (HERO_MAX - HERO_MIN) / (BREED_KEYS.length - 1);
      return {
        breed,
        x: HERO_MIN + i * spacing,
        facingRight: i % 2 === 0,
        animTime: i * 0.37,
        speedMul: 0.86 + (i % 3) * 0.14
      };
    });

    let heroLast = performance.now();
    function heroFrame(ts) {
      const dt = Math.min(0.05, Math.max(0.001, (ts - heroLast) / 1000));
      heroLast = ts;
      hctx.clearRect(0, 0, HW, HH);

      for (const c of heroCats) {
        const speed = HERO_BASE_SPEED * c.speedMul;
        c.x += (c.facingRight ? 1 : -1) * speed * dt;
        if (c.x >= HERO_MAX) { c.x = HERO_MAX; c.facingRight = false; }
        if (c.x <= HERO_MIN) { c.x = HERO_MIN; c.facingRight = true; }
        c.animTime += dt * c.speedMul;

        const img = loadSprite(c.breed);
        if (!img || (!spriteReady[c.breed] && (!img.complete || img.naturalWidth === 0))) continue;
        const fi = Math.floor(c.animTime * ANIMS.walk.fps) % ANIMS.walk.frames;
        const sx = fi * CELL_W;

        hctx.save();
        hctx.translate(c.x, HERO_GROUND_Y);
        if (!c.facingRight) hctx.scale(-1, 1);
        hctx.drawImage(
          img,
          sx, 0, CELL_W, CELL_H,
          -HERO_DRAW_W * 0.5, -HERO_ANCHOR_Y, HERO_DRAW_W, HERO_DRAW_H
        );
        hctx.restore();
      }
      requestAnimationFrame(heroFrame);
    }
    requestAnimationFrame(heroFrame);
  }
})();
