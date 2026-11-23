import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const FALLBACK_IMAGE = '/src/assets/images/blood_care_emblem_3d_1795107081526.jpg';

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createDropletGeometry(): THREE.LatheGeometry {
  const points: THREE.Vector2[] = [];
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = bottom rounded pole, 1 = sharp crown tip
    const angle = t * Math.PI;
    // Smooth botanical/clinical teardrop radius curve
    const baseRadius = Math.sin(angle) * Math.pow(1 - t * 0.48, 0.88);
    const radius = Math.max(0.001, baseRadius * 0.78);
    const y = -0.78 + t * 1.72;
    points.push(new THREE.Vector2(radius, y));
  }
  const geo = new THREE.LatheGeometry(points, 56);
  geo.computeVertexNormals();
  return geo;
}

function createErythrocyteGeometry(): THREE.LatheGeometry {
  const points: THREE.Vector2[] = [];
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const theta = t * Math.PI;
    const r = Math.max(0.002, Math.sin(theta) * 0.24);
    const radialNorm = r / 0.24;
    // Biconcave disc thickness profile
    const dimple = 0.042 + 0.068 * radialNorm * radialNorm * (1 - 0.35 * radialNorm * radialNorm);
    const y = Math.cos(theta) * dimple;
    points.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(points, 36);
  geo.computeVertexNormals();
  return geo;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.05,
      size / 2,
      size / 2,
      size * 0.48,
    );
    grad.addColorStop(0, 'rgba(127, 29, 29, 0.22)');
    grad.addColorStop(0.42, 'rgba(15, 23, 42, 0.11)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function ThreeHematologyScene() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [fallbackActive, setFallbackActive] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    const isSoftwareGl = detectSoftwareGl();

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallbackActive(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0xf8fafc, 0);

    const width = container.clientWidth || 560;
    const height = container.clientHeight || 480;
    renderer.setSize(width, height);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 0.35, 6.4);
    camera.lookAt(0, 0, 0);

    // 3-point balanced studio lighting (warm key + cool hemisphere + crimson rim)
    const hemiLight = new THREE.HemisphereLight(0xf1f5f9, 0xe2e8f0, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
    keyLight.position.set(3.8, 5.2, 4.4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xfecaca, 1.35);
    rimLight.position.set(-4.2, 2.2, -3.5);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0xdc2626, 0.8, 12);
    fillLight.position.set(0, -1.6, 2.2);
    scene.add(fillLight);

    // Master sculptural assembly (multi-part composite THREE.Group)
    const sculptureGroup = new THREE.Group();
    sculptureGroup.position.set(0, 0.18, 0);
    scene.add(sculptureGroup);

    // 1. Primary sculpted ruby-crimson optical blood droplet
    const dropletGeo = createDropletGeometry();
    const dropletMat = new THREE.MeshPhysicalMaterial({
      color: 0x991b1b,
      roughness: 0.08,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      ior: 1.54,
      reflectivity: 0.95,
      transmission: isSoftwareGl ? 0 : 0.24,
      thickness: 1.4,
      attenuationColor: new THREE.Color(0x7f1d1d),
      attenuationDistance: 0.9,
    });
    const dropletMesh = new THREE.Mesh(dropletGeo, dropletMat);
    dropletMesh.castShadow = !isSoftwareGl;
    dropletMesh.receiveShadow = !isSoftwareGl;
    sculptureGroup.add(dropletMesh);

    // 2. Inner luminous ruby core prism inside droplet for depth
    const coreGeo = new THREE.OctahedronGeometry(0.28, 2);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.2,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.y = -0.18;
    sculptureGroup.add(coreMesh);

    // 3. Precision-machined brushed platinum outer gimbal ring
    const outerRingGroup = new THREE.Group();
    const outerRingGeo = new THREE.TorusGeometry(1.52, 0.062, 28, 96);
    const platinumMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      metalness: 0.88,
      roughness: 0.22,
      clearcoat: 0.35,
      clearcoatRoughness: 0.2,
    });
    const outerRingMesh = new THREE.Mesh(outerRingGeo, platinumMat);
    outerRingGroup.add(outerRingMesh);

    // 4. Cardinal machined titanium alignment collars on the outer ring
    const collarGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.14, 20);
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.78,
      roughness: 0.34,
    });
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      const collar = new THREE.Mesh(collarGeo, collarMat);
      collar.position.set(Math.cos(angle) * 1.52, Math.sin(angle) * 1.52, 0);
      collar.rotation.z = angle;
      outerRingGroup.add(collar);
    }
    outerRingGroup.rotation.set(0.32, -0.28, 0.18);
    sculptureGroup.add(outerRingGroup);

    // 5. Matte architectural porcelain inner coordination ring (roughness contrast >= 0.4)
    const innerRingGroup = new THREE.Group();
    const innerRingGeo = new THREE.TorusGeometry(1.18, 0.048, 24, 84);
    const porcelainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.04,
      roughness: 0.68,
    });
    const innerRingMesh = new THREE.Mesh(innerRingGeo, porcelainMat);
    innerRingGroup.add(innerRingMesh);

    // Fine crimson verification accent nodes on the porcelain ring (3 coordination pillars)
    const nodeGeo = new THREE.SphereGeometry(0.088, 24, 24);
    const nodeMat = new THREE.MeshPhysicalMaterial({
      color: 0xb91c1c,
      roughness: 0.15,
      metalness: 0.12,
      clearcoat: 0.9,
    });
    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI * 2) / 3 + Math.PI / 6;
      const node = new THREE.Mesh(nodeGeo, nodeMat);
      node.position.set(Math.cos(angle) * 1.18, Math.sin(angle) * 1.18, 0);
      innerRingGroup.add(node);
    }
    innerRingGroup.rotation.set(-0.48, 0.42, -0.12);
    sculptureGroup.add(innerRingGroup);

    // 6. Six orbiting sculpted biconcave red blood cells (erythrocyte discs)
    const cellGeo = createErythrocyteGeometry();
    const cellMaterials = [
      new THREE.MeshPhysicalMaterial({ color: 0xb91c1c, roughness: 0.32, metalness: 0.05, clearcoat: 0.55 }),
      new THREE.MeshPhysicalMaterial({ color: 0x991b1b, roughness: 0.42, metalness: 0.04, clearcoat: 0.4 }),
      new THREE.MeshPhysicalMaterial({ color: 0xdc2626, roughness: 0.28, metalness: 0.06, clearcoat: 0.6 }),
    ];

    interface OrbitCell {
      mesh: THREE.Mesh;
      radius: number;
      speed: number;
      phase: number;
      tiltY: number;
      elevation: number;
    }

    const orbitCells: OrbitCell[] = [];
    const cellCount = 6;
    for (let i = 0; i < cellCount; i++) {
      const mat = cellMaterials[i % cellMaterials.length];
      const cell = new THREE.Mesh(cellGeo, mat);
      const scale = 0.85 + (i % 3) * 0.14;
      cell.scale.setScalar(scale);
      sculptureGroup.add(cell);
      orbitCells.push({
        mesh: cell,
        radius: 1.85 + (i % 2) * 0.28,
        speed: 0.26 + (i % 3) * 0.07,
        phase: (i * Math.PI * 2) / cellCount,
        tiltY: 0.48 + (i % 2) * 0.22,
        elevation: ((i % 3) - 1) * 0.42,
      });
    }

    // 7. Grounded soft radial contact shadow plane beneath the sculpture
    const shadowTex = createContactShadowTexture();
    const shadowPlaneGeo = new THREE.PlaneGeometry(3.8, 3.8);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.68;
    scene.add(shadowPlane);

    // Pre-allocated animation state (zero GC allocations per frame)
    let targetPointerX = 0;
    let targetPointerY = 0;
    let currentRotX = 0.05;
    let currentRotY = -0.18;

    const handlePointerMove = (event: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      targetPointerX = THREE.MathUtils.clamp(nx, -1, 1);
      targetPointerY = THREE.MathUtils.clamp(ny, -1, 1);
    };

    const handlePointerLeave = () => {
      targetPointerX = 0;
      targetPointerY = 0;
    };

    container.addEventListener('pointermove', handlePointerMove);
    container.addEventListener('pointerleave', handlePointerLeave);

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      setFallbackActive(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    let disposed = false;
    let frameId = 0;
    const clock = new THREE.Clock();

    function updateScene(elapsed: number, delta: number) {
      // Smooth damped mouse-parallax response
      currentRotY = THREE.MathUtils.damp(currentRotY, targetPointerX * 0.42 - 0.12, 4.5, delta);
      currentRotX = THREE.MathUtils.damp(currentRotX, targetPointerY * 0.24 + 0.04, 4.5, delta);

      sculptureGroup.rotation.y = currentRotY;
      sculptureGroup.rotation.x = currentRotX;

      if (!prefersReducedMotion) {
        dropletMesh.position.y = Math.sin(elapsed * 1.45) * 0.08;
        dropletMesh.rotation.y = elapsed * 0.28;
        coreMesh.position.y = -0.18 + Math.sin(elapsed * 1.45) * 0.08;
        coreMesh.rotation.y = -elapsed * 0.45;

        outerRingGroup.rotation.z = 0.18 + elapsed * 0.14;
        outerRingGroup.rotation.y = -0.28 + Math.sin(elapsed * 0.5) * 0.18;

        innerRingGroup.rotation.z = -0.12 - elapsed * 0.22;
        innerRingGroup.rotation.x = -0.48 + Math.cos(elapsed * 0.55) * 0.15;

        for (let i = 0; i < orbitCells.length; i++) {
          const item = orbitCells[i];
          const angle = item.phase + elapsed * item.speed;
          item.mesh.position.set(
            Math.cos(angle) * item.radius,
            item.elevation + Math.sin(angle * 1.5) * item.tiltY,
            Math.sin(angle) * item.radius * 0.72,
          );
          item.mesh.rotation.x = angle * 0.8 + i;
          item.mesh.rotation.y = angle * 0.6;
        }
      } else {
        for (let i = 0; i < orbitCells.length; i++) {
          const item = orbitCells[i];
          const angle = item.phase;
          item.mesh.position.set(
            Math.cos(angle) * item.radius,
            item.elevation + Math.sin(angle * 1.5) * item.tiltY,
            Math.sin(angle) * item.radius * 0.72,
          );
          item.mesh.rotation.x = 0.6 + i;
          item.mesh.rotation.y = 0.4;
        }
      }
    }

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext | null;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      updateScene(elapsed, delta);
      renderer.render(scene, camera);

      if (prefersReducedMotion) return;

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    const resizeObserver = new ResizeObserver((entries) => {
      if (disposed) return;
      const entry = entries[0];
      if (!entry) return;
      const nextW = Math.max(1, Math.floor(entry.contentRect.width));
      const nextH = Math.max(1, Math.floor(entry.contentRect.height));
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
      if (prefersReducedMotion) {
        renderer.render(scene, camera);
      }
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);

      dropletGeo.dispose();
      dropletMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      outerRingGeo.dispose();
      platinumMat.dispose();
      collarGeo.dispose();
      collarMat.dispose();
      innerRingGeo.dispose();
      porcelainMat.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      cellGeo.dispose();
      cellMaterials.forEach((m) => m.dispose());
      shadowTex.dispose();
      shadowPlaneGeo.dispose();
      shadowPlaneMat.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (fallbackActive) {
    return (
      <div className="relative h-full w-full overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-[#F8FAFC] to-[#FEF2F2]">
        <img
          src={FALLBACK_IMAGE}
          alt="3D crimson optical glass blood droplet suspended inside precision platinum coordination rings"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className="relative h-full min-h-[380px] w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-gradient-to-br from-white via-[#F8FAFC] to-[#FEF2F2]/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_24px_48px_-24px_rgba(153,27,27,0.18)] lg:min-h-[470px]">
      <div
        ref={mountRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D crimson blood coordination sculpture"
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between border-t border-slate-200/80 bg-white/95 px-5 py-3 text-xs text-slate-500">
        <span className="font-medium text-slate-700">Interactive 3D Coordination Model</span>
        <span className="font-mono tabular-nums text-slate-500">Move pointer to inspect</span>
      </div>
    </div>
  );
}
