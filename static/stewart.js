// ================= 1. 初始化 Three.js 场景与相机 =================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f172a);

const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.1, 120);
camera.position.set(6.8, 4.8, 7.8);
camera.up.set(0, 1, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.target.set(0, 1.4, 0);

// 光照系统（主光源 + 半球环境光，增强船体立体感）
const hemiLight = new THREE.HemisphereLight(0xffffff, 0x334155, 0.75);
hemiLight.position.set(0, 20, 0);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
dirLight.position.set(8, 16, 10);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
scene.add(dirLight);

// 海平面网格与半透明水面
const gridHelper = new THREE.GridHelper(24, 24, 0x3b82f6, 0x1e293b);
scene.add(gridHelper);

const waterGeo = new THREE.PlaneGeometry(24, 24);
const waterMat = new THREE.MeshPhongMaterial({
    color: 0x0c4a6e,
    transparent: true,
    opacity: 0.38,
    shininess: 80,
    side: THREE.DoubleSide
});
const waterMesh = new THREE.Mesh(waterGeo, waterMat);
waterMesh.rotation.x = -Math.PI / 2;
waterMesh.position.y = -0.01;
scene.add(waterMesh);

// ================= 2. 工业级防遮挡立体坐标系构建 (Z-up) =================
function createAxisLabel(text, colorHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 80;
    const ctx = canvas.getContext('2d');

    // 绘制半透明高对比度圆角胶囊底板，防止在深色船体或浅色背景下看不清
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(14, 14, 132, 52, 14);
    ctx.fill();
    ctx.stroke();

    // 绘制加粗文字
    ctx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = colorHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 80, 41);

    const texture = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({
        map: texture,
        depthTest: false,   // 穿透一切物体，永不被遮挡
        depthWrite: false
    });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(0.72, 0.36, 1);
    sprite.renderOrder = 1000; // 最顶层渲染
    return sprite;
}

// 使用实体圆柱+圆锥构建高可见度立体坐标轴（支持穿透遮挡）
function createThickAxisArrow(dirVec, length, colorHex, radius = 0.024) {
    const arrowGroup = new THREE.Group();
    const headLen = Math.min(0.26, length * 0.24);
    const headRadius = radius * 2.5;
    const shaftLen = length - headLen;

    const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        depthTest: false,   // 关键：穿透船体与作动器显示
        depthWrite: false,
        transparent: true,
        opacity: 0.92
    });

    // 轴杆（圆柱）
    const shaftGeo = new THREE.CylinderGeometry(radius, radius, shaftLen, 16);
    shaftGeo.translate(0, shaftLen / 2, 0);
    const shaftMesh = new THREE.Mesh(shaftGeo, mat);
    shaftMesh.renderOrder = 999;

    // 箭头（圆锥）
    const headGeo = new THREE.ConeGeometry(headRadius, headLen, 20);
    headGeo.translate(0, shaftLen + headLen / 2, 0);
    const headMesh = new THREE.Mesh(headGeo, mat);
    headMesh.renderOrder = 999;

    arrowGroup.add(shaftMesh, headMesh);

    // 将默认 +Y 朝向旋转至目标方向 dirVec
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirVec.clone().normalize());
    arrowGroup.quaternion.copy(quat);

    return arrowGroup;
}

function createEngineeringAxes(length, prefix, radius = 0.024) {
    const group = new THREE.Group();

    // 原点小球（方便精确定位坐标系原点位置）
    const originDot = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 1.8, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, depthTest: false, depthWrite: false })
    );
    originDot.renderOrder = 999;
    group.add(originDot);

    // 工程 X -> Three.js X (前向，红)
    const arrowX = createThickAxisArrow(new THREE.Vector3(1, 0, 0), length, 0xdc2626, radius);
    const labelX = createAxisLabel(`X${prefix}`, '#dc2626');
    labelX.position.set(length + 0.28, 0, 0);

    // 工程 Y -> Three.js -Z (左舷，绿)
    const arrowY = createThickAxisArrow(new THREE.Vector3(0, 0, -1), length, 0x16a34a, radius);
    const labelY = createAxisLabel(`Y${prefix}`, '#16a34a');
    labelY.position.set(0, 0, -(length + 0.28));

    // 工程 Z -> Three.js Y (天向，蓝)
    const arrowZ = createThickAxisArrow(new THREE.Vector3(0, 1, 0), length, 0x2563eb, radius);
    const labelZ = createAxisLabel(`Z${prefix}`, '#2563eb');
    labelZ.position.set(0, length + 0.28, 0);

    group.add(arrowX, labelX, arrowY, labelY, arrowZ, labelZ);
    return group;
}

