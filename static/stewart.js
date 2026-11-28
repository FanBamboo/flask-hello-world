// ================= 1. 初始化 Three.js 场景与相机 =================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x12161f);

const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 100);
camera.position.set(7.5, 5.5, 8.5);
camera.up.set(0, 1, 0); // Three.js 默认 Y 轴向上，我们在逻辑层映射为工程 Z 轴向上

// preserveDrawingBuffer: true 是高清截图的关键参数
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(window.devicePixelRatio);
container.appendChild(renderer.domElement);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.target.set(0, 1.5, 0);

// 光照设置
const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
scene.add(ambientLight);
const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
dirLight.position.set(8, 15, 10);
scene.add(dirLight);

// 海平面网格与半透明水面
const gridHelper = new THREE.GridHelper(20, 20, 0x3182ce, 0x232b38);
scene.add(gridHelper);

const waterGeo = new THREE.PlaneGeometry(20, 20);
const waterMat = new THREE.MeshPhongMaterial({
    color: 0x1a365d,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide
});
const waterMesh = new THREE.Mesh(waterGeo, waterMat);
waterMesh.rotation.x = -Math.PI / 2;
waterMesh.position.y = -0.02;
scene.add(waterMesh);

// ================= 2. 辅助函数：构建带字母标签的工程坐标系 (Z-up) =================
function createAxisLabel(text, colorHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.font = 'Bold 64px Arial';
    ctx.fillStyle = colorHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 64, 64);

    const texture = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({ map: texture, depthTest: false });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(0.55, 0.55, 1);
    return sprite;
}

// 创建右手工程坐标系：X(红,前), Y(绿,左), Z(蓝,上)
function createEngineeringAxes(length, prefix) {
    const group = new THREE.Group();
    const headLen = length * 0.18;
    const headWidth = length * 0.1;

    // 工程 X -> Three.js X
    const arrowX = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 0), length, 0xff4d4f, headLen, headWidth);
    const labelX = createAxisLabel(`X${prefix}`, '#ff4d4f');
    labelX.position.set(length + 0.25, 0, 0);

    // 工程 Y -> Three.js -Z
    const arrowY = new THREE.ArrowHelper(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0, 0), length, 0x52c41a, headLen, headWidth);
    const labelY = createAxisLabel(`Y${prefix}`, '#52c41a');
    labelY.position.set(0, 0, -(length + 0.25));

    // 工程 Z -> Three.js Y
    const arrowZ = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 0), length, 0x1890ff, headLen, headWidth);
    const labelZ = createAxisLabel(`Z${prefix}`, '#1890ff');
    labelZ.position.set(0, length + 0.25, 0);

    group.add(arrowX, labelX, arrowY, labelY, arrowZ, labelZ);
    return group;
}

// 世界惯性坐标系 {W}
const worldAxes = createEngineeringAxes(1.6, '_W');
scene.add(worldAxes);

// ================= 3. 构建船体与 Stewart 平台几何模型 =================
const shipGroup = new THREE.Group();
scene.add(shipGroup);

// 船体缩放容器（允许用户自由缩放船体大小而不破坏平台运动学尺寸）
const shipHullContainer = new THREE.Group();
shipGroup.add(shipHullContainer);

// 船身主体 + 尖船艏
const hullMat = new THREE.MeshPhongMaterial({ color: 0x334155, flatShading: true });
const deckMat = new THREE.MeshPhongMaterial({ color: 0x475569 });

const mainBody = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.7, 2.2), hullMat);
mainBody.position.set(-0.2, 0.25, 0);
shipHullContainer.add(mainBody);

// 船艏（三棱柱形状）
const bowGeo = new THREE.ConeGeometry(1.55, 1.8, 4);
bowGeo.rotateY(Math.PI / 4);
bowGeo.rotateZ(-Math.PI / 2);
bowGeo.scale(1, 0.45, 1);
const bowMesh = new THREE.Mesh(bowGeo, hullMat);
bowMesh.position.set(2.8, 0.25, 0);
shipHullContainer.add(bowMesh);

