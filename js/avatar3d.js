// ============================================================
// 唐泽立 · 卡通 3D 虚拟分身
// Three.js 程序化建模：短寸头 + 方框眼镜 + 白T + 深色开衫 + K线徽章
// v2 细节升级：眼镜/挂绳工牌/发型过渡/更柔和脸型，参考本人证件照
// 支持：拖动旋转 / 点击互动 / 说话口型 / 眨眼 / 挥手 / 呼吸待机
// ============================================================
import * as THREE from '../vendor/three.module.min.js';

export function createAvatar(container, opts = {}) {
  const state = {
    talking: false,
    waving: 0,        // 剩余挥手时间
    spin: 0,          // 点击触发的旋转冲量
    blinkTimer: 2.5,
    blinkPhase: 0,
    mouthOpen: 0,
    targetMouth: 0,
    dragRotY: 0,
    dragRotX: 0,
    velY: 0,
    pointerNDC: { x: 0, y: 0 },
    disposed: false,
  };

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 1.35, 6.4);
  camera.lookAt(0, 1.05, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.style.cursor = 'grab';

  // ---------- 灯光 ----------
  scene.add(new THREE.AmbientLight(0x8899bb, 0.85));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(2.5, 4, 3.5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x38e1ff, 1.1);
  rim.position.set(-3, 2.2, -2.5);
  scene.add(rim);
  const fill = new THREE.PointLight(0xff4d8d, 0.55, 12);
  fill.position.set(-1.6, 0.6, 2.4);
  scene.add(fill);

  // ---------- 材质 ----------
  const M = {
    skin:  new THREE.MeshStandardMaterial({ color: 0xf2c49b, roughness: 0.62 }),
    skinD: new THREE.MeshStandardMaterial({ color: 0xe0a87e, roughness: 0.7 }),
    hair:  new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.42, metalness: 0.15 }),
    fade:  new THREE.MeshStandardMaterial({ color: 0x3a3b42, roughness: 0.6, metalness: 0.08 }),
    fadeLight: new THREE.MeshStandardMaterial({ color: 0x585a63, roughness: 0.7, transparent: true, opacity: 0.85 }),
    shirt: new THREE.MeshStandardMaterial({ color: 0xf5f7fa, roughness: 0.8 }),
    jacket:new THREE.MeshStandardMaterial({ color: 0x232a3d, roughness: 0.55, metalness: 0.2 }),
    trim:  new THREE.MeshStandardMaterial({ color: 0x38e1ff, roughness: 0.3, emissive: 0x0a4b5e, emissiveIntensity: 0.9 }),
    eyeW:  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 }),
    pupil: new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.2 }),
    brow:  new THREE.MeshStandardMaterial({ color: 0x1a1b20, roughness: 0.5 }),
    mouth: new THREE.MeshStandardMaterial({ color: 0x8c4a3c, roughness: 0.6 }),
    blush: new THREE.MeshStandardMaterial({ color: 0xf0a08a, roughness: 0.9, transparent: true, opacity: 0.55 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x1d2433, roughness: 0.25, metalness: 0.7 }),
    lens:  new THREE.MeshStandardMaterial({ color: 0x9fdcff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.16 }),
    lanyard: new THREE.MeshStandardMaterial({ color: 0x38e1ff, roughness: 0.5, emissive: 0x0a3b4a, emissiveIntensity: 0.6 }),
    card:  new THREE.MeshStandardMaterial({ color: 0xeef3fb, roughness: 0.5 }),
    candleUp: new THREE.MeshStandardMaterial({ color: 0xff5d6c, roughness: 0.4, emissive: 0x5a1015, emissiveIntensity: 0.5 }),
    candleDn: new THREE.MeshStandardMaterial({ color: 0x2ee6a8, roughness: 0.4, emissive: 0x0a4530, emissiveIntensity: 0.5 }),
  };

  const root = new THREE.Group();      // 整体（拖动旋转作用于它）
  const body = new THREE.Group();      // 身体（呼吸起伏）
  const headG = new THREE.Group();     // 头部（点头/看向鼠标）
  root.add(body);
  scene.add(root);

  // ---------- 身体：白T + 两侧开衫 ----------
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 0.75, 8, 24), M.shirt);
  torso.position.y = 0.62;
  torso.scale.set(1, 1, 0.82);
  body.add(torso);

  // 开衫：左右两片，各覆盖一侧（前襟敞开露出白T）
  // CylinderGeometry theta 从 +Z 起算；左片中心约 +110°，右片约 -110°
  const jacketGeo = new THREE.CylinderGeometry(0.66, 0.7, 1.35, 24, 1, true, Math.PI * 0.28, Math.PI * 0.5);
  const jL = new THREE.Mesh(jacketGeo, new THREE.MeshStandardMaterial({
    color: 0x232a3d, roughness: 0.55, metalness: 0.2, side: THREE.DoubleSide }));
  jL.position.y = 0.6; jL.scale.set(1, 1, 0.85);
  const jR = new THREE.Mesh(
    new THREE.CylinderGeometry(0.66, 0.7, 1.35, 24, 1, true, -Math.PI * 0.78, Math.PI * 0.5),
    jL.material);
  jR.position.y = 0.6; jR.scale.set(1, 1, 0.85);
  body.add(jL, jR);

  // 领口发光条（科技感点缀）
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 10, 40, Math.PI * 1.25), M.trim);
  collar.position.set(0, 1.18, 0.08);
  collar.rotation.set(Math.PI / 2.15, 0, Math.PI * -0.12);
  body.add(collar);

  // 胸前工牌（挂绳 + 卡片 + K线小图标）——量化产品人的身份标识
  const badgeG = new THREE.Group();
  const card = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.02), M.card);
  badgeG.add(card);
  const cardTop = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.022), M.jacket);
  cardTop.position.y = 0.135;
  badgeG.add(cardTop);
  // K 线蜡烛图：三根小蜡烛（红涨绿跌）
  const candleSpecs = [
    { x: -0.07, h: 0.10, y: -0.02, up: true },
    { x: 0.0,   h: 0.16, y: 0.01,  up: true },
    { x: 0.07,  h: 0.07, y: -0.05, up: false },
  ];
  for (const c of candleSpecs) {
    const bodyC = new THREE.Mesh(new THREE.BoxGeometry(0.035, c.h, 0.012), c.up ? M.candleUp : M.candleDn);
    bodyC.position.set(c.x, c.y, 0.016);
    const wick = new THREE.Mesh(new THREE.BoxGeometry(0.008, c.h + 0.06, 0.01), c.up ? M.candleUp : M.candleDn);
    wick.position.set(c.x, c.y, 0.014);
    badgeG.add(bodyC, wick);
  }
  badgeG.position.set(-0.3, 0.78, 0.52);
  badgeG.rotation.x = -0.06;
  body.add(badgeG);
  // 挂绳：两条从领口到工牌的细带
  for (const s of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.5, 8), M.lanyard);
    strap.position.set(-0.3 + 0.09 * s, 1.06, 0.5);
    strap.rotation.z = s * 0.32;
    strap.rotation.x = -0.1;
    body.add(strap);
  }

  // ---------- 手臂 ----------
  function makeArm(side) {
    const g = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.42, 6, 16), M.jacket);
    upper.position.y = -0.28;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 16), M.skin);
    hand.position.y = -0.62;
    g.add(upper, hand);
    g.position.set(0.66 * side, 1.12, 0);
    g.rotation.z = side * 0.22;
    body.add(g);
    return g;
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // ---------- 头部 ----------
  headG.position.y = 1.62;
  body.add(headG);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.58, 48, 40), M.skin);
  head.scale.set(0.96, 1.0, 0.9);
  headG.add(head);
  // 下颌微收（脸型更接近本人的方圆脸）
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 24), M.skin);
  jaw.position.set(0, -0.22, 0.04);
  jaw.scale.set(0.88, 0.72, 0.82);
  headG.add(jaw);

  // 耳朵
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), M.skinD);
    ear.position.set(0.55 * s, -0.02, 0);
    ear.scale.set(0.55, 1, 0.75);
    headG.add(ear);
  }

  // ===== 发型 v3：参考高清蓝底照 —— 顶部蓬松短碎发 + 两侧渐变铲青(fade) =====
  // 球面 phi: 0=+X, π/2=+Z(正面)。前脸开口 phi∈[0.18π, 0.82π]

  // 后脑/两侧上层：深色主发体（比旧版更厚、更高，制造蓬松感）
  const hairSide = new THREE.Mesh(
    new THREE.SphereGeometry(0.615, 48, 32, Math.PI * 0.80, Math.PI * 1.40, 0, Math.PI * 0.46), M.hair);
  hairSide.scale.set(0.97, 1.10, 0.95);
  hairSide.position.y = 0.055;
  headG.add(hairSide);

  // 顶部蓬松层：更大的半径 + 拉高，覆盖整个头顶（θ 到 0.34π）
  const hairTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.635, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.34), M.hair);
  hairTop.scale.set(0.96, 1.12, 0.94);
  hairTop.position.y = 0.075;
  headG.add(hairTop);

  // 顶部碎发纹理：几簇微微凸起的小发块，打破光滑球面（照片顶部是碎发不是平头）
  const tufts = [
    { x: 0.00, z: 0.10, r: 0.16, sy: 0.55 },
    { x: -0.20, z: 0.05, r: 0.13, sy: 0.5 },
    { x: 0.20, z: 0.05, r: 0.13, sy: 0.5 },
    { x: -0.10, z: -0.18, r: 0.14, sy: 0.5 },
    { x: 0.12, z: -0.16, r: 0.14, sy: 0.5 },
    { x: 0.00, z: 0.28, r: 0.11, sy: 0.42 },
  ];
  for (const t of tufts) {
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(t.r, 16, 12), M.hair);
    tuft.position.set(t.x, 0.66 + t.sy * 0.06, t.z);
    tuft.scale.set(1, t.sy, 1);
    headG.add(tuft);
  }

  // 前发际线：略微下压的自然弧（照片中发际线平整偏低）
  const hairline = new THREE.Mesh(
    new THREE.SphereGeometry(0.618, 32, 8, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.30, Math.PI * 0.06), M.hair);
  hairline.scale.set(0.96, 1.10, 0.94);
  hairline.position.y = 0.06;
  headG.add(hairline);

  // 两侧渐变铲青：上层深灰 -> 下层浅灰半透明，模拟理发店 fade 渐变
  for (const s of [-1, 1]) {
    // 中层过渡（深灰）
    const midFade = new THREE.Mesh(
      new THREE.SphereGeometry(0.593, 24, 12, s > 0 ? -Math.PI * 0.16 : Math.PI * 0.80, Math.PI * 0.36, Math.PI * 0.34, Math.PI * 0.16), M.fade);
    midFade.scale.set(0.96, 1.04, 0.93);
    midFade.position.y = 0.03;
    headG.add(midFade);
    // 下层浅渐变（贴近皮肤）
    const lowFade = new THREE.Mesh(
      new THREE.SphereGeometry(0.588, 24, 12, s > 0 ? -Math.PI * 0.14 : Math.PI * 0.82, Math.PI * 0.32, Math.PI * 0.46, Math.PI * 0.10), M.fadeLight);
    lowFade.scale.set(0.96, 1.02, 0.93);
    lowFade.position.y = 0.02;
    headG.add(lowFade);
    // 极短鬓角点（照片鬓角剃得很短，只留一点）
    const sideburn = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.07), M.fade);
    sideburn.position.set(0.545 * s, 0.06, 0.14);
    sideburn.rotation.z = s * -0.05;
    headG.add(sideburn);
  }

  // 眉毛（浓眉）
  const brows = [];
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.045, 0.05), M.brow);
    b.position.set(0.21 * s, 0.17, 0.5);
    b.rotation.z = s * -0.08;
    headG.add(b);
    brows.push(b);
  }

  // 眼睛（白眼球+瞳孔，可眨）
  const eyes = [];
  for (const s of [-1, 1]) {
    const eg = new THREE.Group();
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 16), M.eyeW);
    white.scale.set(1, 1.15, 0.55);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), M.pupil);
    pupil.position.z = 0.055;
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), M.eyeW);
    spark.position.set(0.018, 0.02, 0.09);
    eg.add(white, pupil, spark);
    eg.position.set(0.21 * s, 0.04, 0.47);
    headG.add(eg);
    eyes.push({ g: eg, pupil });
  }

  // 鼻子
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 12), M.skinD);
  nose.position.set(0, -0.09, 0.55);
  nose.scale.set(0.8, 1, 0.7);
  headG.add(nose);

  // ---------- 方框眼镜（产品经理气质 + 科技感细边） ----------
  const glassesG = new THREE.Group();
  const frameMat = M.glass;
  for (const s of [-1, 1]) {
    // 镜框：圆角矩形用 Torus 拉伸近似 -> 用四根细条拼方框
    const rim = new THREE.Group();
    const fw = 0.26, fh = 0.2, t = 0.018;
    const top = new THREE.Mesh(new THREE.BoxGeometry(fw, t, t), frameMat);
    top.position.y = fh / 2;
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(fw, t, t), frameMat);
    bottom.position.y = -fh / 2;
    const left = new THREE.Mesh(new THREE.BoxGeometry(t, fh, t), frameMat);
    left.position.x = -fw / 2;
    const right = new THREE.Mesh(new THREE.BoxGeometry(t, fh, t), frameMat);
    right.position.x = fw / 2;
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(fw - t, fh - t), M.lens);
    rim.add(top, bottom, left, right, lens);
    rim.position.set(0.21 * s, 0.045, 0.545);
    glassesG.add(rim);
    // 镜腿
    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.42), frameMat);
    temple.position.set(0.345 * s, 0.075, 0.34);
    temple.rotation.y = s * -0.12;
    glassesG.add(temple);
  }
  // 鼻梁
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.02), frameMat);
  bridge.position.set(0, 0.075, 0.55);
  glassesG.add(bridge);
  headG.add(glassesG);

  // 腮红
  for (const s of [-1, 1]) {
    const bl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), M.blush);
    bl.position.set(0.33 * s, -0.13, 0.44);
    bl.scale.set(1, 0.6, 0.4);
    headG.add(bl);
  }

  // 嘴巴（说话时开合）
  const mouthG = new THREE.Group();
  mouthG.position.set(0, -0.26, 0.5);
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 14), M.mouth);
  mouth.scale.set(1.15, 0.32, 0.45);
  mouthG.add(mouth);
  headG.add(mouthG);

  // 微笑弧线（静息时显示）
  const smileCurve = new THREE.EllipseCurve(0, 0, 0.11, 0.05, Math.PI * 1.15, Math.PI * 1.85, false, 0);
  const smilePts = smileCurve.getPoints(24).map(p => new THREE.Vector3(p.x, p.y, 0));
  const smile = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(smilePts),
    new THREE.LineBasicMaterial({ color: 0x8c4a3c, linewidth: 2 }));
  smile.position.set(0, -0.235, 0.545);
  headG.add(smile);

  // ---------- 科技底座光环 ----------
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.022, 10, 80), M.trim);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.28;
  root.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.012, 8, 80),
    new THREE.MeshStandardMaterial({ color: 0xff4d8d, emissive: 0x7a1030, emissiveIntensity: 1.2, transparent: true, opacity: 0.7 }));
  ring2.rotation.x = Math.PI / 2;
  ring2.position.y = -0.28;
  root.add(ring2);

  // 漂浮粒子
  const pGeo = new THREE.BufferGeometry();
  const N = 60;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 1.1 + Math.random() * 0.9;
    pos[i*3] = Math.cos(a) * r;
    pos[i*3+1] = Math.random() * 2.6 - 0.3;
    pos[i*3+2] = Math.sin(a) * r;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
    color: 0x38e1ff, size: 0.035, transparent: true, opacity: 0.8 }));
  root.add(particles);

  // ---------- 交互 ----------
  const el = renderer.domElement;
  let dragging = false, lastX = 0, lastY = 0, downX = 0, downY = 0, moved = 0;

  el.addEventListener('pointerdown', e => {
    dragging = true; moved = 0;
    lastX = downX = e.clientX; lastY = downY = e.clientY;
    el.setPointerCapture(e.pointerId);
    el.style.cursor = 'grabbing';
  });
  el.addEventListener('pointermove', e => {
    const rect = el.getBoundingClientRect();
    state.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    state.pointerNDC.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    moved += Math.abs(dx) + Math.abs(dy);
    state.dragRotY += dx * 0.008;
    state.dragRotX = THREE.MathUtils.clamp(state.dragRotX + dy * 0.004, -0.35, 0.35);
    state.velY = dx * 0.008;
    lastX = e.clientX; lastY = e.clientY;
  });
  el.addEventListener('pointerup', e => {
    dragging = false;
    el.style.cursor = 'grab';
    if (moved < 6 && opts.onTap) opts.onTap();   // 视为点击
  });
  el.addEventListener('pointerleave', () => { state.pointerNDC.x = 0; state.pointerNDC.y = 0; });

  // ---------- 尺寸 ----------
  function resize() {
    const w = container.clientWidth || 300;
    const h = container.clientHeight || 380;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  // ---------- 动画循环 ----------
  const clock = new THREE.Clock();
  let raf = 0;
  function tick() {
    if (state.disposed) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    // 惯性 & 回正
    if (!dragging) {
      state.dragRotY += state.velY;
      state.velY *= 0.94;
      state.dragRotY *= 0.985;                    // 缓慢回到正面
      state.dragRotX *= 0.96;
    }
    // 点击旋转冲量
    if (state.spin > 0) {
      state.dragRotY += dt * 9 * state.spin;
      state.spin = Math.max(0, state.spin - dt * 1.4);
    }
    root.rotation.y = state.dragRotY + Math.sin(t * 0.4) * 0.06;
    root.rotation.x = state.dragRotX;

    // 呼吸
    body.position.y = Math.sin(t * 1.6) * 0.03;
    body.scale.y = 1 + Math.sin(t * 1.6) * 0.006;

    // 头部跟随鼠标（轻微）
    headG.rotation.y = THREE.MathUtils.lerp(headG.rotation.y, state.pointerNDC.x * 0.35, 0.08);
    headG.rotation.x = THREE.MathUtils.lerp(headG.rotation.x, -state.pointerNDC.y * 0.18 + (state.talking ? Math.sin(t * 5) * 0.03 : 0), 0.08);
    for (const e of eyes) {
      e.pupil.position.x = state.pointerNDC.x * 0.02;
      e.pupil.position.y = state.pointerNDC.y * 0.015;
    }

    // 眨眼
    state.blinkTimer -= dt;
    if (state.blinkTimer <= 0) { state.blinkPhase = 0.22; state.blinkTimer = 2 + Math.random() * 3; }
    if (state.blinkPhase > 0) {
      state.blinkPhase -= dt;
      const k = Math.sin((1 - state.blinkPhase / 0.22) * Math.PI);
      for (const e of eyes) e.g.scale.y = 1 - k * 0.92;
    } else {
      for (const e of eyes) e.g.scale.y = 1;
    }

    // 口型
    state.targetMouth = state.talking ? (0.35 + Math.abs(Math.sin(t * 11)) * 0.65) : 0;
    state.mouthOpen = THREE.MathUtils.lerp(state.mouthOpen, state.targetMouth, 0.35);
    mouth.scale.y = 0.32 + state.mouthOpen * 1.15;
    mouth.scale.x = 1.15 - state.mouthOpen * 0.25;
    smile.visible = state.mouthOpen < 0.12;

    // 挥手
    if (state.waving > 0) {
      state.waving -= dt;
      const k = Math.min(1, state.waving);
      armR.rotation.z = 0.22 + k * (2.2 + Math.sin(t * 10) * 0.35);
      brows[1].position.y = 0.17 + k * 0.03;
    } else {
      armR.rotation.z = THREE.MathUtils.lerp(armR.rotation.z, 0.22 + Math.sin(t * 1.6) * 0.03, 0.1);
      brows[1].position.y = 0.17;
    }
    armL.rotation.z = -0.22 - Math.sin(t * 1.6) * 0.03;

    // 光环 & 粒子
    ring.rotation.z = t * 0.5;
    ring2.rotation.z = -t * 0.3;
    particles.rotation.y = t * 0.12;
    particles.material.opacity = 0.5 + Math.sin(t * 2) * 0.3;

    renderer.render(scene, camera);
  }
  tick();

  // ---------- 对外 API ----------
  return {
    setTalking(v) { state.talking = !!v; },
    wave(sec = 1.6) { state.waving = sec; },
    spinOnce() { state.spin = 1; },
    nod() { state.dragRotX = 0.25; },
    dispose() {
      state.disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      container.removeChild(renderer.domElement);
    },
  };
}