// 世界惯性坐标系 {W}：放置在船体左舷外侧水线处（不与船身内部重合，空间关系一目了然）
const worldAxes = createEngineeringAxes(1.5, '_W', 0.026);
worldAxes.position.set(-2.6, 0.02, 2.2);
scene.add(worldAxes);

// ================= 3. 构建高精度海工船 (PSV) 模型 =================
const shipGroup = new THREE.Group();
scene.add(shipGroup);

// 船体缩放容器：注意！我们将后甲板安装面严格对齐到 y = 0.65 处
const DECK_BASE_Y = 0.65;
const shipHullContainer = new THREE.Group();
shipGroup.add(shipHullContainer);

function buildOffshoreVessel() {
    const vessel = new THREE.Group();

    // 1. 船体二维俯视轮廓（流线型船艏 + 宽阔作业后甲板）
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-2.1, -1.15);  // 左舷船尾
    hullShape.lineTo(1.2, -1.15);   // 左舷舯部
    hullShape.quadraticCurveTo(2.4, -1.1, 3.3, 0); // 流线型船艏尖端
    hullShape.quadraticCurveTo(2.4, 1.1, 1.2, 1.15); // 右舷舯部
    hullShape.lineTo(-2.1, 1.15);   // 右舷船尾
    hullShape.quadraticCurveTo(-2.25, 0, -2.1, -1.15); // 圆润船尾

    // 底部吃水线红漆层 (y: 0 -> 0.22)
    const keelGeo = new THREE.ExtrudeGeometry(hullShape, {
        depth: 0.22, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.05, bevelSegments: 2
    });
    keelGeo.rotateX(Math.PI / 2);
    const keelMat = new THREE.MeshPhongMaterial({ color: 0x991b1b, flatShading: false });
    const keelMesh = new THREE.Mesh(keelGeo, keelMat);
    keelMesh.position.y = 0.22;
    vessel.add(keelMesh);

    // 主船舷深蓝灰涂装 (y: 0.22 -> 0.65，顶面严格等于 DECK_BASE_Y = 0.65)
    const freeboardGeo = new THREE.ExtrudeGeometry(hullShape, {
        depth: 0.43, bevelEnabled: false
    });
    freeboardGeo.rotateX(Math.PI / 2);
    const hullMat = new THREE.MeshPhongMaterial({ color: 0x1e293b });
    const freeboardMesh = new THREE.Mesh(freeboardGeo, hullMat);
    freeboardMesh.position.y = DECK_BASE_Y;
    freeboardMesh.receiveShadow = true;
    vessel.add(freeboardMesh);

    // 白色水线装饰带
    const stripeGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.04, bevelEnabled: false });
    stripeGeo.rotateX(Math.PI / 2);
    const stripeMat = new THREE.MeshPhongMaterial({ color: 0xf8fafc });
    const stripeMesh = new THREE.Mesh(stripeGeo, stripeMat);
    stripeMesh.scale.set(1.005, 1, 1.005);
    stripeMesh.position.y = 0.25;
    vessel.add(stripeMesh);

    // 2. 后甲板作业区防滑甲板垫 (顶面微高于 0.65 仅 0.005，防止闪烁且不穿模)
    const deckPad = new THREE.Mesh(
        new THREE.BoxGeometry(2.9, 0.01, 1.95),
        new THREE.MeshPhongMaterial({ color: 0x334155 })
    );
    deckPad.position.set(-0.55, DECK_BASE_Y + 0.005, 0);
    deckPad.receiveShadow = true;
    vessel.add(deckPad);

    // 两侧舷墙（Bulwark）增强海工船质感
    const bulwarkMat = new THREE.MeshPhongMaterial({ color: 0x475569 });
    const portWall = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.14, 0.06), bulwarkMat);
    portWall.position.set(-0.55, DECK_BASE_Y + 0.07, -1.1);
    const stbdWall = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.14, 0.06), bulwarkMat);
    stbdWall.position.set(-0.55, DECK_BASE_Y + 0.07, 1.1);
    const sternWall = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 2.2), bulwarkMat);
    sternWall.position.set(-2.1, DECK_BASE_Y + 0.07, 0);
    vessel.add(portWall, stbdWall, sternWall);

    // 3. 前置驾驶室与上层建筑 (位于 x = 1.45 处，不遮挡后甲板 Stewart 平台)
    const cabinGroup = new THREE.Group();
    cabinGroup.position.set(1.45, DECK_BASE_Y, 0);

    const whiteMat = new THREE.MeshPhongMaterial({ color: 0xf1f5f9 });
    const glassMat = new THREE.MeshPhongMaterial({ color: 0x0284c7, shininess: 100 });
    const orangeMat = new THREE.MeshPhongMaterial({ color: 0xea580c });

    // 底层生活区
    const lowerCabin = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.45, 1.5), whiteMat);
    lowerCabin.position.set(0, 0.225, 0);
    cabinGroup.add(lowerCabin);

    // 驾驶台（Bridge）
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.32, 1.75), whiteMat);
    bridge.position.set(0.05, 0.60, 0);
    cabinGroup.add(bridge);

    // 驾驶室环绕深蓝玻璃窗
    const frontWindow = new THREE.Mesh(new THREE.BoxGeometry(0.67, 0.14, 1.77), glassMat);
    frontWindow.position.set(0.05, 0.63, 0);
    cabinGroup.add(frontWindow);

    // 烟囱与雷达桅杆
    const funnel = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.35, 0.45), orangeMat);
    funnel.position.set(-0.22, 0.90, 0);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.45, 8), whiteMat);
    mast.position.set(0.1, 0.98, 0);
    const radar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.45), orangeMat);
    radar.position.set(0.1, 1.15, 0);
    cabinGroup.add(funnel, mast, radar);

    vessel.add(cabinGroup);
    return vessel;
}

