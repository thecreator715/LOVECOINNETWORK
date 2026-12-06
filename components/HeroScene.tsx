import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { cssColor, heartShape, pump } from './Heart3D';
import { useNetwork } from '../services/network';

const sprite = (inner: string, outer: string) => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner); g.addColorStop(0.35, outer); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};

/**
 * Interactive hero: a pumping 3D heart inside a particle field, orbiting "ledger blocks" and
 * ripples. A bright ripple is emitted every time the connected network closes a ledger.
 */
const HeroScene: React.FC<{ className?: string; bpm?: number }> = ({ className = '', bpm = 62 }) => {
  const host = useRef<HTMLDivElement>(null);
  const { subscribeLedger } = useNetwork();
  const ledgerKick = useRef<(e?: any) => void>(() => {});

  useEffect(() => subscribeLedger(() => ledgerKick.current()), [subscribeLedger]);

  useEffect(() => {
    const el = host.current; if (!el) return;
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'width:100%;height:100%;display:block';
    el.appendChild(canvas);
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); }
    catch { el.removeChild(canvas); return; }
    const small = window.innerWidth < 640;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
    camera.position.set(0, 0, 8.2);

    const primary = new THREE.Color(cssColor('--primary-color', '#ff4d4d'));
    const accent = new THREE.Color(cssColor('--accent-color', '#ff9a62'));

    // heart
    const geo = new THREE.ExtrudeGeometry(heartShape(), { depth: 0.6, bevelEnabled: true, bevelThickness: 0.34, bevelSize: 0.28, bevelSegments: 12, curveSegments: 72 });
    geo.center(); geo.computeVertexNormals();
    const mat = new THREE.MeshPhysicalMaterial({ color: primary, roughness: 0.22, metalness: 0.08, clearcoat: 1, clearcoatRoughness: 0.08, emissive: primary, emissiveIntensity: 0.12, sheen: 0.6, sheenColor: accent });
    const heart = new THREE.Mesh(geo, mat);
    heart.scale.setScalar(1.55);
    const rig = new THREE.Group(); rig.add(heart); scene.add(rig);

    // glow behind
    const glowMat = new THREE.SpriteMaterial({ map: sprite('rgba(255,255,255,.9)', 'rgba(255,255,255,.25)'), color: primary, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 });
    const glow = new THREE.Sprite(glowMat); glow.scale.set(8, 8, 1); glow.position.z = -1.5; scene.add(glow);

    // lights
    scene.add(new THREE.AmbientLight(0xffffff, 0.5));
    const key = new THREE.DirectionalLight(0xffffff, 2.8); key.position.set(-3, 3.5, 5); scene.add(key);
    const rim = new THREE.DirectionalLight(accent, 2.6); rim.position.set(4, -2, -3); scene.add(rim);
    const fill = new THREE.PointLight(0xffffff, 16, 16); fill.position.set(2, 0.5, 4.5); scene.add(fill);

    // particles
    const N = small ? 380 : 800;
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const r = 2.8 + Math.random() * 3.8, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th); pos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th) * 0.75; pos[i * 3 + 2] = r * Math.cos(ph) - 1;
      const c = primary.clone().lerp(accent, Math.random()); col.set([c.r, c.g, c.b], i * 3); seed[i] = Math.random() * 6.28;
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pm = new THREE.PointsMaterial({ size: 0.075, map: sprite('rgba(255,255,255,1)', 'rgba(255,255,255,.35)'), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9, sizeAttenuation: true });
    const points = new THREE.Points(pg, pm); scene.add(points);

    // orbit rings + ledger blocks
    const ringMats: THREE.MeshBasicMaterial[] = [];
    const rings: THREE.Mesh[] = [];
    [[3.1, 0.3, 0.2], [3.7, -0.5, 1.1], [4.3, 1.0, -0.4]].forEach(([r, rx, rz], i) => {
      const m = new THREE.MeshBasicMaterial({ color: i % 2 ? accent : primary, transparent: true, opacity: 0.35 - i * 0.07, blending: THREE.AdditiveBlending, depthWrite: false });
      const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 8, 160), m); t.rotation.x = Math.PI / 2 + rx; t.rotation.z = rz; scene.add(t); rings.push(t); ringMats.push(m);
    });
    const blocks: { m: THREE.Mesh; mat: THREE.MeshStandardMaterial; ring: number; a: number; sp: number; flash: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const bm = new THREE.MeshStandardMaterial({ color: 0x111118, emissive: i % 2 ? accent : primary, emissiveIntensity: 0.5, metalness: 0.6, roughness: 0.3 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), bm); scene.add(m);
      blocks.push({ m, mat: bm, ring: i % 3, a: (i / 12) * 6.28, sp: 0.15 + (i % 3) * 0.06, flash: 0 });
    }

    // ripples
    type Ripple = { mesh: THREE.Mesh; born: number; life: number; peak: number };
    const ripples: Ripple[] = [];
    const rippleGeo = new THREE.RingGeometry(0.97, 1, 96);
    const spawn = (strong: boolean) => {
      const m = new THREE.MeshBasicMaterial({ color: strong ? accent : primary, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
      const mesh = new THREE.Mesh(rippleGeo, m); mesh.position.z = -0.4; scene.add(mesh);
      ripples.push({ mesh, born: performance.now(), life: strong ? 1900 : 1500, peak: strong ? 0.9 : 0.3 });
    };
    ledgerKick.current = () => { spawn(true); const b = blocks[Math.floor(Math.random() * blocks.length)]; b.flash = 1; };

    // sizing + pointer
    const resize = () => { const w = el.clientWidth || 300, h = el.clientHeight || 300; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e: PointerEvent) => { const r = el.getBoundingClientRect(); ptr.tx = ((e.clientX - r.left) / r.width - 0.5) * 2; ptr.ty = ((e.clientY - r.top) / r.height - 0.5) * 2; };
    const onLeave = () => { ptr.tx = 0; ptr.ty = 0; };
    el.addEventListener('pointermove', onMove); el.addEventListener('pointerleave', onLeave);

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const period = 60000 / bpm;
    let raf = 0, last = performance.now(), lastCol = 0, lastBeat = -1, visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.01 }); io.observe(el);

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!visible) { last = now; return; }
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (now - lastCol > 400) {
        lastCol = now;
        primary.set(cssColor('--primary-color', '#ff4d4d')); accent.set(cssColor('--accent-color', '#ff9a62'));
        mat.color.copy(primary); mat.emissive.copy(primary); mat.sheenColor.copy(accent); rim.color.copy(accent); glowMat.color.copy(primary);
        rings.forEach((r, i) => ringMats[i].color.copy(i % 2 ? accent : primary));
        const c = pg.getAttribute('color') as THREE.BufferAttribute;
        for (let i = 0; i < N; i += 7) { const cc = primary.clone().lerp(accent, (i % 11) / 11); c.setXYZ(i, cc.r, cc.g, cc.b); }
        c.needsUpdate = true;
      }
      const t = reduce ? 0 : now;
      const phase = (t % period) / period, k = reduce ? 0 : pump(phase);
      const beatIndex = Math.floor(t / period);
      if (!reduce && beatIndex !== lastBeat) { lastBeat = beatIndex; spawn(false); }

      heart.scale.setScalar(1.55 * (1 + 0.15 * k));
      mat.emissiveIntensity = 0.1 + 0.6 * k;
      glow.scale.setScalar(8 * (1 + 0.1 * k)); glowMat.opacity = 0.42 + 0.35 * k;
      ptr.x += (ptr.tx - ptr.x) * 0.06; ptr.y += (ptr.ty - ptr.y) * 0.06;
      rig.rotation.y = Math.sin(t / 1700) * 0.45 + ptr.x * 0.55;
      rig.rotation.x = Math.sin(t / 2300) * 0.08 + ptr.y * 0.3 + 0.06;
      points.rotation.y += dt * 0.04; points.rotation.x = ptr.y * 0.08;
      points.position.x = ptr.x * 0.25; points.position.y = -ptr.y * 0.2;
      rings.forEach((r, i) => { r.rotation.z += dt * (0.05 + i * 0.03) * (i % 2 ? -1 : 1); });
      blocks.forEach(b => {
        b.a += dt * b.sp; const R = 3.1 + b.ring * 0.6; const tilt = [0.3, -0.5, 1.0][b.ring];
        const x = Math.cos(b.a) * R, y0 = Math.sin(b.a) * R;
        b.m.position.set(x, y0 * Math.sin(tilt) * 0.55, y0 * Math.cos(tilt) * 0.5 - 0.2);
        b.m.rotation.x += dt * 0.8; b.m.rotation.y += dt * 0.6;
        b.flash = Math.max(0, b.flash - dt * 0.9);
        b.mat.emissiveIntensity = 0.45 + b.flash * 3.2; b.m.scale.setScalar(1 + b.flash * 0.9);
      });
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i]; const u = (performance.now() - r.born) / r.life;
        if (u >= 1) { scene.remove(r.mesh); (r.mesh.material as THREE.Material).dispose(); ripples.splice(i, 1); continue; }
        const s = 1.2 + u * 4.2; r.mesh.scale.set(s, s, 1);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = r.peak * (1 - u) * (1 - u);
        (r.mesh.material as THREE.MeshBasicMaterial).color.copy(r.peak > 0.5 ? accent : primary);
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerleave', onLeave);
      ledgerKick.current = () => {};
      geo.dispose(); mat.dispose(); pg.dispose(); pm.dispose(); glowMat.dispose(); rippleGeo.dispose();
      ripples.forEach(r => (r.mesh.material as THREE.Material).dispose());
      renderer.dispose(); if (canvas.parentNode === el) el.removeChild(canvas);
    };
  }, [bpm]);

  return <div ref={host} className={className} style={{ touchAction: 'pan-y' }} aria-hidden />;
};

export default HeroScene;
