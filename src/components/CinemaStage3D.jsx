import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

// 5 choreographed 3D camera angles matching the 5 Cinema Stage chapters:
// 0: Overview (3/4 Hero framing with nebula on right/center)
// 1: Showdown (low dramatic upward orbital angle)
// 2: Watch Party (wide social constellation vista)
// 3: Taste Space (deep inside the 3,772-film cloud for star picking)
// 4: Archive (calm elevated overview)
const CHAPTER_CAMERAS = [
  { pos: [0.45, 0.55, 4.35], look: [-0.25, 0.0, 0.0], fov: 44 },
  { pos: [2.85, -0.35, 3.25], look: [-0.15, 0.1, 0.0], fov: 42 },
  { pos: [-2.7, 1.05, 3.5], look: [0.15, -0.05, 0.0], fov: 45 },
  { pos: [0.0, 0.25, 2.85], look: [0.0, 0.0, 0.0], fov: 48 },
  { pos: [1.65, 2.15, 3.7], look: [-0.2, -0.1, 0.0], fov: 42 },
];

function createStarSpriteTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 250, 240, 1)');
  grad.addColorStop(0.28, 'rgba(255, 232, 198, 0.85)');
  grad.addColorStop(0.65, 'rgba(229, 154, 77, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// Full-viewport Three.js WebGL 3D Taste Nebula & Wireframe 35mm Projector Stage.
// Projects 3D cluster hotspots into 2D screen coordinates and supports hovering/clicking
// real film stars in the 3,772-film BGE-small embedding cloud.
export default function CinemaStage3D({
  nebula = null,
  chapterIndex = 0,
  focusedClusterId = null,
  diving = false,
  interactiveStars = true,
  reducedMotion = false,
  onHotspotsUpdate = null,
  onHoverStar = null,
  onSelectStar = null,
}) {
  const mountRef = useRef(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const stateRef = useRef({
    chapterIndex,
    focusedClusterId,
    diving,
    interactiveStars,
    reducedMotion,
    onHotspotsUpdate,
    onHoverStar,
    onSelectStar,
  });

  useEffect(() => {
    stateRef.current = {
      chapterIndex,
      focusedClusterId,
      diving,
      interactiveStars,
      reducedMotion,
      onHotspotsUpdate,
      onHoverStar,
      onSelectStar,
    };
  }, [
    chapterIndex,
    focusedClusterId,
    diving,
    interactiveStars,
    reducedMotion,
    onHotspotsUpdate,
    onHoverStar,
    onSelectStar,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return undefined;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.setClearColor(0x0b0a09, 1);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0b0a09, 0.11);

    const camera = new THREE.PerspectiveCamera(
      44,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      40
    );
    camera.position.set(0.45, 0.55, 4.35);

    const root = new THREE.Group();
    scene.add(root);

    // 1. Subtle architectural topographic wave floor (Orano / F1 CAD feel in warm obsidian/tungsten)
    const gridGeo = new THREE.PlaneGeometry(18, 18, 36, 36);
    const gridMat = new THREE.MeshBasicMaterial({
      color: 0x3b3128,
      wireframe: true,
      transparent: true,
      opacity: 0.16,
    });
    const floor = new THREE.Mesh(gridGeo, gridMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.1;
    scene.add(floor);

    // 2. Sculptural 35mm Cinema Reel / Gyroscope Wireframe Rings framing the Taste Nebula
    const gyroGroup = new THREE.Group();
    const ringMatPrimary = new THREE.MeshBasicMaterial({
      color: 0xe59a4d,
      transparent: true,
      opacity: 0.22,
      wireframe: true,
    });
    const ringMatSub = new THREE.MeshBasicMaterial({
      color: 0x8a7968,
      transparent: true,
      opacity: 0.14,
      wireframe: true,
    });
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(2.08, 0.012, 8, 96), ringMatPrimary);
    outerRing.rotation.x = Math.PI * 0.42;
    gyroGroup.add(outerRing);

    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.008, 6, 72), ringMatSub);
    innerRing.rotation.y = Math.PI * 0.28;
    innerRing.rotation.x = -Math.PI * 0.18;
    gyroGroup.add(innerRing);

    // Subtle 35mm film-sprocket tick ring
    const tickPts = [];
    const tickCount = 48;
    for (let i = 0; i < tickCount; i++) {
      const a = (i / tickCount) * Math.PI * 2;
      const r1 = 2.16;
      const r2 = i % 4 === 0 ? 2.28 : 2.21;
      tickPts.push(new THREE.Vector3(Math.cos(a) * r1, 0, Math.sin(a) * r1));
      tickPts.push(new THREE.Vector3(Math.cos(a) * r2, 0, Math.sin(a) * r2));
    }
    const tickGeo = new THREE.BufferGeometry().setFromPoints(tickPts);
    const tickLines = new THREE.LineSegments(
      tickGeo,
      new THREE.LineBasicMaterial({ color: 0xe59a4d, transparent: true, opacity: 0.28 })
    );
    tickLines.rotation.x = Math.PI * 0.42;
    gyroGroup.add(tickLines);
    root.add(gyroGroup);

    // 3. Real 3,772-film 3D Taste Nebula Point Cloud
    const pointsData = nebula?.points || [];
    const clustersData = nebula?.clusters || [];
    const starTexture = createStarSpriteTexture();

    const count = pointsData.length > 0 ? pointsData.length : 420;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const tmpColor = new THREE.Color();

    if (pointsData.length > 0) {
      for (let i = 0; i < count; i++) {
        const [, , , x, y, z, clusterIdx, fame] = pointsData[i];
        positions[i * 3] = x * 1.45;
        positions[i * 3 + 1] = y * 1.25;
        positions[i * 3 + 2] = z * 1.45;

        const hex = clustersData[clusterIdx]?.color || '#E59A4D';
        tmpColor.set(hex);
        // Brighten flagship/high-fame films slightly toward warm ivory
        const lift = Math.max(0, (fame - 0.55) * 0.7);
        tmpColor.lerp(new THREE.Color('#FFF8EC'), lift);
        colors[i * 3] = tmpColor.r;
        colors[i * 3 + 1] = tmpColor.g;
        colors[i * 3 + 2] = tmpColor.b;
      }
    } else {
      // Graceful procedural constellation while /api/catalog/nebula loads
      for (let i = 0; i < count; i++) {
        const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        const r = 0.65 + (i % 7) * 0.18;
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.cos(phi) * 0.8;
        positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
        tmpColor.set(i % 3 === 0 ? '#E59A4D' : i % 3 === 1 ? '#5CC8E6' : '#E05A47');
        colors[i * 3] = tmpColor.r;
        colors[i * 3 + 1] = tmpColor.g;
        colors[i * 3 + 2] = tmpColor.b;
      }
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const starMat = new THREE.PointsMaterial({
      size: pointsData.length > 1000 ? 0.085 : 0.11,
      map: starTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const nebulaCloud = new THREE.Points(starGeo, starMat);
    root.add(nebulaCloud);

    // 4. Constellation Filaments linking cluster centroids
    let filamentLines = null;
    if (clustersData.length >= 2) {
      const linePts = [];
      for (let i = 0; i < clustersData.length; i++) {
        const a = clustersData[i];
        const b = clustersData[(i + 1) % clustersData.length];
        linePts.push(new THREE.Vector3(a.x * 1.45, a.y * 1.25, a.z * 1.45));
        linePts.push(new THREE.Vector3(b.x * 1.45, b.y * 1.25, b.z * 1.45));
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
      filamentLines = new THREE.LineSegments(
        lineGeo,
        new THREE.LineBasicMaterial({ color: 0xe59a4d, transparent: true, opacity: 0.16 })
      );
      root.add(filamentLines);
    }

    // 5. Hovered star highlight halo
    const hoverHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.05, 0.075, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffd27d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
      })
    );
    hoverHalo.visible = false;
    root.add(hoverHalo);

    // Pointer tracking + screen-space star picking (fast & silky on 3,772 points)
    const pointer = { x: 0, y: 0, px: -999, py: -999, active: false };
    let hoveredIdx = -1;
    let lastHoveredIdx = -1;

    const onPointerMove = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.px = e.clientX - rect.left;
      pointer.py = e.clientY - rect.top;
      pointer.x = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      pointer.y = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
      pointer.px = -999;
      pointer.py = -999;
      hoveredIdx = -1;
      if (lastHoveredIdx !== -1) {
        lastHoveredIdx = -1;
        stateRef.current.onHoverStar?.(null);
      }
    };

    const onClick = () => {
      if (!stateRef.current.interactiveStars || hoveredIdx < 0 || !pointsData[hoveredIdx]) return;
      const p = pointsData[hoveredIdx];
      stateRef.current.onSelectStar?.({
        id: p[0],
        title: p[1],
        year: p[2],
        clusterIdx: p[6],
        posterPath: p[8],
        genre: p[9],
      });
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove, { passive: true });
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('click', onClick);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Precomputed star vectors for fast screen projection
    const targetPos = new THREE.Vector3(0.45, 0.55, 4.35);
    const targetLook = new THREE.Vector3(-0.25, 0, 0);
    const currentLook = new THREE.Vector3(-0.25, 0, 0);
    const projVec = new THREE.Vector3();
    const worldMat = new THREE.Matrix4();

    // Limit interactive star-picking scan to top 900 highest-fame films for <0.3ms/frame
    const pickableIndices = [];
    if (pointsData.length > 0) {
      for (let i = 0; i < pointsData.length; i++) {
        if (pointsData[i][7] >= 0.45 || pointsData.length <= 600) pickableIndices.push(i);
      }
      if (pickableIndices.length > 900) pickableIndices.length = 900;
    }

    let rafId = 0;
    let t = 0;
    let frameCount = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      frameCount++;
      const s = stateRef.current;
      const dt = s.reducedMotion ? 0 : 0.008;
      t += dt;

      // Subtle living rotation of the galaxy & gyroscope rings
      if (!s.reducedMotion) {
        root.rotation.y += s.focusedClusterId ? 0.0005 : 0.0014;
        outerRing.rotation.z += 0.0011;
        innerRing.rotation.z -= 0.0016;
        // Gentle wave on topographic floor
        const posAttr = gridGeo.attributes.position;
        if (frameCount % 2 === 0) {
          for (let i = 0; i < posAttr.count; i++) {
            const gx = posAttr.getX(i);
            const gy = posAttr.getY(i);
            posAttr.setZ(i, Math.sin(gx * 0.45 + t * 1.4) * Math.cos(gy * 0.45 + t) * 0.16);
          }
          posAttr.needsUpdate = true;
        }
      }

      // Compute camera target from either focused 3D cluster hotspot, dive animation, or active chapter
      const preset = CHAPTER_CAMERAS[s.chapterIndex % CHAPTER_CAMERAS.length] || CHAPTER_CAMERAS[0];
      if (s.diving) {
        targetPos.set(0, 0, 0.35);
        targetLook.set(0, 0, -2.5);
      } else if (s.focusedClusterId && clustersData.length > 0) {
        const c = clustersData.find((cl) => cl.id === s.focusedClusterId);
        if (c) {
          projVec.set(c.x * 1.45, c.y * 1.25, c.z * 1.45).applyMatrix4(root.matrixWorld);
          targetLook.copy(projVec);
          targetPos.copy(projVec).add(new THREE.Vector3(0.55, 0.35, 1.85));
        }
      } else {
        targetPos.set(
          preset.pos[0] + pointer.x * 0.28,
          preset.pos[1] - pointer.y * 0.2,
          preset.pos[2]
        );
        targetLook.set(preset.look[0], preset.look[1], preset.look[2]);
      }

      const lerpAlpha = s.diving ? 0.11 : 0.055;
      camera.position.lerp(targetPos, lerpAlpha);
      currentLook.lerp(targetLook, lerpAlpha);
      camera.lookAt(currentLook);
      camera.updateMatrixWorld();
      root.updateMatrixWorld();
      worldMat.copy(root.matrixWorld);

      const width = renderer.domElement.clientWidth || window.innerWidth;
      const height = renderer.domElement.clientHeight || window.innerHeight;

      // Project up to 5 flagship cluster hotspots to 2D overlay coordinates every 2 frames
      if (s.onHotspotsUpdate && clustersData.length > 0 && frameCount % 2 === 0) {
        const projected = clustersData.slice(0, 5).map((c) => {
          projVec.set(c.x * 1.45, c.y * 1.25, c.z * 1.45).applyMatrix4(worldMat);
          projVec.project(camera);
          const visible = projVec.z < 1 && projVec.z > -1;
          return {
            id: c.id,
            label: c.label,
            color: c.color,
            count: c.count,
            flagship: c.flagship,
            description: c.description,
            x: (projVec.x * 0.5 + 0.5) * width,
            y: (-projVec.y * 0.5 + 0.5) * height,
            visible,
          };
        });
        s.onHotspotsUpdate(projected);
      }

      // Fast nearest-star hover detection when pointer is active
      if (s.interactiveStars && pointer.active && pickableIndices.length > 0 && frameCount % 2 === 0) {
        let best = -1;
        let bestDistSq = 24 * 24;
        let bestScreenX = 0;
        let bestScreenY = 0;

        for (let k = 0; k < pickableIndices.length; k++) {
          const i = pickableIndices[k];
          projVec
            .set(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2])
            .applyMatrix4(worldMat);
          projVec.project(camera);
          if (projVec.z >= 1 || projVec.z <= -1) continue;
          const sx = (projVec.x * 0.5 + 0.5) * width;
          const sy = (-projVec.y * 0.5 + 0.5) * height;
          const dx = sx - pointer.px;
          const dy = sy - pointer.py;
          const dSq = dx * dx + dy * dy;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            best = i;
            bestScreenX = sx;
            bestScreenY = sy;
          }
        }

        hoveredIdx = best;
        if (best >= 0) {
          hoverHalo.visible = true;
          hoverHalo.position.set(positions[best * 3], positions[best * 3 + 1], positions[best * 3 + 2]);
          hoverHalo.lookAt(camera.position);
          if (best !== lastHoveredIdx) {
            lastHoveredIdx = best;
            const p = pointsData[best];
            s.onHoverStar?.({
              id: p[0],
              title: p[1],
              year: p[2],
              clusterIdx: p[6],
              color: clustersData[p[6]]?.color || '#E59A4D',
              clusterLabel: clustersData[p[6]]?.label || 'Cinema',
              posterPath: p[8],
              genre: p[9],
              screenX: bestScreenX,
              screenY: bestScreenY,
            });
          }
        } else {
          hoverHalo.visible = false;
          if (lastHoveredIdx !== -1) {
            lastHoveredIdx = -1;
            s.onHoverStar?.(null);
          }
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('click', onClick);
      gridGeo.dispose();
      gridMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      starTexture.dispose();
      tickGeo.dispose();
      ringMatPrimary.dispose();
      ringMatSub.dispose();
      if (filamentLines) filamentLines.geometry.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [nebula]);

  if (webglFailed) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-[#0B0A09]"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 65% 55% at 62% 45%, rgba(229, 154, 77, 0.16), transparent 68%), radial-gradient(ellipse 45% 40% at 30% 70%, rgba(92, 200, 230, 0.08), transparent 65%)',
        }}
      />
    );
  }

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 z-0 cursor-crosshair select-none"
      aria-label="Interactive 3D film taste nebula"
    />
  );
}