const vesselMesh = buildOffshoreVessel();
shipHullContainer.add(vesselMesh);

// ================= 4. Stewart 平台建模（永远吸附于甲板上表面） =================
const baseGroup = new THREE.Group();
baseGroup.position.set(-0.35, DECK_BASE_Y, 0); // 安装在宽阔的后甲板中央
shipGroup.add(baseGroup);

// 船体/下平台坐标系 {B}
const shipAxes = createEngineeringAxes(1.15, '_B');
baseGroup.add(shipAxes);

// 动平台 {P}
const topPlatformGroup = new THREE.Group();
scene.add(topPlatformGroup);

const topDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.82, 0.85, 0.1, 36),
    new THREE.MeshPhongMaterial({ color: 0x2563eb })
);
topPlatformGroup.add(topDisc);

// 动平台精密作业载荷（带方向指示）
const payloadBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.20, 0.36),
    new THREE.MeshPhongMaterial({ color: 0xf97316 })
);
payloadBase.position.set(0.15, 0.15, 0);
topPlatformGroup.add(payloadBase);

const topAxes = createEngineeringAxes(1.15, '_P');
topAxes.position.set(0, 0.05, 0);
topPlatformGroup.add(topAxes);

// 六铰点几何计算
function engToThree(x, y, z) {
    return new THREE.Vector3(x, z, -y);
}

function generateJointAngles(pairOffsetDeg) {
    const angles = [];
    for (let i = 0; i < 3; i++) {
        const baseDeg = i * 120;
        angles.push((baseDeg - pairOffsetDeg) * Math.PI / 180);
        angles.push((baseDeg + pairOffsetDeg) * Math.PI / 180);
    }
    return angles;
}

const R_BASE = 1.05;
const R_TOP = 0.72;
const NOMINAL_HEIGHT = 1.38;

const baseAngles = generateJointAngles(14);
const topAngles = generateJointAngles(46);

