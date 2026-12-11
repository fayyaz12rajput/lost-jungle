'use strict';
/* THE LOST JUNGLE: Secrets of the Ancient Kingdom
   Isometric jungle adventure prototype (Level 01: Jungle Entrance).
   Phaser 3, landscape, offline. Assets: Blender-rendered isometric sprites. */

const W = 1280, H = 720;
const TILE_W = 96, TILE_H = 48;
const SPRITE_SCALE = 0.375;             // rendered at 181px/unit, tile diamond 256px -> 96px
const MAP_W = 30, MAP_H = 30;
const OX = 1450, OY = 90;              // world pixel offset of map origin
const SAVE_KEY = 'lostjungle_save_v1';

const isoX = (x, y) => OX + (x - y) * (TILE_W / 2);
const isoY = (x, y) => OY + (x + y) * (TILE_H / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist2 = (x1, y1, x2, y2) => { const dx = x2 - x1, dy = y2 - y1; return dx * dx + dy * dy; };

function mulberry(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const Save = {
  data: { settings: { music: true, sound: true }, best: null, continue: null },
  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          this.data.settings = Object.assign(this.data.settings, parsed.settings || {});
          this.data.best = parsed.best || null;
          this.data.continue = parsed.continue || null;
        }
      }
    } catch (e) { /* storage unavailable: play without saving */ }
    return this.data;
  },
  store() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) {}
  }
};
Save.load();

/* ---------------------------------------------------------- audio (synth) */
const AudioSys = {
  ctx: null, master: null, musicGain: null, sfxGain: null,
  musicTimer: null, step: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = 0.5;
      this.musicGain.connect(this.master);
      this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = 0.9;
      this.sfxGain.connect(this.master);
      this.startMusic();
    } catch (e) { this.ctx = null; }
  },
  tone(freq, dur, type, vol, dest, slideTo, delay) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || this.sfxGain);
    o.start(t0); o.stop(t0 + dur + 0.05);
  },
  noise(dur, vol, filterFreq, delay, type) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const len = Math.max(1, (dur * this.ctx.sampleRate) | 0);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = type || 'lowpass';
    f.frequency.value = filterFreq || 800;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.sfxGain);
    src.start(t0);
  },
  sfx(name) {
    if (!this.ctx || !Save.data.settings.sound) return;
    switch (name) {
      case 'coin': this.tone(1180, 0.09, 'sine', 0.16); this.tone(1760, 0.16, 'sine', 0.14, null, null, 0.06); break;
      case 'gem': [880, 1174, 1568, 2093].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.13, null, null, i * 0.07)); break;
      case 'swing': this.noise(0.16, 0.20, 2400, 0, 'bandpass'); break;
      case 'hit': this.noise(0.12, 0.30, 500); this.tone(140, 0.14, 'square', 0.10, null, 70); break;
      case 'hurt': this.tone(320, 0.22, 'sawtooth', 0.12, null, 140); break;
      case 'boar': this.tone(110, 0.28, 'sawtooth', 0.16, null, 65); this.noise(0.2, 0.12, 400); break;
      case 'boarDie': this.tone(220, 0.5, 'sawtooth', 0.14, null, 45); this.noise(0.35, 0.16, 350, 0.05); break;
      case 'step': this.noise(0.05, 0.05, 500); break;
      case 'chest': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.15, null, null, i * 0.1)); break;
      case 'checkpoint': this.tone(784, 0.2, 'triangle', 0.15); this.tone(1046, 0.34, 'triangle', 0.15, null, null, 0.14); break;
      case 'click': this.tone(660, 0.07, 'triangle', 0.12); break;
      case 'complete': [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) =>
        this.tone(f, 0.42, 'triangle', 0.16, null, null, i * 0.16)); break;
      case 'gameover': [392, 370, 349, 311].forEach((f, i) =>
        this.tone(f, 0.5, 'triangle', 0.15, null, null, i * 0.24)); break;
    }
  },
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    // gentle pentatonic plucks + occasional bird chirps over soft pad
    const scale = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3];
    const melody = [0, 2, 4, 2, 5, 4, 2, 1, 0, 2, 4, 6, 5, 4, 2, 1];
    const tick = () => {
      if (!Save.data.settings.music) return;
      const i = this.step++;
      if (i % 2 === 0) {
        const f = scale[melody[(i / 2) % melody.length]];
        this.tone(f, 0.9, 'triangle', 0.075, this.musicGain);
        this.tone(f * 2, 0.5, 'sine', 0.02, this.musicGain);
      }
      if (i % 16 === 0) { // pad chord
        [130.8, 196.0, 261.6].forEach(f => this.tone(f, 7.5, 'sine', 0.028, this.musicGain));
      }
      if (Math.random() < 0.16) { // bird chirp
        const base = 2200 + Math.random() * 1400;
        for (let k = 0; k < 3; k++)
          this.tone(base + Math.random() * 500, 0.09, 'sine', 0.022, this.musicGain, base * 0.8, k * 0.13);
      }
    };
    tick();
    this.musicTimer = setInterval(tick, 460);
  }
};

/* ---------------------------------------------------------- shared helpers */
let MANIFEST = {};
function originFor(frame) {
  const m = MANIFEST[frame];
  if (!m) return [0.5, 1];
  return [m.anchor[0] / m.w, m.anchor[1] / m.h];
}
function addIso(scene, atlas, frame, wx, wy, scaleMult, depthBias) {
  const img = scene.add.image(isoX(wx, wy), isoY(wx, wy), atlas, frame);
  const o = originFor(frame);
  img.setOrigin(o[0], o[1]);
  img.setScale(SPRITE_SCALE * (scaleMult || 1));
  img.setDepth(isoY(wx, wy) + (depthBias || 0));
  return img;
}
function makeButton(scene, x, y, w, h, label, onClick, opts) {
  opts = opts || {};
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const draw = (hover) => {
    g.clear();
    g.fillStyle(0x000000, 0.35); g.fillRoundedRect(-w / 2 + 3, -h / 2 + 5, w, h, 16);
    g.fillStyle(hover ? 0x2e7d46 : 0x1e5c33, 0.96);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 16);
    g.lineStyle(3, 0xd9a441, 1); g.strokeRoundedRect(-w / 2, -h / 2, w, h, 16);
    g.fillStyle(0xffffff, 0.10); g.fillRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h / 2 - 4, 12);
  };
  draw(false);
  const t = scene.add.text(0, 0, label, {
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontSize: (opts.fontSize || 30) + 'px', fontStyle: 'bold', color: '#fff7dd',
    stroke: '#12351f', strokeThickness: 4
  }).setOrigin(0.5);
  c.add([g, t]);
  c.setSize(w, h);
  c.setInteractive({ useHandCursor: true });
  c.on('pointerover', () => draw(true));
  c.on('pointerout', () => draw(false));
  c.on('pointerdown', () => { AudioSys.init(); AudioSys.sfx('click'); c.setScale(0.97); });
  c.on('pointerup', () => { c.setScale(1); onClick(); });
  c.labelText = t;
  return c;
}
function panel(scene, x, y, w, h) {
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.45); g.fillRoundedRect(x - w / 2 + 4, y - h / 2 + 6, w, h, 22);
  g.fillStyle(0x10281a, 0.97); g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 22);
  g.lineStyle(3, 0xd9a441, 1); g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 22);
  return g;
}
function titleText(scene, x, y, text, size, color) {
  return scene.add.text(x, y, text, {
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontSize: size + 'px', fontStyle: 'bold', color: color || '#ffe9a8',
    stroke: '#0d2b18', strokeThickness: Math.max(3, size / 9),
    shadow: { offsetX: 3, offsetY: 4, color: '#000000', blur: 6, fill: true },
    align: 'center'
  }).setOrigin(0.5);
}