// 甲板平面
const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.08, 2.0), deckMat);
deckMesh.position.set(-0.2, 0.62, 0);
shipHullContainer.add(deckMesh);

// 下平台基座安装点（固定在甲板上，高度 y_three = 0.7）
const BASE_OFFSET_Y = 0.7;
const baseGroup = new THREE.Group();
baseGroup.position.set(0, BASE_OFFSET_Y, 0);
shipGroup.add(baseGroup);

// 船体/下平台坐标系 {B}
const shipAxes = createEngineeringAxes(1.3, '_B');
baseGroup.add(shipAxes);

// 动平台 {P} 独立挂载在 scene 中，便于在世界系与船体系间无缝切换
const topPlatformGroup = new THREE.Group();
scene.add(topPlatformGroup);

const topDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 0.85, 0.12, 32),
    new THREE.MeshPhongMaterial({ color: 0x2b6cb0 })
);
topPlatformGroup.add(topDisc);

// 动平台载荷指示块（方便看清偏航方向）
const payloadBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.22, 0.35),
    new THREE.MeshPhongMaterial({ color: 0xed8936 })
);
payloadBox.position.set(0.2, 0.16, 0);
topPlatformGroup.add(payloadBox);

const topAxes = createEngineeringAxes(1.2, '_P');
topPlatformGroup.add(topAxes);

// ================= 4. Stewart 六铰点几何分布与作动器构建 =================
// 工程坐标 (x, y, z) 转换为 Three.js 坐标 (x, z, -y)
function engToThree(x, y, z) {
    return new THREE.Vector3(x, z, -y);
}

// 生成 Stewart 平台经典的成对分布六铰点
function generateJointAngles(pairOffsetDeg) {
    const angles = [];
    for (let i = 0; i < 3; i++) {
        const baseDeg = i * 120;
        angles.push((baseDeg - pairOffsetDeg) * Math.PI / 180);
        angles.push((baseDeg + pairOffsetDeg) * Math.PI / 180);
    }
    return angles;
}

const R_BASE = 1.15;
const R_TOP = 0.75;
const NOMINAL_HEIGHT = 1.45; // 动平台相对下平台的标称高度

const baseAngles = generateJointAngles(14);
const topAngles = generateJointAngles(46);

const baseLocalPts = baseAngles.map(a => engToThree(R_BASE * Math.cos(a), R_BASE * Math.sin(a), 0));
const topLocalPts = topAngles.map(a => engToThree(R_TOP * Math.cos(a), R_TOP * Math.sin(a), 0));

// 绘制下铰点球头与底座环
const baseRing = new THREE.Mesh(
    new THREE.CylinderGeometry(R_BASE + 0.08, R_BASE + 0.12, 0.08, 32),
    new THREE.MeshPhongMaterial({ color: 0x1e293b })
);
baseGroup.add(baseRing);

const jointGeo = new THREE.SphereGeometry(0.065, 16, 16);
const baseJointMat = new THREE.MeshPhongMaterial({ color: 0xecc94b });
const topJointMat = new THREE.MeshPhongMaterial({ color: 0x48bb78 });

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

// 创建 6 根伸缩作动器（外缸筒 + 内活塞杆）
const legs = [];
const nominalLengths = [];

for (let i = 0; i < 6; i++) {
    const legGroup = new THREE.Group();
    
    // 外缸筒（粗，固定在下铰点端）
    const cylinderGeo = new THREE.CylinderGeometry(0.048, 0.048, 1, 16);
    cylinderGeo.translate(0, 0.5, 0); // 原点移到底部
    cylinderGeo.rotateX(Math.PI / 2);   // 朝向 +Z 方便 lookAt
    const cylinderMesh = new THREE.Mesh(cylinderGeo, new THREE.MeshPhongMaterial({ color: 0x64748b }));

    // 内推杆（细，连接上铰点端）
    const rodGeo = new THREE.CylinderGeometry(0.028, 0.028, 1, 16);
    rodGeo.translate(0, 0.5, 0);
    rodGeo.rotateX(Math.PI / 2);
    const rodMesh = new THREE.Mesh(rodGeo, new THREE.MeshPhongMaterial({ color: 0xe2e8f0 }));

    legGroup.add(cylinderMesh, rodMesh);
    scene.add(legGroup);
    legs.push({ group: legGroup, cylinder: cylinderMesh, rod: rodMesh });
}