const baseLocalPts = baseAngles.map(a => engToThree(R_BASE * Math.cos(a), R_BASE * Math.sin(a), 0.06));
const topLocalPts = topAngles.map(a => engToThree(R_TOP * Math.cos(a), R_TOP * Math.sin(a), -0.05));

// 下底座法兰盘（紧贴甲板表面）
const baseRing = new THREE.Mesh(
    new THREE.CylinderGeometry(R_BASE + 0.08, R_BASE + 0.14, 0.08, 36),
    new THREE.MeshPhongMaterial({ color: 0x0f172a })
);
baseRing.position.y = 0.04;
baseGroup.add(baseRing);

const jointGeo = new THREE.SphereGeometry(0.058, 16, 16);
const baseJointMat = new THREE.MeshPhongMaterial({ color: 0xfacc15 });
const topJointMat = new THREE.MeshPhongMaterial({ color: 0x4ade80 });

baseLocalPts.forEach(pt => {
    const s = new THREE.Mesh(jointGeo, baseJointMat);
    s.position.copy(pt);
    baseGroup.add(s);
});

topLocalPts.forEach(pt => {
    const s = new THREE.Mesh(jointGeo, topJointMat);
    s.position.copy(pt);
    topPlatformGroup.add(s);
});

// 6 根双层液压/电动缸作动器
const legs = [];
const nominalLengths = [];

for (let i = 0; i < 6; i++) {
    const legGroup = new THREE.Group();

    const cylinderGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 16);
    cylinderGeo.translate(0, 0.5, 0);
    cylinderGeo.rotateX(Math.PI / 2);
    const cylinderMesh = new THREE.Mesh(cylinderGeo, new THREE.MeshPhongMaterial({ color: 0x475569 }));

    const rodGeo = new THREE.CylinderGeometry(0.026, 0.026, 1, 16);
    rodGeo.translate(0, 0.5, 0);
    rodGeo.rotateX(Math.PI / 2);
    const rodMesh = new THREE.Mesh(rodGeo, new THREE.MeshPhongMaterial({ color: 0xf1f5f9 }));

    legGroup.add(cylinderMesh, rodMesh);
    scene.add(legGroup);
    legs.push({ group: legGroup, cylinder: cylinderMesh, rod: rodMesh });
}

// ================= 5. 运动学求解与零穿模动态缩放 =================
const state = {
    shipScale: 1.0,
    roll: 0, pitch: 0, yaw: 0,
    surge: 0, sway: 0, heave: 0,
    waveActive: false,
    compActive: false,
    time: 0
};

const sliderIds = ['shipScale', 'roll', 'pitch', 'yaw', 'surge', 'sway', 'heave'];
sliderIds.forEach(id => {
    const el = document.getElementById(id);
    const valSpan = document.getElementById(`val-${id}`);
    el.addEventListener('input', () => {
        state[id] = parseFloat(el.value);
        valSpan.textContent = state[id];
    });
});

document.getElementById('showWorldAxis').addEventListener('change', e => worldAxes.visible = e.target.checked);
document.getElementById('showShipAxis').addEventListener('change', e => shipAxes.visible = e.target.checked);
document.getElementById('showTopAxis').addEventListener('change', e => topAxes.visible = e.target.checked);

document.getElementById('lightTheme').addEventListener('change', e => {
    if (e.target.checked) {
        scene.background = new THREE.Color(0xffffff);
        waterMesh.visible = false;
        gridHelper.material.color.setHex(0xd1d5db);
    } else {
        scene.background = new THREE.Color(0x0f172a);
        waterMesh.visible = true;
        gridHelper.material.color.setHex(0x3b82f6);
    }
});

const btnWave = document.getElementById('btn-wave');
btnWave.addEventListener('click', () => {
    state.waveActive = !state.waveActive;
    btnWave.classList.toggle('active', state.waveActive);
    btnWave.textContent = state.waveActive ? '🌊 停止正弦海浪' : '🌊 开启正弦海浪';
});

const btnComp = document.getElementById('btn-comp');
btnComp.addEventListener('click', () => {
    state.compActive = !state.compActive;
    btnComp.classList.toggle('active', state.compActive);
    btnComp.textContent = state.compActive ? '🛡️ 补偿模式: 开启 (稳定)' : '🛡️ 补偿模式: 关闭 (随动)';
});