/* ---------------------------------------------------------- Boot scene */
class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    const barBg = this.add.rectangle(W / 2, H / 2 + 40, 520, 26, 0x12351f).setStrokeStyle(2, 0xd9a441);
    const bar = this.add.rectangle(W / 2 - 254, H / 2 + 40, 4, 18, 0x7ac74f).setOrigin(0, 0.5);
    titleText(this, W / 2, H / 2 - 60, 'THE LOST JUNGLE', 54);
    this.add.text(W / 2, H / 2 - 6, 'Secrets of the Ancient Kingdom', {
      fontFamily: 'Georgia, serif', fontSize: '24px', fontStyle: 'italic', color: '#cfe8c8'
    }).setOrigin(0.5);
    const pct = this.add.text(W / 2, H / 2 + 86, 'Loading... 0%', {
      fontFamily: 'Arial, sans-serif', fontSize: '20px', color: '#e8f5e0'
    }).setOrigin(0.5);
    this.load.on('progress', (v) => {
      bar.width = 4 + 504 * v;
      pct.setText('Loading... ' + Math.round(v * 100) + '%');
    });
    this.load.json('manifest', 'assets/manifest.json');
    this.load.multiatlas('env', 'assets/atlas_env.json', 'assets');
    this.load.multiatlas('kai', 'assets/atlas_kai.json', 'assets');
    this.load.multiatlas('boar', 'assets/atlas_boar.json', 'assets');
  }
  create() {
    MANIFEST = this.cache.json.get('manifest') || {};
    // generated textures: soft dot, blob shadow, heart
    let g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillGradientStyle(0xffffff, 0xffffff, 0xffffff, 0xffffff, 1, 1, 0, 0);
    g.fillCircle(16, 16, 16); g.generateTexture('dot', 32, 32); g.clear();
    g.fillStyle(0x000000, 0.32); g.fillEllipse(48, 20, 92, 36);
    g.fillStyle(0x000000, 0.20); g.fillEllipse(48, 20, 70, 27);
    g.generateTexture('shadow', 96, 40); g.clear();
    g.fillStyle(0xe8433f, 1);
    g.fillCircle(13, 13, 10); g.fillCircle(29, 13, 10);
    g.fillTriangle(4, 16, 38, 16, 21, 38);
    g.fillStyle(0xffffff, 0.35); g.fillCircle(11, 10, 4);
    g.generateTexture('heart', 42, 42); g.destroy();
    this.createAnims();
    this.scene.start('Menu');
  }
  createAnims() {
    const dirs = ['se', 'ne', 'nw', 'sw'];
    const defs = [
      ['kai', 'idle', 6, 6, -1], ['kai', 'walk', 8, 10, -1], ['kai', 'run', 8, 13, -1],
      ['kai', 'attack', 6, 11, 0], ['kai', 'hurt', 3, 8, 0],
      ['boar', 'idle', 4, 5, -1], ['boar', 'walk', 8, 9, -1], ['boar', 'charge', 6, 13, -1],
      ['boar', 'hurt', 2, 8, 0], ['boar', 'death', 5, 7, 0]
    ];
    for (const [who, anim, count, rate, repeat] of defs) {
      for (const d of dirs) {
        const frames = [];
        for (let i = 1; i <= count; i++)
          frames.push({ key: who, frame: `${who}_${anim}_${d}_${String(i).padStart(3, '0')}` });
        this.anims.create({ key: `${who}_${anim}_${d}`, frames, frameRate: rate, repeat });
      }
    }
  }
}

/* ---------------------------------------------------------- Menu scene */
class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }
  create() {
    // sky/jungle backdrop
    const g = this.add.graphics();
    g.fillGradientStyle(0x1d5c3a, 0x1d5c3a, 0x0a2417, 0x0a2417, 1);
    g.fillRect(0, 0, W, H);
    g.fillStyle(0xffe9a8, 0.16); g.fillCircle(W / 2, 210, 300);
    g.fillStyle(0xffe9a8, 0.10); g.fillCircle(W / 2, 210, 430);
    // ground band
    g.fillStyle(0x14402a, 1); g.fillEllipse(W / 2, H + 190, 1900, 520);
    g.fillStyle(0x1a5236, 1); g.fillEllipse(W / 2, H + 210, 1700, 470);
    const deco = (frame, x, y, s, flip) => {
      const img = this.add.image(x, y, 'env', frame);
      const o = originFor(frame);
      img.setOrigin(o[0], o[1]).setScale(SPRITE_SCALE * s);
      if (flip) img.setFlipX(true);
      return img;
    };
    deco('gate', W / 2, 600, 0.92);
    deco('tree_large_1', 105, 712, 0.98);
    deco('tree_large_3', 1185, 712, 0.95, true);
    deco('palm_1', 285, 716, 0.82);
    deco('palm_2', 1000, 716, 0.8, true);
    deco('bush_1', 430, 716, 1.1);
    deco('bush_3', 855, 718, 1.15);
    deco('rock_1', 215, 722, 1.0);
    deco('fern_1', 1065, 722, 1.1);
    deco('chest_closed', 520, 700, 0.95);
    deco('totem', 762, 705, 0.95);
    // KAI hero
    const kai = this.add.sprite(W / 2 - 255, 700, 'kai', 'kai_idle_se_001');
    const ko = originFor('kai_idle_se_001');
    kai.setOrigin(ko[0], ko[1]).setScale(SPRITE_SCALE * 1.05);
    kai.play('kai_idle_se');
    const boar = this.add.sprite(W / 2 + 275, 700, 'boar', 'boar_idle_sw_001');
    const bo = originFor('boar_idle_sw_001');
    boar.setOrigin(bo[0], bo[1]).setScale(SPRITE_SCALE * 0.95);
    boar.play('boar_idle_sw');
    // fireflies
    this.add.particles(0, 0, 'dot', {
      x: { min: 0, max: W }, y: { min: 120, max: H - 60 },
      lifespan: 4200, speedX: { min: -14, max: 14 }, speedY: { min: -10, max: 6 },
      scale: { start: 0.32, end: 0 }, alpha: { start: 0.85, end: 0 },
      tint: 0xffe98a, frequency: 260, blendMode: 'ADD'
    });
    // title
    titleText(this, W / 2, 92, 'THE LOST JUNGLE', 76);
    this.add.text(W / 2, 152, 'Secrets of the Ancient Kingdom', {
      fontFamily: 'Georgia, serif', fontSize: '30px', fontStyle: 'italic', color: '#ffe9a8',
      stroke: '#0d2b18', strokeThickness: 4
    }).setOrigin(0.5);
    this.add.text(W / 2, 196, 'World 1  ·  Green Jungle', {
      fontFamily: 'Arial, sans-serif', fontSize: '20px', color: '#cfe8c8',
      stroke: '#0d2b18', strokeThickness: 3
    }).setOrigin(0.5);
    // buttons
    const hasContinue = !!Save.data.continue;
    makeButton(this, W / 2, 292, 360, 68, '▶  NEW GAME', () => {
      Save.data.continue = null; Save.store();
      this.scene.start('Game', { continueGame: false });
    });
    const contBtn = makeButton(this, W / 2, 378, 360, 68, 'CONTINUE', () => {
      if (Save.data.continue) this.scene.start('Game', { continueGame: true });
    });
    if (!hasContinue) { contBtn.setAlpha(0.45); contBtn.disableInteractive(); }
    makeButton(this, W / 2, 464, 360, 68, 'SETTINGS', () => this.showSettings());
    if (Save.data.best) {
      this.add.text(W / 2, 528,
        `Best:  ${Save.data.best.score} pts   ·   ${Save.data.best.coins} coins   ·   ${Save.data.best.time}s`, {
          fontFamily: 'Arial, sans-serif', fontSize: '20px', color: '#ffe9a8',
          stroke: '#0d2b18', strokeThickness: 3
        }).setOrigin(0.5);
    }
    this.add.text(W - 16, H - 14, 'v0.1 prototype · Level 01: Jungle Entrance', {
      fontFamily: 'Arial, sans-serif', fontSize: '16px', color: '#9fc7a8'
    }).setOrigin(1, 1);
    this.input.once('pointerdown', () => AudioSys.init());
  }
  showSettings() {
    if (this.settingsBox) return;
    const box = this.add.container(0, 0).setDepth(100);
    const dim = this.add.rectangle(0, 0, W, H, 0x000000, 0.55).setOrigin(0).setInteractive();
    const p = panel(this, W / 2, H / 2, 520, 400);
    const title = titleText(this, W / 2, H / 2 - 148, 'SETTINGS', 40);
    box.add([dim, p, title]);
    const mkToggle = (y, label, key) => {
      const t = this.add.text(W / 2 - 190, y, label, {
        fontFamily: 'Georgia, serif', fontSize: '28px', fontStyle: 'bold', color: '#fff7dd'
      }).setOrigin(0, 0.5);
      const btn = makeButton(this, W / 2 + 130, y, 150, 54,
        Save.data.settings[key] ? 'ON' : 'OFF', () => {
          Save.data.settings[key] = !Save.data.settings[key];
          Save.store();
          btn.labelText.setText(Save.data.settings[key] ? 'ON' : 'OFF');
          if (key === 'music' && Save.data.settings.music) AudioSys.init();
        }, { fontSize: 24 });
      box.add([t, btn]);
    };
    mkToggle(H / 2 - 52, '🎵  Music', 'music');
    mkToggle(H / 2 + 36, '🔊  Sound', 'sound');
    const back = makeButton(this, W / 2, H / 2 + 138, 240, 58, 'BACK', () => {
      box.destroy(); this.settingsBox = null;
    }, { fontSize: 26 });
    box.add(back);
    this.settingsBox = box;
  }
}

