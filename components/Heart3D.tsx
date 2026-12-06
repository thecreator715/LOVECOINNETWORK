import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * A real 3D heart (extruded + bevelled, clear-coat material) that beats with a lub-dub pump.
 * Colours follow the active theme/network through the --primary-color / --accent-color CSS variables.
 */
export const cssColor = (name: string, fallback: string) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
};

export function heartShape(): THREE.Shape {
  const pts: THREE.Vector2[] = [];
  const N = 120;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push(new THREE.Vector2(x / 17, y / 17));
  }
  return new THREE.Shape(pts);
}

const g = (p: number, c: number, w: number) => Math.exp(-Math.pow((p - c) / w, 2));
/** lub-dub: a strong beat followed by a softer one, then rest */
export const pump = (p: number) => Math.min(1, g(p, 0.1, 0.055) + 0.62 * g(p, 0.33, 0.065));

const Heart3D: React.FC<{ size?: number; className?: string; bpm?: number }> = ({ size = 48, className = '', bpm = 66 }) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
      return; // no WebGL: the canvas stays empty
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(size, size, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    camera.position.set(0, 0.05, 5.4);

    const geo = new THREE.ExtrudeGeometry(heartShape(), {
      depth: 0.55, bevelEnabled: true, bevelThickness: 0.32, bevelSize: 0.26, bevelSegments: 10, curveSegments: 64,
    });
    geo.center();
    geo.computeVertexNormals();

    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(cssColor('--primary-color', '#ff4d4d')),
      roughness: 0.28, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12,
      emissive: new THREE.Color(cssColor('--primary-color', '#ff4d4d')), emissiveIntensity: 0.12,
    });
    const heart = new THREE.Mesh(geo, mat);
    const group = new THREE.Group();
    group.add(heart);
    scene.add(group);

    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(-2.5, 3, 4); scene.add(key);
    const rim = new THREE.DirectionalLight(new THREE.Color(cssColor('--accent-color', '#ff9a62')), 2.2); rim.position.set(3, -1.5, -2.5); scene.add(rim);
    const fill = new THREE.PointLight(0xffffff, 12, 12); fill.position.set(1.8, 0.6, 3.6); scene.add(fill);

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, lastColor = 0;
    const start = performance.now();
    const period = 60000 / bpm;

    const tick = (now: number) => {
      const t = now - start;
      if (now - lastColor > 400) {
        lastColor = now;
        const c = new THREE.Color(cssColor('--primary-color', '#ff4d4d'));
        mat.color.copy(c); mat.emissive.copy(c);
        rim.color.set(cssColor('--accent-color', '#ff9a62'));
      }
      const p = reduce ? 0 : ((t % period) / period);
      const k = pump(p);
      const s = 1 + 0.17 * k;
      group.scale.setScalar(s);
      mat.emissiveIntensity = 0.1 + 0.55 * k;
      group.rotation.set(0, 0, 0);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      geo.dispose(); mat.dispose(); renderer.dispose();
    };
  }, [size, bpm]);

  return <canvas ref={ref} className={className} style={{ width: size, height: size, display: 'block', filter: 'drop-shadow(0 6px 18px var(--primary-glow))' }} aria-label="LoveCoin heart" />;
};

export default Heart3D;