document.getElementById('btn-reset').addEventListener('click', () => {
    state.waveActive = false;
    btnWave.classList.remove('active');
    btnWave.textContent = '🌊 开启正弦海浪';
    sliderIds.forEach(id => {
        const defaultVal = id === 'shipScale' ? 1.0 : 0;
        state[id] = defaultVal;
        document.getElementById(id).value = defaultVal;
        document.getElementById(`val-${id}`).textContent = defaultVal;
    });
});

document.getElementById('btn-save-json').addEventListener('click', async () => {
    const res = await fetch('/api/save_pose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state)
    });
    const data = await res.json();
    alert(`✅ 已成功保存当前位姿参数至后端文件：${data.file}`);
});

function updateKinematics(dt) {
    if (state.waveActive) {
        state.time += dt;
        state.roll = parseFloat((12 * Math.sin(state.time * 1.4)).toFixed(1));
        state.pitch = parseFloat((9 * Math.cos(state.time * 1.1)).toFixed(1));
        state.heave = parseFloat((0.35 * Math.sin(state.time * 1.6)).toFixed(2));

        ['roll', 'pitch', 'heave'].forEach(k => {
            document.getElementById(k).value = state[k];
            document.getElementById(`val-${k}`).textContent = state[k];
        });
    }

    // 1. 船体缩放 + 底座安装面同步联动（彻底杜绝穿模！）
    shipHullContainer.scale.set(state.shipScale, state.shipScale, state.shipScale);
    const currentDeckY = DECK_BASE_Y * state.shipScale;
    const currentBaseX = -0.35 * state.shipScale;
    baseGroup.position.set(currentBaseX, currentDeckY, 0);

    // 2. 更新船体六自由度位姿
    const deg2rad = Math.PI / 180;
    const shipPos = engToThree(state.surge, state.sway, state.heave);
    shipGroup.position.copy(shipPos);

    const shipEuler = new THREE.Euler(
        state.roll * deg2rad,
        state.yaw * deg2rad,
        -state.pitch * deg2rad,
        'YXZ'
    );
    shipGroup.quaternion.setFromEuler(shipEuler);

    // 3. 更新动平台位姿
    if (state.compActive) {
        // 补偿开启：动平台在世界系中保持水平、静止于当前甲板上方标称高度
        topPlatformGroup.position.set(currentBaseX, currentDeckY + NOMINAL_HEIGHT, 0);
        topPlatformGroup.quaternion.identity();
    } else {
        // 补偿关闭：动平台随船体刚性运动
        const localTopPos = new THREE.Vector3(0, NOMINAL_HEIGHT, 0);
        baseGroup.localToWorld(localTopPos);
        topPlatformGroup.position.copy(localTopPos);
        topPlatformGroup.quaternion.copy(shipGroup.quaternion);
    }

    // 4. 逆运动学计算六根支腿矢量与实时伸缩量
    scene.updateMatrixWorld(true);
    let legHtml = '';

    for (let i = 0; i < 6; i++) {
        const pBaseWorld = baseLocalPts[i].clone().applyMatrix4(baseGroup.matrixWorld);
        const pTopWorld = topLocalPts[i].clone().applyMatrix4(topPlatformGroup.matrixWorld);

        const vec = new THREE.Vector3().subVectors(pTopWorld, pBaseWorld);
        const len = vec.length();
        if (nominalLengths[i] === undefined) nominalLengths[i] = len;

        const deltaL = len - nominalLengths[i];
        legHtml += `<div>L${i + 1}: ${len.toFixed(3)}m (${deltaL >= 0 ? '+' : ''}${deltaL.toFixed(3)})</div>`;

        const leg = legs[i];
        leg.group.position.copy(pBaseWorld);
        leg.group.lookAt(pTopWorld);

        const cylLen = nominalLengths[i] * 0.62;
        leg.cylinder.scale.set(1, 1, cylLen);
        leg.rod.scale.set(1, 1, len);
    }
    document.getElementById('leg-lengths').innerHTML = legHtml;
}