// ================= 5. 运动学求解与状态更新 =================
const state = {
    shipScale: 1.0,
    roll: 0, pitch: 0, yaw: 0,
    surge: 0, sway: 0, heave: 0,
    waveActive: false,
    compActive: false,
    time: 0
};

// 绑定 UI 控件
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

// 论文白底模式切换
document.getElementById('lightTheme').addEventListener('change', e => {
    if (e.target.checked) {
        scene.background = new THREE.Color(0xffffff);
        waterMesh.visible = false;
        gridHelper.material.color.setHex(0xcccccc);
    } else {
        scene.background = new THREE.Color(0x12161f);
        waterMesh.visible = true;
        gridHelper.material.color.setHex(0x3182ce);
    }
});

// 海浪开关
const btnWave = document.getElementById('btn-wave');
btnWave.addEventListener('click', () => {
    state.waveActive = !state.waveActive;
    btnWave.classList.toggle('active', state.waveActive);
    btnWave.textContent = state.waveActive ? '🌊 停止正弦海浪' : '🌊 开启正弦海浪';
});

// 波浪补偿开关
const btnComp = document.getElementById('btn-comp');
btnComp.addEventListener('click', () => {
    state.compActive = !state.compActive;
    btnComp.classList.toggle('active', state.compActive);
    btnComp.textContent = state.compActive ? '🛡️ 补偿模式: 开启 (稳定)' : '🛡️ 补偿模式: 关闭 (随动)';
});

// 重置按钮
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

// 保存位姿快照到 Flask 后端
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

    // 1. 船体缩放
    shipHullContainer.scale.set(state.shipScale, state.shipScale, state.shipScale);

    // 2. 更新船体六自由度位姿 (ZYX 欧拉角映射至 Three.js)
    const deg2rad = Math.PI / 180;
    const shipPos = engToThree(state.surge, state.sway, state.heave);
    shipGroup.position.copy(shipPos);

    // 工程欧拉角：Roll绕X, Pitch绕Y(-Z_three), Yaw绕Z(Y_three)
    const shipEuler = new THREE.Euler(
        state.roll * deg2rad,
        state.yaw * deg2rad,
        -state.pitch * deg2rad,
        'YXZ'
    );
    shipGroup.quaternion.setFromEuler(shipEuler);

    // 3. 更新动平台位姿
    if (state.compActive) {
        // 补偿开启：动平台在世界系中保持水平、静止于标称作业高度
        topPlatformGroup.position.set(0, BASE_OFFSET_Y + NOMINAL_HEIGHT, 0);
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

        // 更新作动器位置与朝向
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

// 执行高倍超采样渲染并裁剪导出
function exportHighResImage(cropRect = null) {
    const scaleFactor = parseInt(document.getElementById('exportScale').value, 10);
    const width = container.clientWidth;
    const height = container.clientHeight;

    // 临时切换为高倍 PixelRatio 渲染一帧无损超清画面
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

    // 恢复正常渲染分辨率
    renderer.setPixelRatio(origPixelRatio);
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);

    // 触发浏览器下载 PNG
    const link = document.createElement('a');
    link.download = `Stewart_Platform_${Date.now()}.png`;
    link.href = outCanvas.toDataURL('image/png', 1.0);
    link.click();
}

// 全画布导出
document.getElementById('btn-full-export').addEventListener('click', () => exportHighResImage(null));

// 进入区域框选模式
document.getElementById('btn-crop-export').addEventListener('click', () => {
    isCropping = true;
    controls.enabled = false; // 框选时暂时锁定 3D 视角旋转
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