/* ---------------------------------------------------------- Game scene */
const DIR_VEC = { se: [1, 0], sw: [0, 1], nw: [-1, 0], ne: [0, -1] };
function dirFromVelocity(vx, vy, fallback) {
  if (Math.abs(vx) < 0.001 && Math.abs(vy) < 0.001) return fallback;
  const ang = Math.atan2(vy, vx); // se=0, sw=PI/2, nw=PI, ne=-PI/2
  const sectors = [['se', 0], ['sw', Math.PI / 2], ['nw', Math.PI], ['ne', -Math.PI / 2]];
  let best = fallback, bestD = 1e9;
  for (const [name, a] of sectors) {
    let d = Math.abs(ang - a);
    if (d > Math.PI) d = (Math.PI * 2) - d;
    if (d < bestD) { bestD = d; best = name; }
  }
  return best;
}

class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }
  init(data) { this.continueGame = !!(data && data.continueGame); }

  create() {
    AudioSys.init();
    this.input.addPointer(3);
    this.cameras.main.setBackgroundColor('#123d26');
    this.buildMap();
    this.buildWorld();
    this.buildPlayer();
    this.buildEnemies();
    this.buildHUD();
    this.buildControls();
    this.cameras.main.setBounds(0, 0, 2920, 1660);
    this.cameras.main.startFollow(this.player.sprite, true, 0.08, 0.08);
    this.cameras.main.setDeadzone(180, 110);
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SHIFT,SPACE,J,E,K,P,ESC');
    this.input.keyboard.on('keydown-P', () => this.togglePause());
    this.input.keyboard.on('keydown-ESC', () => this.togglePause());
    this.state = 'playing';
    this.elapsed = 0;
    this.toast('🌴 Jungle Entrance — reach the Ancient Gate!', 3400);
    if (window.LJ) window.LJ.scene = this;
  }

  /* ---------------- map data ---------------- */
  buildMap() {
    this.tiles = []; // 0 grass 1 dirt 2 water 3 sand
    for (let y = 0; y < MAP_H; y++) { this.tiles.push(new Array(MAP_W).fill(0)); }
    const set = (x, y, t) => {
      x = Math.round(x); y = Math.round(y);
      if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) this.tiles[y][x] = t;
    };
    // river: wobbling vertical band x≈14-15
    this.riverCells = new Set();
    for (let y = 0; y < MAP_H; y++) {
      const cx = 14.5 + Math.sin(y * 0.45) * 0.8;
      for (let dx = -1; dx <= 1; dx++) {
        const x = Math.round(cx + dx * 0.9);
        set(x, y, 2); this.riverCells.add(x + ',' + y);
        set(x - 2, y, 3); set(x + 2, y, 3);
      }
    }
    // pond NE-east
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      const d = ((x - 24) / 3.4) ** 2 + ((y - 7.5) / 2.6) ** 2;
      if (d < 1) set(x, y, 2);
      else if (d < 1.55 && this.tiles[y][x] === 0) set(x, y, 3);
    }
    // dirt path: spawn (south) -> bridge -> gate (north)
    this.pathPoints = [
      [24.5, 25.5], [22, 23.5], [20.5, 20], [19, 17], [17.5, 14.5],
      [14.5, 14], [11.5, 13.5], [10, 11], [10.5, 8.5], [8.5, 6.5], [6.5, 5.2]
    ];
    const stampPath = (x, y) => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (Math.abs(dx) + Math.abs(dy) <= 1) {
          const tx = Math.round(x + dx * 0.8), ty = Math.round(y + dy * 0.8);
          if (tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H && this.tiles[ty][tx] !== 2)
            this.tiles[ty][tx] = 1;
        }
      }
    };
    for (let i = 0; i < this.pathPoints.length - 1; i++) {
      const [x1, y1] = this.pathPoints[i], [x2, y2] = this.pathPoints[i + 1];
      const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 3);
      for (let s = 0; s <= steps; s++)
        stampPath(x1 + (x2 - x1) * s / steps, y1 + (y2 - y1) * s / steps);
    }
    // clearings
    const clear = (cx, cy, r, t) => {
      for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++)
        if (dist2(x, y, cx, cy) < r * r && this.tiles[y][x] !== 2) this.tiles[y][x] = t;
    };
    clear(24.5, 25.5, 2.2, 1);          // spawn
    clear(6.5, 4.6, 2.6, 1);        // gate plaza
    clear(7.5, 12.5, 2.0, 1);       // chest clearing
    clear(23.5, 17.5, 2.4, 1);      // ruins
    clear(18.5, 18.5, 1.6, 1);      // checkpoint
    this.spawn = { x: 24.5, y: 25.5 };
    this.gatePos = { x: 6.5, y: 4.2 };
    this.chestPos = { x: 7.5, y: 12.0 };
    this.checkpointPos = { x: 18.5, y: 18.5 };
    this.bridgeRect = { x1: 12.6, x2: 16.4, y1: 13.35, y2: 14.65 };
  }
  tileAt(x, y) {
    const tx = Math.floor(x + 0.5), ty = Math.floor(y + 0.5);
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return 2;
    return this.tiles[ty][tx];
  }
  isWater(x, y) {
    if (x >= this.bridgeRect.x1 && x <= this.bridgeRect.x2 &&
        y >= this.bridgeRect.y1 && y <= this.bridgeRect.y2) return false;
    return this.tileAt(x, y) === 2;
  }
  nearPath(x, y, d) {
    for (let i = 0; i < this.pathPoints.length - 1; i++) {
      const [x1, y1] = this.pathPoints[i], [x2, y2] = this.pathPoints[i + 1];
      const vx = x2 - x1, vy = y2 - y1;
      const t = clamp(((x - x1) * vx + (y - y1) * vy) / (vx * vx + vy * vy), 0, 1);
      if (dist2(x, y, x1 + vx * t, y1 + vy * t) < d * d) return true;
    }
    return false;
  }

  /* ---------------- world rendering ---------------- */
  buildWorld() {
    this.obstacles = [];   // {x,y,r}
    this.pickups = [];
    const rng = mulberry(777);
    // ground
    const grassFrames = ['ground_grass_1', 'ground_grass_2', 'ground_grass_3', 'ground_grass_4'];
    // bake ground into 4 chunk render-textures (900 sprites -> 4 draw calls)
    const CHUNK_W = 1460, CHUNK_H = 830;
    const chunks = [];
    for (let cy = 0; cy < 2; cy++) for (let cx = 0; cx < 2; cx++) {
      const rt = this.add.renderTexture(cx * CHUNK_W, cy * CHUNK_H, CHUNK_W, CHUNK_H);
      rt.setOrigin(0, 0).setDepth(-10000);
      chunks.push({ rt, x: cx * CHUNK_W, y: cy * CHUNK_H });
    }
    const tmpTile = this.make.image({ x: 0, y: 0, key: 'env', frame: 'ground_grass_1' }, false);
    tmpTile.setOrigin(0.5, 0.5).setDisplaySize(TILE_W + 2, TILE_H + 2);
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      const t = this.tiles[y][x];
      let frame;
      if (t === 2) frame = 'ground_water';
      else if (t === 1) frame = 'ground_dirt';
      else if (t === 3) frame = 'ground_sand';
      else frame = grassFrames[(Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 * 4) | 0];
      tmpTile.setTexture('env', frame);
      const px = isoX(x, y), py = isoY(x, y);
      for (const ch of chunks) {
        if (px > ch.x - 70 && px < ch.x + CHUNK_W + 70 &&
            py > ch.y - 40 && py < ch.y + CHUNK_H + 40) {
          tmpTile.setPosition(px - ch.x, py - ch.y);
          ch.rt.draw(tmpTile);
        }
      }
      if (t === 2 && rng() < 0.16) {
        const sparkle = this.add.image(isoX(x, y) + (rng() - 0.5) * 50,
          isoY(x, y) + (rng() - 0.5) * 22, 'dot');
        sparkle.setScale(0.38).setAlpha(0.25).setTint(0xbfeaff).setDepth(-9000 + x + y);
        this.tweens.add({
          targets: sparkle, alpha: 0.65, scale: 0.9, duration: 900 + rng() * 900,
          yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: rng() * 1200
        });
      }
    }
    tmpTile.destroy();
    const addObstacle = (x, y, r) => this.obstacles.push({ x, y, r });
    const shadow = (x, y, s) => {
      const sh = this.add.image(isoX(x, y), isoY(x, y) + 4, 'shadow');
      sh.setScale(s).setDepth(isoY(x, y) - 2);
      return sh;
    };
    this.shadow = shadow;
    // bridge over river
    const bridge = addIso(this, 'env', 'bridge', 14.5, 14, 1.0, -1);
    bridge.setDepth(isoY(14.5, 14) - 30);
    // gate + plaza props
    shadow(this.gatePos.x, this.gatePos.y, 2.6);
    addIso(this, 'env', 'gate', this.gatePos.x, this.gatePos.y, 1.0);
    addObstacle(this.gatePos.x - 1.05, this.gatePos.y, 0.48);
    addObstacle(this.gatePos.x + 1.05, this.gatePos.y, 0.48);
    addIso(this, 'env', 'column_full', 4.2, 6.4); addObstacle(4.2, 6.4, 0.42);
    addIso(this, 'env', 'column_broken', 8.9, 6.2); addObstacle(8.9, 6.2, 0.42);
    addIso(this, 'env', 'totem', 9.2, 3.6); addObstacle(9.2, 3.6, 0.4);
    // ruins east
    addIso(this, 'env', 'wall_1', 23.5, 16.2);
    addObstacle(22.7, 16.2, 0.45); addObstacle(23.5, 16.2, 0.45); addObstacle(24.3, 16.2, 0.45);
    addIso(this, 'env', 'column_broken', 25.6, 18.6); addObstacle(25.6, 18.6, 0.42);
    addIso(this, 'env', 'column_full', 21.6, 19.4); addObstacle(21.6, 19.4, 0.42);
    addIso(this, 'env', 'totem', 24.8, 20.2); addObstacle(24.8, 20.2, 0.4);
    addIso(this, 'env', 'mushrooms', 22.4, 15.2);
    // chest + checkpoint
    shadow(this.chestPos.x, this.chestPos.y, 0.9);
    this.chest = addIso(this, 'env', 'chest_closed', this.chestPos.x, this.chestPos.y);
    addObstacle(this.chestPos.x, this.chestPos.y, 0.46);
    this.chestOpened = false;
    this.flag = addIso(this, 'env', 'flag', this.checkpointPos.x, this.checkpointPos.y);
    addObstacle(this.checkpointPos.x, this.checkpointPos.y, 0.3);
    this.checkpointActive = false;
    // scatter vegetation / rocks
    const placed = [];
    const blockedSpot = (x, y, minD) => {
      if (this.tileAt(x, y) === 2) return true;
      if (this.nearPath(x, y, 1.55)) return true;
      const spots = [this.spawn, this.gatePos, this.chestPos, this.checkpointPos,
                     { x: 23.5, y: 17.5 }, { x: 14.5, y: 14 }];
      for (const s of spots) if (dist2(x, y, s.x, s.y) < 2.3 * 2.3) return true;
      if (dist2(x, y, this.spawn.x, this.spawn.y) < 3.6 * 3.6) return true;
      for (const p of placed) if (dist2(x, y, p[0], p[1]) < minD * minD) return true;
      return false;
    };
    const scatter = (count, frames, r, scaleMin, scaleMax, minD, shadowScale) => {
      let done = 0, guard = 0;
      while (done < count && guard++ < count * 60) {
        const x = 1 + rng() * (MAP_W - 2), y = 1 + rng() * (MAP_H - 2);
        if (blockedSpot(x, y, minD)) continue;
        const frame = frames[(rng() * frames.length) | 0];
        if (shadowScale) shadow(x, y, shadowScale);
        const img = addIso(this, 'env', frame, x, y, scaleMin + rng() * (scaleMax - scaleMin));
        if (rng() < 0.5) img.setFlipX(true);
        if (r > 0) addObstacle(x, y, r);
        placed.push([x, y]);
        done++;
      }
    };
    scatter(27, ['tree_large_1', 'tree_large_2', 'tree_large_3', 'tree_large_4'], 0.42, 0.9, 1.18, 2.1, 1.5);
    scatter(10, ['palm_1', 'palm_2'], 0.34, 0.9, 1.12, 2.0, 1.1);
    scatter(16, ['tree_small_1', 'tree_small_2'], 0.36, 0.9, 1.15, 1.7, 1.0);
    scatter(16, ['rock_1', 'rock_2', 'rock_3'], 0.44, 0.85, 1.2, 1.6, 0.9);
    scatter(26, ['bush_1', 'bush_2', 'bush_3'], 0.32, 0.9, 1.2, 1.35, 0.8);
    scatter(22, ['fern_1'], 0, 0.9, 1.25, 1.1, 0);
    scatter(40, ['grass_1', 'grass_2', 'grass_3'], 0, 0.9, 1.3, 0.85, 0);
    scatter(6, ['mushrooms'], 0, 0.9, 1.2, 1.4, 0);
    // dense border jungle (visual + bounds)
    for (let i = -2; i <= MAP_W + 1; i++) {
      const spots = [[i, -1.7], [i, MAP_H + 0.7], [-1.7, i], [MAP_W + 0.7, i]];
      for (let si = 0; si < spots.length; si++) {
        const [x, y] = spots[si];
        const south = si === 1 || si === 3;
        if (rng() < (south ? 0.65 : 0.16)) continue;
        const frame = ['tree_large_1', 'tree_large_2', 'tree_large_3', 'tree_large_4', 'palm_1'][(rng() * 5) | 0];
        const img = addIso(this, 'env', frame, x + (rng() - 0.5), y + (rng() - 0.5), 1.05 + rng() * 0.35);
        if (rng() < 0.5) img.setFlipX(true);
      }
    }
    // coins + gems
    const coinAt = (x, y, kind) => {
      const frame = kind === 'gem' ? 'gem' : 'coin';
      const img = addIso(this, 'env', frame, x, y, kind === 'gem' ? 0.85 : 0.8);
      img.setDepth(isoY(x, y) + 1);
      const baseY = img.y;
      this.tweens.add({
        targets: img, y: baseY - 9, duration: 750 + rng() * 400,
        yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: rng() * 600
      });
      if (kind === 'coin')
        this.tweens.add({ targets: img, scaleX: 0.08, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.pickups.push({ x, y, kind, img, taken: false });
    };
    for (let i = 0; i < this.pathPoints.length - 1; i++) {
      const [x1, y1] = this.pathPoints[i], [x2, y2] = this.pathPoints[i + 1];
      for (const t of [0.3, 0.65]) {
        const x = x1 + (x2 - x1) * t + (rng() - 0.5) * 0.8;
        const y = y1 + (y2 - y1) * t + (rng() - 0.5) * 0.8;
        if (!this.isWater(x, y)) coinAt(x, y, 'coin');
      }
    }
    [[21.2, 5.6], [26.8, 9.8], [22.8, 18.2], [5.6, 14.6], [12.2, 20.8], [27.5, 23.5]]
      .forEach(([x, y]) => { if (!this.isWater(x, y)) coinAt(x, y, 'coin'); });
    coinAt(20.6, 9.6, 'gem'); coinAt(24.2, 18.8, 'gem'); coinAt(4.6, 10.4, 'gem');
    // ambient particles: falling leaves / pollen
    this.add.particles(0, 0, 'dot', {
      emitZone: { source: new Phaser.Geom.Rectangle(0, 0, 2920, 1660) },
      lifespan: 5200, speedX: { min: -22, max: -6 }, speedY: { min: 10, max: 26 },
      scale: { start: 0.4, end: 0.1 }, alpha: { start: 0.5, end: 0 },
      tint: [0xa8d97a, 0xffe98a, 0x7ac74f], frequency: 420, quantity: 1
    }).setDepth(4000);
  }

  /* ---------------- player ---------------- */
  buildPlayer() {
    let start = { x: this.spawn.x, y: this.spawn.y };
    this.coins = 0; this.score = 0; this.lives = 3; this.hp = 100;
    this.respawn = { x: this.spawn.x, y: this.spawn.y };
    if (this.continueGame && Save.data.continue) {
      const c = Save.data.continue;
      if (c.checkpoint) {
        start = { x: c.checkpoint.x, y: c.checkpoint.y };
        this.respawn = { x: c.checkpoint.x, y: c.checkpoint.y };
        this.checkpointActive = true;
        this.flag.setTint(0xffd76a);
      }
      this.coins = c.coins || 0;
      this.score = c.score || 0;
    }
    this.player = {
      x: start.x, y: start.y, vx: 0, vy: 0, dir: 'nw',
      attackCd: 0, attackT: 0, hurtT: 0, invulnT: 0, stepT: 0, moving: false
    };
    this.playerShadow = this.shadow(start.x, start.y, 0.85);
    const spr = this.add.sprite(isoX(start.x, start.y), isoY(start.x, start.y),
      'kai', 'kai_idle_nw_001');
    const o = originFor('kai_idle_nw_001');
    spr.setOrigin(o[0], o[1]).setScale(SPRITE_SCALE);
    spr.play('kai_idle_nw');
    this.player.sprite = spr;
  }
  syncSprite(ent, bobY) {
    ent.sprite.x = isoX(ent.x, ent.y);
    ent.sprite.y = isoY(ent.x, ent.y) + (bobY || 0);
    ent.sprite.setDepth(isoY(ent.x, ent.y) + 0.5);
    if (ent.shadowImg) {
      ent.shadowImg.x = isoX(ent.x, ent.y);
      ent.shadowImg.y = isoY(ent.x, ent.y) + 4;
      ent.shadowImg.setDepth(isoY(ent.x, ent.y) - 2);
    }
  }
  collide(ent, radius) {
    // world bounds
    ent.x = clamp(ent.x, 0.7, MAP_W - 0.7);
    ent.y = clamp(ent.y, 0.7, MAP_H - 0.7);
    for (const o of this.obstacles) {
      const dx = ent.x - o.x, dy = ent.y - o.y;
      const rr = radius + o.r;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr * rr && d2 > 0.000001) {
        const d = Math.sqrt(d2);
        ent.x = o.x + dx / d * rr;
        ent.y = o.y + dy / d * rr;
      } else if (d2 <= 0.000001) {
        ent.x = o.x + rr;
      }
    }
  }
  tryMove(ent, dx, dy, radius) {
    const ox = ent.x, oy = ent.y;
    ent.x += dx; ent.y += dy;
    if (this.isWater(ent.x, ent.y)) {
      ent.x = ox + dx; ent.y = oy;
      if (this.isWater(ent.x, ent.y)) {
        ent.x = ox; ent.y = oy + dy;
        if (this.isWater(ent.x, ent.y)) { ent.x = ox; ent.y = oy; }
      }
    }
    this.collide(ent, radius);
    if (this.isWater(ent.x, ent.y)) { ent.x = ox; ent.y = oy; }
  }

  /* ---------------- enemies ---------------- */
  buildEnemies() {
    this.enemies = [];
    const spawns = [
      { x: 9.2, y: 13.8 },   // guards chest clearing
      { x: 23.0, y: 18.6 },  // ruins
      { x: 11.8, y: 7.2 }    // north path
    ];
    for (const s of spawns) {
      const spr = this.add.sprite(isoX(s.x, s.y), isoY(s.x, s.y), 'boar', 'boar_idle_sw_001');
      const o = originFor('boar_idle_sw_001');
      spr.setOrigin(o[0], o[1]).setScale(SPRITE_SCALE);
      spr.play('boar_idle_sw');
      const e = {
        x: s.x, y: s.y, homeX: s.x, homeY: s.y, vx: 0, vy: 0, dir: 'sw',
        hp: 3, state: 'patrol', t: Math.random() * 2, tx: s.x, ty: s.y,
        chargeCd: 0, chargeVx: 0, chargeVy: 0, sprite: spr,
        shadowImg: this.shadow(s.x, s.y, 1.05), dead: false, hitCd: 0
      };
      this.enemies.push(e);
    }
    this.boarsDefeated = 0;
  }
  setAnim(ent, who, anim, dir) {
    const key = `${who}_${anim}_${dir}`;
    if (ent.sprite.anims.currentAnim && ent.sprite.anims.currentAnim.key === key &&
        ent.sprite.anims.isPlaying) return;
    ent.sprite.play(key, true);
  }

  /* ---------------- HUD ---------------- */
  buildHUD() {
    const hud = this.add.container(0, 0).setScrollFactor(0).setDepth(10000);
    this.hud = hud;
    // health
    const hpBg = this.add.graphics();
    hpBg.fillStyle(0x000000, 0.45); hpBg.fillRoundedRect(18, 16, 300, 52, 14);
    hpBg.lineStyle(2, 0xd9a441, 0.9); hpBg.strokeRoundedRect(18, 16, 300, 52, 14);
    hud.add(hpBg);
    for (let i = 0; i < 3; i++) {
      const heart = this.add.image(48 + i * 40, 42, 'heart').setScale(0.85);
      hud.add(heart);
    }
    this.livesText = this.add.text(172, 42, '× 3', {
      fontFamily: 'Arial, sans-serif', fontSize: '26px', fontStyle: 'bold', color: '#ffffff',
      stroke: '#0d2b18', strokeThickness: 4
    }).setOrigin(0, 0.5);
    hud.add(this.livesText);
    const barBg = this.add.rectangle(36, 82, 264, 16, 0x2a1408).setOrigin(0, 0.5)
      .setStrokeStyle(2, 0xd9a441);
    this.hpBar = this.add.rectangle(38, 82, 260, 12, 0x58c24a).setOrigin(0, 0.5);
    hud.add([barBg, this.hpBar]);
    // coins / score / time
    const coinIcon = this.add.image(W / 2 - 150, 42, 'env', 'coin');
    const co = originFor('coin');
    coinIcon.setOrigin(co[0], co[1]).setScale(0.42);
    this.coinText = this.add.text(W / 2 - 118, 42, '0', {
      fontFamily: 'Arial, sans-serif', fontSize: '32px', fontStyle: 'bold', color: '#ffd76a',
      stroke: '#0d2b18', strokeThickness: 5
    }).setOrigin(0, 0.5);
    this.scoreText = this.add.text(W / 2 + 30, 42, 'Score 0', {
      fontFamily: 'Arial, sans-serif', fontSize: '26px', fontStyle: 'bold', color: '#ffffff',
      stroke: '#0d2b18', strokeThickness: 4
    }).setOrigin(0, 0.5);
    this.timeText = this.add.text(W / 2, 86, '0:00', {
      fontFamily: 'Arial, sans-serif', fontSize: '22px', fontStyle: 'bold', color: '#cfe8c8',
      stroke: '#0d2b18', strokeThickness: 4
    }).setOrigin(0.5);
    hud.add([coinIcon, this.coinText, this.scoreText, this.timeText]);
    // pause button
    const pauseBtn = this.add.container(W - 56, 48);
    const pg = this.add.graphics();
    pg.fillStyle(0x000000, 0.45); pg.fillCircle(0, 0, 34);
    pg.lineStyle(3, 0xd9a441, 1); pg.strokeCircle(0, 0, 34);
    pg.fillStyle(0xfff7dd, 1); pg.fillRect(-13, -16, 9, 32); pg.fillRect(5, -16, 9, 32);
    pauseBtn.add(pg);
    pauseBtn.setSize(76, 76).setInteractive({ useHandCursor: true });
    pauseBtn.on('pointerdown', () => { AudioSys.init(); this.togglePause(); });
    hud.add(pauseBtn);
    // toast + interact prompt
    this.toastText = this.add.text(W / 2, 140, '', {
      fontFamily: 'Georgia, serif', fontSize: '30px', fontStyle: 'bold', color: '#ffe9a8',
      stroke: '#0d2b18', strokeThickness: 5, align: 'center',
      backgroundColor: 'rgba(10,36,23,0.72)', padding: { x: 18, y: 8 }
    }).setOrigin(0.5).setAlpha(0);
    hud.add(this.toastText);
    this.promptText = this.add.text(W / 2, H - 178, '', {
      fontFamily: 'Arial, sans-serif', fontSize: '26px', fontStyle: 'bold', color: '#ffffff',
      stroke: '#0d2b18', strokeThickness: 5,
      backgroundColor: 'rgba(10,36,23,0.72)', padding: { x: 16, y: 7 }
    }).setOrigin(0.5).setAlpha(0);
    hud.add(this.promptText);
    this.updateHUD();
  }
  updateHUD() {
    this.coinText.setText(String(this.coins));
    this.scoreText.setText('Score ' + this.score);
    this.livesText.setText('× ' + Math.max(0, this.lives));
    const frac = clamp(this.hp / 100, 0, 1);
    this.hpBar.width = 260 * frac;
    this.hpBar.fillColor = frac > 0.5 ? 0x58c24a : (frac > 0.25 ? 0xe8a93c : 0xe8433f);
  }
  toast(msg, dur) {
    this.toastText.setText(msg).setAlpha(1);
    this.tweens.killTweensOf(this.toastText);
    this.tweens.add({
      targets: this.toastText, alpha: 0, delay: dur || 2600, duration: 600
    });
  }

  /* ---------------- touch controls ---------------- */
  buildControls() {
    this.joy = { active: false, id: -1, baseX: 0, baseY: 0, dx: 0, dy: 0, mag: 0 };
    this.btnState = { attack: false, action: false };
    const ui = this.add.container(0, 0).setScrollFactor(0).setDepth(10001);
    this.joyBase = this.add.graphics().setAlpha(0);
    this.joyKnob = this.add.graphics().setAlpha(0);
    ui.add([this.joyBase, this.joyKnob]);
    const mkBtn = (x, y, r, label, key) => {
      const c = this.add.container(x, y);
      const g = this.add.graphics();
      const draw = (down) => {
        g.clear();
        g.fillStyle(down ? 0x2e7d46 : 0x000000, down ? 0.75 : 0.42);
        g.fillCircle(0, 0, r);
        g.lineStyle(3, 0xd9a441, 0.95); g.strokeCircle(0, 0, r);
      };
      draw(false);
      const t = this.add.text(0, 0, label, {
        fontFamily: 'Arial, sans-serif', fontSize: (r > 55 ? 30 : 24) + 'px',
        fontStyle: 'bold', color: '#fff7dd', stroke: '#0d2b18', strokeThickness: 4,
        align: 'center'
      }).setOrigin(0.5);
      c.add([g, t]);
      c.setSize(r * 2, r * 2).setInteractive({ useHandCursor: true });
      c.on('pointerdown', (p) => { AudioSys.init(); this.btnState[key] = true; draw(true); });
      const release = () => { this.btnState[key] = false; draw(false); };
      c.on('pointerup', release);
      c.on('pointerout', release);
      ui.add(c);
      return c;
    };
    this.atkBtn = mkBtn(W - 105, H - 120, 66, '⚔\nATK', 'attack');
    this.actBtn = mkBtn(W - 238, H - 82, 52, '✋\nACT', 'action');
    // joystick: dynamic origin on left side
    this.input.on('pointerdown', (p) => {
      AudioSys.init();
      if (this.state !== 'playing') return;
      if (p.x < W * 0.45 && p.y > H * 0.3 && !this.joy.active) {
        this.joy.active = true; this.joy.id = p.id;
        this.joy.baseX = p.x; this.joy.baseY = p.y;
        this.joy.dx = 0; this.joy.dy = 0; this.joy.mag = 0;
        this.drawJoy();
      }
    });
    this.input.on('pointermove', (p) => {
      if (!this.joy.active || p.id !== this.joy.id) return;
      let dx = p.x - this.joy.baseX, dy = p.y - this.joy.baseY;
      const len = Math.hypot(dx, dy), max = 78;
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      this.joy.dx = dx / max; this.joy.dy = dy / max;
      this.joy.mag = Math.min(1, len / max);
      this.drawJoy();
    });
    const endJoy = (p) => {
      if (this.joy.active && p.id === this.joy.id) {
        this.joy.active = false; this.joy.dx = 0; this.joy.dy = 0; this.joy.mag = 0;
        this.joyBase.setAlpha(0); this.joyKnob.setAlpha(0);
      }
    };
    this.input.on('pointerup', endJoy);
    this.input.on('pointerupoutside', endJoy);
  }
  drawJoy() {
    const { baseX, baseY, dx, dy } = this.joy;
    this.joyBase.clear();
    this.joyBase.fillStyle(0x000000, 0.35); this.joyBase.fillCircle(baseX, baseY, 84);
    this.joyBase.lineStyle(3, 0xd9a441, 0.8); this.joyBase.strokeCircle(baseX, baseY, 84);
    this.joyBase.setAlpha(1);
    this.joyKnob.clear();
    this.joyKnob.fillStyle(0x2e7d46, 0.85);
    this.joyKnob.fillCircle(baseX + dx * 78, baseY + dy * 78, 38);
    this.joyKnob.lineStyle(3, 0xffe9a8, 0.95);
    this.joyKnob.strokeCircle(baseX + dx * 78, baseY + dy * 78, 38);
    this.joyKnob.setAlpha(1);
  }

  /* ---------------- gameplay ---------------- */
  burst(wx, wy, tint, count, speed) {
    const p = this.add.particles(isoX(wx, wy), isoY(wx, wy) - 34, 'dot', {
      speed: { min: speed * 0.4, max: speed }, lifespan: { min: 350, max: 750 },
      scale: { start: 0.55, end: 0 }, alpha: { start: 1, end: 0 },
      tint, emitting: false, blendMode: 'ADD'
    });
    p.setDepth(isoY(wx, wy) + 60);
    p.explode(count);
    this.time.delayedCall(900, () => p.destroy());
  }
  floatText(wx, wy, msg, color) {
    const t = this.add.text(isoX(wx, wy), isoY(wx, wy) - 92, msg, {
      fontFamily: 'Arial, sans-serif', fontSize: '27px', fontStyle: 'bold',
      color: color || '#ffd76a', stroke: '#0d2b18', strokeThickness: 5
    }).setOrigin(0.5).setDepth(isoY(wx, wy) + 80);
    this.tweens.add({
      targets: t, y: t.y - 56, alpha: 0, duration: 1150, ease: 'Cubic.easeOut',
      onComplete: () => t.destroy()
    });
  }
  playerAttack() {
    const p = this.player;
    if (p.attackCd > 0 || p.hurtT > 0) return;
    p.attackCd = 0.48; p.attackT = 0.55;
    AudioSys.sfx('swing');
    this.setAnim(p, 'kai', 'attack', p.dir);
    const [fx, fy] = DIR_VEC[p.dir];
    this.time.delayedCall(190, () => {
      if (this.state !== 'playing') return;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const dx = e.x - p.x, dy = e.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d < 1.35 && (dx * fx + dy * fy) / Math.max(d, 0.001) > 0.25) {
          this.damageBoar(e, fx, fy);
        }
      }
    });
  }
  damageBoar(e, fx, fy) {
    e.hp -= 1;
    AudioSys.sfx('hit');
    this.burst(e.x, e.y, 0xffd76a, 10, 150);
    e.sprite.setTintFill(0xffffff);
    this.time.delayedCall(90, () => { if (e.sprite.active) e.sprite.clearTint(); });
    this.tryMove(e, fx * 0.42, fy * 0.42, 0.42);
    if (e.hp <= 0) {
      e.dead = true; e.state = 'death'; e.t = 0;
      this.boarsDefeated++;
      this.score += 50;
      AudioSys.sfx('boarDie');
      this.floatText(e.x, e.y, '+50', '#ffd76a');
      this.burst(e.x, e.y, 0xffc84d, 22, 220);
      this.setAnim(e, 'boar', 'death', e.dir);
      this.updateHUD();
    } else {
      e.state = 'hurt'; e.t = 0.38;
      AudioSys.sfx('boar');
      this.setAnim(e, 'boar', 'hurt', e.dir);
    }
  }
  damagePlayer(amount, fromX, fromY) {
    const p = this.player;
    if (p.invulnT > 0 || this.state !== 'playing') return;
    this.hp -= amount;
    p.invulnT = 1.1; p.hurtT = 0.42;
    AudioSys.sfx('hurt');
    this.cameras.main.shake(140, 0.006);
    p.sprite.setTintFill(0xff5544);
    this.time.delayedCall(110, () => { if (p.sprite.active) p.sprite.clearTint(); });
    const dx = p.x - fromX, dy = p.y - fromY;
    const d = Math.max(0.2, Math.hypot(dx, dy));
    this.tryMove(p, dx / d * 0.55, dy / d * 0.55, 0.30);
    this.setAnim(p, 'kai', 'hurt', p.dir);
    this.updateHUD();
    if (this.hp <= 0) this.playerDie();
  }
  playerDie() {
    this.lives -= 1;
    this.updateHUD();
    if (this.lives < 0) { this.gameOver(); return; }
    this.state = 'respawning';
    AudioSys.sfx('gameover');
    this.cameras.main.fadeOut(450, 0, 0, 0);
    this.time.delayedCall(520, () => {
      const p = this.player;
      p.x = this.respawn.x; p.y = this.respawn.y;
      p.vx = 0; p.vy = 0; p.invulnT = 1.6; p.hurtT = 0;
      this.hp = 100;
      this.syncSprite(p);
      this.cameras.main.centerOn(p.sprite.x, p.sprite.y);
      this.cameras.main.fadeIn(450, 0, 0, 0);
      this.state = 'playing';
      this.toast('💚 Back on your feet, Kai!', 2000);
      this.updateHUD();
    });
  }
  interact() {
    const p = this.player;
    if (!this.chestOpened && dist2(p.x, p.y, this.chestPos.x, this.chestPos.y) < 1.9 * 1.9) {
      this.chestOpened = true;
      this.chest.setTexture('env', 'chest_open');
      const o = originFor('chest_open');
      this.chest.setOrigin(o[0], o[1]);
      this.coins += 25; this.score += 100;
      AudioSys.sfx('chest');
      this.burst(this.chestPos.x, this.chestPos.y, 0xffd76a, 30, 260);
      this.floatText(this.chestPos.x, this.chestPos.y, '+25 coins!', '#ffd76a');
      this.toast('💰 Treasure found! +25 coins', 2600);
      this.updateHUD();
    }
  }
  completeLevel() {
    if (this.state !== 'playing') return;
    this.state = 'complete';
    const timeBonus = Math.max(0, 300 - Math.floor(this.elapsed) * 2);
    this.score += timeBonus;
    AudioSys.sfx('complete');
    this.burst(this.gatePos.x, this.gatePos.y, 0x9be7ff, 40, 300);
    const result = { score: this.score, coins: this.coins, time: Math.floor(this.elapsed) };
    if (!Save.data.best || result.score > Save.data.best.score) Save.data.best = result;
    Save.data.continue = null;
    Save.store();
    this.updateHUD();
    this.showEndPanel(true, result, timeBonus);
  }
  gameOver() {
    this.state = 'gameover';
    AudioSys.sfx('gameover');
    Save.data.continue = null; Save.store();
    this.showEndPanel(false, { score: this.score, coins: this.coins, time: Math.floor(this.elapsed) }, 0);
  }
  showEndPanel(won, result, timeBonus) {
    const box = this.add.container(0, 0).setScrollFactor(0).setDepth(20000);
    const dim = this.add.rectangle(0, 0, W, H, 0x000000, 0.55).setOrigin(0).setInteractive();
    const p = panel(this, W / 2, H / 2, 620, 470);
    box.add([dim, p]);
    box.add(titleText(this, W / 2, H / 2 - 178,
      won ? '🏆 LEVEL COMPLETE!' : '💀 GAME OVER', 46, won ? '#ffe9a8' : '#ff9a8a'));
    const lines = [
      won ? 'Kai reached the Ancient Gate!' : 'The jungle claims another explorer...',
      '',
      `🪙 Coins: ${result.coins}`,
      `🐗 Boars defeated: ${this.boarsDefeated} / ${this.enemies.length}`,
      `⏱ Time: ${Math.floor(result.time / 60)}:${String(result.time % 60).padStart(2, '0')}` +
        (won ? `   (time bonus +${timeBonus})` : ''),
      `⭐ Score: ${result.score}`
    ];
    box.add(this.add.text(W / 2, H / 2 - 58, lines.join('\n'), {
      fontFamily: 'Arial, sans-serif', fontSize: '27px', color: '#e8f5e0',
      align: 'center', lineSpacing: 9
    }).setOrigin(0.5));
    const again = makeButton(this, W / 2 - 155, H / 2 + 168, 280, 62,
      won ? 'PLAY AGAIN' : 'TRY AGAIN', () => this.scene.restart({ continueGame: false }),
      { fontSize: 26 });
    const menu = makeButton(this, W / 2 + 155, H / 2 + 168, 280, 62, 'MAIN MENU',
      () => this.scene.start('Menu'), { fontSize: 26 });
    box.add([again, menu]);
    this.endBox = box;
  }
  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      const box = this.add.container(0, 0).setScrollFactor(0).setDepth(20000);
      const dim = this.add.rectangle(0, 0, W, H, 0x000000, 0.55).setOrigin(0).setInteractive();
      const p = panel(this, W / 2, H / 2, 520, 540);
      box.add([dim, p, titleText(this, W / 2, H / 2 - 218, '⏸ PAUSED', 44)]);
      const resume = makeButton(this, W / 2, H / 2 - 128, 340, 62, 'RESUME',
        () => this.togglePause(), { fontSize: 27 });
      const mkToggle = (y, label, key) => {
        const t = this.add.text(W / 2 - 190, y, label, {
          fontFamily: 'Georgia, serif', fontSize: '26px', fontStyle: 'bold', color: '#fff7dd'
        }).setOrigin(0, 0.5);
        const btn = makeButton(this, W / 2 + 130, y, 140, 52,
          Save.data.settings[key] ? 'ON' : 'OFF', () => {
            Save.data.settings[key] = !Save.data.settings[key];
            Save.store();
            btn.labelText.setText(Save.data.settings[key] ? 'ON' : 'OFF');
          }, { fontSize: 23 });
        box.add([t, btn]);
      };
      box.add(resume);
      mkToggle(H / 2 - 38, '🎵 Music', 'music');
      mkToggle(H / 2 + 42, '🔊 Sound', 'sound');
      const restart = makeButton(this, W / 2, H / 2 + 138, 340, 62, 'RESTART LEVEL',
        () => this.scene.restart({ continueGame: false }), { fontSize: 27 });
      const menu = makeButton(this, W / 2, H / 2 + 218, 340, 62, 'MAIN MENU',
        () => this.scene.start('Menu'), { fontSize: 27 });
      box.add([restart, menu]);
      this.pauseBox = box;
    } else if (this.state === 'paused') {
      this.state = 'playing';
      if (this.pauseBox) { this.pauseBox.destroy(); this.pauseBox = null; }
    }
  }

  update(time, deltaMs) {
    const dt = Math.min(0.05, deltaMs / 1000);
    if (this.state !== 'playing') return;
    this.elapsed += dt;
    const mm = Math.floor(this.elapsed / 60), ss = Math.floor(this.elapsed % 60);
    this.timeText.setText(mm + ':' + String(ss).padStart(2, '0'));
    const p = this.player;
    p.attackCd = Math.max(0, p.attackCd - dt);
    p.attackT = Math.max(0, p.attackT - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.invulnT = Math.max(0, p.invulnT - dt);
    p.sprite.setAlpha(p.invulnT > 0 && p.hurtT <= 0
      ? (Math.floor(time / 110) % 2 ? 0.45 : 1) : 1);

    // ---- input vector (screen space)
    let sx = 0, sy = 0, run = false;
    if (this.joy.active && this.joy.mag > 0.14) {
      sx = this.joy.dx; sy = this.joy.dy;
      run = this.joy.mag > 0.86;
    }
    const k = this.keys;
    if (k.A.isDown || k.LEFT.isDown) sx -= 1;
    if (k.D.isDown || k.RIGHT.isDown) sx += 1;
    if (k.W.isDown || k.UP.isDown) sy -= 1;
    if (k.S.isDown || k.DOWN.isDown) sy += 1;
    if (k.SHIFT.isDown) run = true;
    const slen = Math.hypot(sx, sy);
    // screen -> logical: vx = sx/2 + sy, vy = sy - sx/2
    let vx = 0, vy = 0;
    if (slen > 0.01) {
      const nsx = sx / Math.max(1, slen), nsy = sy / Math.max(1, slen);
      vx = nsx / 2 + nsy; vy = nsy - nsx / 2;
      const vl = Math.hypot(vx, vy); vx /= vl; vy /= vl;
    }
    const speed = run ? 5.3 : 3.25;
    const accel = slen > 0.01 ? 14 : 18;
    p.vx += clamp(vx * speed - p.vx, -accel * dt * speed, accel * dt * speed);
    p.vy += clamp(vy * speed - p.vy, -accel * dt * speed, accel * dt * speed);
    if (slen <= 0.01 && Math.hypot(p.vx, p.vy) < 0.12) { p.vx = 0; p.vy = 0; }
    p.moving = Math.hypot(p.vx, p.vy) > 0.35;
    if (p.hurtT <= 0) this.tryMove(p, p.vx * dt, p.vy * dt, 0.30);
    if (p.moving) p.dir = dirFromVelocity(p.vx, p.vy, p.dir);
    p.shadowImg = this.playerShadow;
    this.syncSprite(p);
    // animation state
    if (p.hurtT > 0) this.setAnim(p, 'kai', 'hurt', p.dir);
    else if (p.attackT > 0) this.setAnim(p, 'kai', 'attack', p.dir);
    else if (p.moving) this.setAnim(p, 'kai', run ? 'run' : 'walk', p.dir);
    else this.setAnim(p, 'kai', 'idle', p.dir);
    if (p.moving) {
      p.stepT -= dt;
      if (p.stepT <= 0) { p.stepT = run ? 0.27 : 0.38; AudioSys.sfx('step'); }
    }
    // attack / action input
    if (this.btnState.attack || Phaser.Input.Keyboard.JustDown(k.SPACE) ||
        Phaser.Input.Keyboard.JustDown(k.J)) this.playerAttack();
    if (this.btnState.action || Phaser.Input.Keyboard.JustDown(k.E) ||
        Phaser.Input.Keyboard.JustDown(k.K)) this.interact();
    // interact prompt
    const nearChest = !this.chestOpened &&
      dist2(p.x, p.y, this.chestPos.x, this.chestPos.y) < 1.9 * 1.9;
    this.promptText.setAlpha(nearChest ? 1 : 0);
    if (nearChest) this.promptText.setText('✋ Tap ACT to open the treasure chest');
    // pickups
    for (const pk of this.pickups) {
      if (pk.taken) continue;
      if (dist2(p.x, p.y, pk.x, pk.y) < 0.62 * 0.62) {
        pk.taken = true;
        this.tweens.killTweensOf(pk.img);
        pk.img.destroy();
        if (pk.kind === 'gem') {
          this.coins += 10; this.score += 50;
          AudioSys.sfx('gem');
          this.floatText(pk.x, pk.y, '+10 💎', '#8ef2e8');
          this.burst(pk.x, pk.y, 0x5fe8dc, 16, 190);
        } else {
          this.coins += 1; this.score += 10;
          AudioSys.sfx('coin');
          this.floatText(pk.x, pk.y, '+1', '#ffd76a');
          this.burst(pk.x, pk.y, 0xffd76a, 7, 130);
        }
        this.updateHUD();
      }
    }
    // checkpoint
    if (!this.checkpointActive &&
        dist2(p.x, p.y, this.checkpointPos.x, this.checkpointPos.y) < 1.05 * 1.05) {
      this.checkpointActive = true;
      this.respawn = { x: this.checkpointPos.x, y: this.checkpointPos.y + 0.8 };
      this.flag.setTint(0xffd76a);
      AudioSys.sfx('checkpoint');
      this.burst(this.checkpointPos.x, this.checkpointPos.y, 0xffd76a, 24, 240);
      this.toast('🚩 Checkpoint reached!', 2400);
      Save.data.continue = {
        checkpoint: { x: this.respawn.x, y: this.respawn.y },
        coins: this.coins, score: this.score
      };
      Save.store();
    }
    // gate
    if (dist2(p.x, p.y, this.gatePos.x, this.gatePos.y + 0.9) < 1.15 * 1.15)
      this.completeLevel();
    // enemies
    for (const e of this.enemies) this.updateBoar(e, dt);
  }

  updateBoar(e, dt) {
    const p = this.player;
    e.t -= dt;
    e.chargeCd = Math.max(0, e.chargeCd - dt);
    e.hitCd = Math.max(0, e.hitCd - dt);
    const dx = p.x - e.x, dy = p.y - e.y;
    const d = Math.hypot(dx, dy);
    let mvx = 0, mvy = 0, anim = 'idle';
    if (e.dead) {
      if (e.t < -1.6 && e.sprite.alpha > 0) {
        e.sprite.setAlpha(Math.max(0, e.sprite.alpha - dt * 0.7));
        e.shadowImg.setAlpha(e.sprite.alpha * 0.8);
      }
      this.syncSprite(e);
      return;
    }
    switch (e.state) {
      case 'hurt':
        anim = 'hurt';
        if (e.t <= 0) e.state = 'chase';
        break;
      case 'telegraph':
        anim = 'idle';
        e.sprite.x = isoX(e.x, e.y) + (Math.random() - 0.5) * 3;
        if (e.t <= 0) {
          e.state = 'charge'; e.t = 0.72;
          const dd = Math.max(0.3, d);
          e.chargeVx = dx / dd * 5.4; e.chargeVy = dy / dd * 5.4;
          e.dir = dirFromVelocity(e.chargeVx, e.chargeVy, e.dir);
          AudioSys.sfx('boar');
        }
        break;
      case 'charge':
        anim = 'charge';
        mvx = e.chargeVx; mvy = e.chargeVy;
        if (e.t <= 0) { e.state = 'chase'; e.chargeCd = 2.6; }
        break;
      case 'chase': {
        anim = 'walk';
        if (d > 8.5) { e.state = 'patrol'; break; }
        if (d < 4.6 && d > 1.1 && e.chargeCd <= 0) {
          e.state = 'telegraph'; e.t = 0.45;
          e.dir = dirFromVelocity(dx, dy, e.dir);
          break;
        }
        if (d > 0.75) { mvx = dx / d * 2.45; mvy = dy / d * 2.45; }
        else anim = 'idle';
        break;
      }
      default: { // patrol
        if (d < 6.2) { e.state = 'chase'; break; }
        const tx = e.tx - e.x, ty = e.ty - e.y;
        const td = Math.hypot(tx, ty);
        if (td < 0.35 || e.t <= 0) {
          const a = Math.random() * (Math.PI * 2), r = 1 + Math.random() * 2.2;
          e.tx = clamp(e.homeX + Math.cos(a) * r, 1, MAP_W - 1);
          e.ty = clamp(e.homeY + Math.sin(a) * r, 1, MAP_H - 1);
          e.t = 3.5;
          if (this.isWater(e.tx, e.ty)) { e.tx = e.homeX; e.ty = e.homeY; }
        } else {
          mvx = tx / td * 1.15; mvy = ty / td * 1.15;
          anim = 'walk';
        }
      }
    }
    if (mvx !== 0 || mvy !== 0) {
      this.tryMove(e, mvx * dt, mvy * dt, 0.42);
      e.dir = dirFromVelocity(mvx, mvy, e.dir);
      if (anim === 'idle') anim = 'walk';
    }
    this.setAnim(e, 'boar', anim, e.dir);
    this.syncSprite(e);
    // contact damage
    if (d < 0.78 && e.hitCd <= 0 && this.state === 'playing') {
      e.hitCd = 1.0;
      this.damagePlayer(e.state === 'charge' ? 22 : 14, e.x, e.y);
    }
  }
}

/* ---------------------------------------------------------- boot */
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W, height: H,
  backgroundColor: '#0a2417',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: true, roundPixels: false },
  fps: { target: 60 },
  scene: [BootScene, MenuScene, GameScene]
});
window.LJ = {
  game,
  scene: null,
  start: () => game.scene.start('Game', { continueGame: false }),
  state: () => {
    const s = window.LJ.scene;
    if (!s || !s.player) return null;
    return {
      state: s.state, x: s.player.x, y: s.player.y, dir: s.player.dir,
      hp: s.hp, coins: s.coins, score: s.score, lives: s.lives,
      enemies: s.enemies.map(e => ({ x: e.x, y: e.y, hp: e.hp, state: e.state, dead: e.dead }))
    };
  },
  teleport: (x, y) => {
    const s = window.LJ.scene;
    if (s && s.player) { s.player.x = x; s.player.y = y; s.syncSprite(s.player); }
  }
};