// ================= 6. 高清截图与区域框选导出功能 =================
const viewportWrapper = document.getElementById('viewport-wrapper');
const cropBanner = document.getElementById('crop-banner');
const selectionBox = document.getElementById('selection-box');

let isCropping = false;
let isDragging = false;
let startX = 0, startY = 0;

function exportHighResImage(cropRect = null) {
    const scaleFactor = parseInt(document.getElementById('exportScale').value, 10);
    const width = container.clientWidth;
    const height = container.clientHeight;

    const origPixelRatio = renderer.getPixelRatio();
    renderer.setPixelRatio(scaleFactor);
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);

    const srcCanvas = renderer.domElement;
    const outCanvas = document.createElement('canvas');
    const ctx = outCanvas.getContext('2d');

    if (cropRect && cropRect.w > 10 && cropRect.h > 10) {
        outCanvas.width = cropRect.w * scaleFactor;
        outCanvas.height = cropRect.h * scaleFactor;
        ctx.drawImage(
            srcCanvas,
            cropRect.x * scaleFactor, cropRect.y * scaleFactor,
            cropRect.w * scaleFactor, cropRect.h * scaleFactor,
            0, 0,
            outCanvas.width, outCanvas.height
        );
    } else {
        outCanvas.width = srcCanvas.width;
        outCanvas.height = srcCanvas.height;
        ctx.drawImage(srcCanvas, 0, 0);
    }

    renderer.setPixelRatio(origPixelRatio);
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);

    const link = document.createElement('a');
    link.download = `Stewart_Platform_${Date.now()}.png`;
    link.href = outCanvas.toDataURL('image/png', 1.0);
    link.click();
}

document.getElementById('btn-full-export').addEventListener('click', () => exportHighResImage(null));

document.getElementById('btn-crop-export').addEventListener('click', () => {
    isCropping = true;
    controls.enabled = false;
    viewportWrapper.style.cursor = 'crosshair';
    cropBanner.classList.remove('hidden');
});

function exitCropMode() {
    isCropping = false;
    isDragging = false;
    controls.enabled = true;
    viewportWrapper.style.cursor = 'default';
    cropBanner.classList.add('hidden');
    selectionBox.classList.add('hidden');
}

window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && isCropping) exitCropMode();
});

viewportWrapper.addEventListener('mousedown', e => {
    if (!isCropping) return;
    const rect = viewportWrapper.getBoundingClientRect();
    startX = e.clientX - rect.left;
    startY = e.clientY - rect.top;
    isDragging = true;

    selectionBox.style.left = `${startX}px`;
    selectionBox.style.top = `${startY}px`;
    selectionBox.style.width = '0px';
    selectionBox.style.height = '0px';
    selectionBox.classList.remove('hidden');
});

viewportWrapper.addEventListener('mousemove', e => {
    if (!isCropping || !isDragging) return;
    const rect = viewportWrapper.getBoundingClientRect();
    const curX = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const curY = Math.max(0, Math.min(e.clientY - rect.top, rect.height));

    const left = Math.min(startX, curX);
    const top = Math.min(startY, curY);
    const w = Math.abs(curX - startX);
    const h = Math.abs(curY - startY);

    selectionBox.style.left = `${left}px`;
    selectionBox.style.top = `${top}px`;
    selectionBox.style.width = `${w}px`;
    selectionBox.style.height = `${h}px`;
});

viewportWrapper.addEventListener('mouseup', () => {
    if (!isCropping || !isDragging) return;
    const cropRect = {
        x: parseFloat(selectionBox.style.left),
        y: parseFloat(selectionBox.style.top),
        w: parseFloat(selectionBox.style.width),
        h: parseFloat(selectionBox.style.height)
    };
    exitCropMode();
    if (cropRect.w > 10 && cropRect.h > 10) {
        exportHighResImage(cropRect);
    }
});

// ================= 7. 主渲染循环与窗口自适应 =================
window.addEventListener('resize', () => {
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
});

let lastTime = performance.now();
function animate(now) {
    requestAnimationFrame(animate);
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    updateKinematics(dt);
    controls.update();
    renderer.render(scene, camera);
}
animate(performance.now());
