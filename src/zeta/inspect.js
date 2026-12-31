import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { gunzipSync } from 'fflate';
import { bytes } from '../resources/bytes.js';
import model from '../../assets/foundry/zeta.glb.gz';
import { sensor } from './sensor.js';

export async function inspectZeta(params) {
  const { scene: modelRoot } = await new GLTFLoader().parseAsync(gunzipSync(await bytes(model)).buffer, '');
  // GLTFLoader returns a Group. Three applies environment and overrideMaterial only to a Scene.
  const scene = new T.Scene();
  scene.add(modelRoot);
  const forms = ['MS', 'WR'].map(k => scene.getObjectByName(k));
  const canvas = document.querySelector('#view');
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  const pmrem = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.035).texture;
  scene.environmentIntensity = 0.26;
  room.dispose();
  pmrem.dispose();
  const camera = new T.OrthographicCamera(-6, 6, 6, -6, 0.1, 100);
  const sunlight = (x, y, z, c, i) => {
    const light = new T.DirectionalLight(c, i);
    light.position.set(x, y, z);
    scene.add(light);
  };
  sunlight(-2, -7, -2, 0xfff6ef, 1.4);
  sunlight(4, 8, 6, 0xfff6e9, 2.26);
  sunlight(-6, 3, 2, 0xb5d5ff, 1.19);
  sunlight(1, 5, -5, 0xe1f3ff, 2.8);
  scene.add(new T.HemisphereLight(0xe3f1ff, 0xb2c1ec, 0.66));
  const aura = sensor(renderer, scene, camera);
  const root = document.createElement('div');
  root.id = 'zeta';
  root.innerHTML = `<style>
 #zeta{position:fixed;inset:0;color:#ebf6ff;font:600 14px "PingFang SC",sans-serif;pointer-events:none;display:flex;justify-content:space-between;flex-direction:column;padding:clamp(14px,3vw,42px)}
 body{background:radial-gradient(ellipse at 50% 41%,#344559,#141f2e 55%,#090f1a)!important}
 #view{position:fixed;inset:0;display:block;touch-action:none;cursor:grab;pointer-events:auto;z-index:1}
 #view:active{cursor:grabbing}#zeta{z-index:5}
 #zeta header,#zeta footer,#zeta nav{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
 #zeta header,#zeta footer{justify-content:space-between}
 #zeta small{font:700 13px Oxanium,sans-serif;letter-spacing:2px;color:#86e7ff}
 #zeta h1{font-size:clamp(18px,2.25vw,36px);margin:.18em 0;letter-spacing:.025em}
 #zeta button,#zeta a{pointer-events:auto;text-decoration:none;color:#daeafb;background:#0c1726db;border:1px solid #435365;min-height:40px;padding:0 16px;border-radius:4px;font:inherit;display:inline-flex;align-items:center;cursor:pointer;letter-spacing:.02em}
 #zeta button:hover,#zeta a:hover{border-color:#a6ecff}
 #zeta button[aria-pressed=true]{background:#cafa44;color:#11191e;border-color:#cafa44}
 #zeta #bio[aria-pressed=true]{color:#fff;background:#b8173c;border-color:#ff5e77}
 @media(max-width:1220px){#zeta aside{display:none}}
 #zeta aside{color:#aac2d6;font-size:13px;letter-spacing:1px}#zeta b{font:700 13px Oxanium,sans-serif;margin-right:10px}
 @media(max-width:840px){#zeta{font-size:12px}#zeta aside{display:none}#zeta button,#zeta a{padding:0 10px;min-height:34px}#zeta nav{gap:4px}#zeta footer{justify-content:center}}
 </style>
 <header><div><small>MSZ-006　/　AEUG</small><h1>Ζ 高达</h1></div><nav><button id="ms">MS　机动战士</button><button id="wr">WR　飞行形态</button><button id="bio"><b>CTRL</b>生化感应器</button></nav></header>
 <footer><nav></nav><aside>拖动旋转　·　滚轮缩放　·　空格切换形态</aside><a href="${location.pathname}">返回机库　↗</a></footer>`;
  document.title = 'MSZ-006　Ζ 高达 · 机动交锋';
  document.getElementById('loading').remove();
  document.body.append(root);
  let flying = params.get('form') === 'wr',
    awake = params.get('awake') === '1';
  let yaw, pitch, zoom, center, span;

  const views = {
    hero: [-0.67, 0.17],
    front: [0, 0],
    side: [Math.PI / 2, 0],
    rear: [Math.PI, 0],
    top: [Math.PI, Math.PI / 2],
    bottom: [Math.PI, -Math.PI / 2],
    face: [-0.34, 0.095],
    mask: [0, 0],
    profile: [-1.57, 0]
  };
  function setView(key) {
    if (!Object.hasOwn(views, key)) key = 'hero';
    [yaw, pitch] = views[key];
    const detail = key === 'mask' || key === 'profile';
    for (const part of forms[0].children) part.visible = !detail || part.name === 'Head';
    const head = (key === 'face' || detail) && !flying;
    if (flying && key === 'hero') {
      yaw = 1.02;
      pitch = 0.69;
    }
    zoom = 1;
    center = flying
      ? new T.Vector3(0, 0.36, -0.6)
      : new T.Vector3(0, detail ? 9.3 : head ? 9.26 : 4.88, head ? 0.29 : -0.25);
    if (flying) span = { side: 7.1, hero: 8.7, rear: 8.7 }[key] ?? 10.95;
    else span = detail ? 1.54 : head ? 2.2 : 10.42;
    for (const btn of root.querySelectorAll('[data-dir]'))
      btn.setAttribute('aria-pressed', btn.dataset.dir === key);
    draw();
  }
  function draw() {
    const aspect = innerWidth / innerHeight;
    const fit = Math.max(1, (flying ? Math.max(1, 8.8 / span) : span < 2 ? 1.05 : 0.79) / aspect);
    const size = (span * fit) / (zoom * (innerHeight < 620 ? 1.38 : 1.55));
    Object.assign(camera, { left: -size * aspect, right: size * aspect, top: size, bottom: -size });
    camera.updateProjectionMatrix();
    const r = Math.cos(pitch) * 28;
    camera.position.set(r * Math.sin(yaw), 28 * Math.sin(pitch), r * Math.cos(yaw)).add(center);
    camera.up.set(-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch));
    camera.lookAt(center);
    aura.render(awake);
  }
  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    aura.resize();
    if (center) draw();
  }
  function form(wr, key = 'hero') {
    flying = wr;
    forms.forEach((o, i) => {
      o.position.setScalar(0);
      o.visible = Boolean(i) === wr;
    });
    const nav = root.querySelector('footer nav');
    nav.replaceChildren();
    const options = wr
      ? { hero: '全貌', top: '俯视', side: '侧视', rear: '机尾', bottom: '机腹' }
      : {
          hero: '全貌',
          front: '正面',
          side: '侧面',
          rear: '背面',
          face: '头肩',
          mask: '头部正面',
          profile: '头部侧面'
        };
    for (const [name, label] of Object.entries(options)) {
      const btn = document.createElement('button');
      btn.textContent = label;
      btn.dataset.dir = name;
      btn.onclick = () => setView(name);
      nav.append(btn);
    }
    root.querySelector('#ms').setAttribute('aria-pressed', !wr);
    root.querySelector('#wr').setAttribute('aria-pressed', wr);
    setView(key in options ? key : 'hero');
  }
  const bio = root.querySelector('#bio');
  let raf;
  function tick() {
    draw();
    if (awake) raf = requestAnimationFrame(tick);
  }
  function power(on) {
    awake = on;
    bio.setAttribute('aria-pressed', awake);
    cancelAnimationFrame(raf);
    tick();
  }
  root.querySelector('#ms').onclick = () => form(false);
  root.querySelector('#wr').onclick = () => form(true);
  bio.onclick = () => power(!awake);
  window.addEventListener('resize', resize);
  window.addEventListener('keydown', e => {
    if (e.repeat || e.altKey || e.metaKey) return;
    if (e.key === 'Control') power(!awake);
    if (e.code === 'Space') {
      e.preventDefault();
      form(!flying);
    }
  });
  canvas.onpointerdown = e => canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove = e => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    yaw -= e.movementX * 0.009;
    pitch = T.MathUtils.clamp(pitch + e.movementY * 0.009, -Math.PI / 2, Math.PI / 2);
    for (const el of root.querySelectorAll('[data-dir]')) el.setAttribute('aria-pressed', false);
    draw();
  };
  canvas.onwheel = e => {
    e.preventDefault();
    zoom = T.MathUtils.clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.55, 4);
    draw();
  };
  resize();
  form(flying, params.get('angle') || 'hero');
  power(awake);
}
