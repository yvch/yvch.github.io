/* global p5 */
"use strict";

// 球形“悬浮相册”
// - WebGL 3D 空间里随机分布的图片面片
// - 鼠标拖拽旋转（yaw / pitch）
// - 滚轮缩放（camera z）
// - Billboard：每张图片始终朝向镜头
// - 半径越大（离中心越远）透明度越低

const IMAGE_PATHS = [
  "/images/logo.png",
  "/posts/c63dd0cb/bilibili.jpg",
  "/posts/c63dd0cb/cook.jpg",
];

/** @type {p5.Image[]} */
let textures = [];
let items = [];

let yaw = 0;
let pitch = 0;
let zoomZ = 720;

const MIN_R = 90;
const MAX_R = 320;

function preload() {
  // 如果某些图片加载失败，用占位图保证演示可运行
  textures = new Array(IMAGE_PATHS.length);

  for (let i = 0; i < IMAGE_PATHS.length; i += 1) {
    const path = IMAGE_PATHS[i];
    textures[i] = loadImage(
      path,
      (img) => {
        textures[i] = img;
      },
      () => {
        textures[i] = makePlaceholderTexture(i);
      },
    );
  }
}

function setup() {
  const canvas = createCanvas(windowWidth, windowHeight, WEBGL);
  canvas.parent("app");
  pixelDensity(1);

  // 让透明叠加更顺滑
  smooth();
  noStroke();

  // 构造足够数量的“相册卡片”
  const targetCount = 48;
  for (let i = 0; i < targetCount; i += 1) {
    const tex = textures[i % textures.length];
    items.push(makeItem(i, tex));
  }
}

function draw() {
  background(6, 7, 10);

  // 轻微的环境光 + 高光，让画面更“漂浮”
  ambientLight(120);
  directionalLight(160, 160, 160, -0.2, 0.6, -1);

  // 相机：固定朝向原点
  const z = constrain(zoomZ, 240, 1600);
  camera(0, 0, z, 0, 0, 0, 0, 1, 0);

  // 全局旋转（用户拖拽控制）
  rotateY(yaw);
  rotateX(pitch);

  // 为 alpha 混合进行近似排序：先画远处，再画近处
  const ordered = items
    .map((it) => {
      const v = rotateVecYX(it.pos, yaw, pitch);
      return { it, depth: v.z };
    })
    .sort((a, b) => a.depth - b.depth);

  for (const { it } of ordered) {
    drawItem(it);
  }

  // 暗角（2D HUD 层）
  drawVignette();
}

function makeItem(seed, tex) {
  // 均匀随机方向
  const u = random();
  const v = random();
  const theta = TWO_PI * u;
  const phi = acos(2 * v - 1);

  // 半径：离中心越远越透明（也更“漂浮”）
  const r = random(MIN_R, MAX_R);

  const x = r * sin(phi) * cos(theta);
  const y = r * cos(phi);
  const z = r * sin(phi) * sin(theta);

  // 卡片尺寸：略随机，避免过于整齐
  const base = random(70, 120);
  const aspect = tex && tex.width && tex.height ? tex.width / tex.height : random(0.8, 1.6);
  const w = base * aspect;
  const h = base;

  return {
    seed,
    tex,
    r,
    pos: createVector(x, y, z),
    w,
    h,
  };
}

function makePlaceholderTexture(idx) {
  const g = createGraphics(512, 512);
  g.noStroke();

  // 深色底 + 轻微噪声
  g.background(10);
  g.fill(255, 255, 255, 18);
  for (let i = 0; i < 1100; i += 1) {
    g.circle(random(512), random(512), random(1, 3));
  }

  // 边框
  g.fill(255, 255, 255, 26);
  g.rect(22, 22, 468, 468, 22);

  // 文本
  g.fill(255, 255, 255, 210);
  g.textAlign(CENTER, CENTER);
  g.textSize(22);
  g.text(`Image ${idx + 1}`, 256, 256);

  return g;
}

function drawItem(it) {
  push();
  translate(it.pos.x, it.pos.y, it.pos.z);

  // Billboard：抵消全局旋转，让面片始终面向镜头
  rotateX(-pitch);
  rotateY(-yaw);

  // 透明度：半径越大越透明
  const alpha = map(it.r, MIN_R, MAX_R, 255, 52);
  tint(255, alpha);

  // “漂浮感”：轻微呼吸
  const t = frameCount * 0.02 + it.seed * 1.7;
  const breathe = 1 + 0.04 * sin(t);
  scale(breathe);

  if (it.tex) {
    texture(it.tex);
  }

  // 轻微发光边缘（先画一层半透明底板）
  push();
  noStroke();
  fill(255, 255, 255, 10);
  plane(it.w * 1.06, it.h * 1.06);
  pop();

  // 图片面片
  plane(it.w, it.h);
  pop();
}

function drawVignette() {
  push();
  resetMatrix();
  translate(-width / 2, -height / 2, 0);
  noStroke();

  // 用几层半透明矩形叠加模拟暗角
  const layers = 14;
  for (let i = 0; i < layers; i += 1) {
    const k = i / (layers - 1);
    const a = 18 * k;
    fill(0, 0, 0, a);
    rect(-k * 40, -k * 40, width + k * 80, height + k * 80, 24);
  }

  pop();
}

function rotateVecYX(vec, y, x) {
  // 先绕 Y，再绕 X（和 draw 中 rotateY/rotateX 一致）
  const cy = cos(y);
  const sy = sin(y);
  const cx = cos(x);
  const sx = sin(x);

  // Y 旋转
  const x1 = vec.x * cy + vec.z * sy;
  const z1 = -vec.x * sy + vec.z * cy;

  // X 旋转
  const y2 = vec.y * cx - z1 * sx;
  const z2 = vec.y * sx + z1 * cx;

  return { x: x1, y: y2, z: z2 };
}

function mouseDragged() {
  yaw += movedX * 0.005;
  pitch += movedY * 0.005;
  pitch = constrain(pitch, -PI / 2 + 0.02, PI / 2 - 0.02);
  return false;
}

function touchMoved() {
  // 移动端手势：跟 mouseDragged 同逻辑
  yaw += movedX * 0.005;
  pitch += movedY * 0.005;
  pitch = constrain(pitch, -PI / 2 + 0.02, PI / 2 - 0.02);
  return false;
}

function mouseWheel(event) {
  // event.delta：向下滚通常为正
  zoomZ += event.delta * 0.9;
  zoomZ = constrain(zoomZ, 240, 1600);
  return false; // 阻止页面滚动
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

