import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import * as xrpl from 'xrpl';
import { Flame, Trophy, Volume2, VolumeX, Zap, Crown, Swords, Timer, ShieldCheck, RefreshCw, ExternalLink, Coins } from 'lucide-react';
import { CHAIN } from '../services/chain';
import { useNetwork } from '../services/network';
import { FAUCET_URL } from '../services/faucet';
import { heartShape, pump } from './Heart3D';
import { executeWithXrplFailover } from '../services/xrplClient';
import { LOVE_HEX, hexStr, reserveWallet } from '../services/bonds';

const SERIF = "'Cinzel','Trajan Pro','Palatino Linotype','Book Antiqua',Georgia,serif";
const GOLD = '#e8c26a';
const ROUND_MS = 15000, BONUS_MS = 3000, TAP = 0.01;
interface Props { onUpdateBalance?: (n: number) => void; currentTheme?: string }
type Entry = { a: string; taps: number; amount: number; ts: number; name?: string };
interface Board { board: Entry[]; allTime: Entry[]; totals: { rounds: number; taps: number; paid: number; best: number }; me: { name: string; playsUsed: number; freeLeft: number; resetAt: number; usedToday: number; nextAt: number } | null; dailyCap: number; free: number; fee: number; feeWallet: string; }
interface Result { taps: number; b10: number; b50: number; b100: number; base: number; bonus: number; total: number; bonuses: number[]; practice: boolean; hash?: string; paid?: number; err?: string; }
interface Float { id: number; x: number; y: number; t: string; big: boolean }

const post = async (path: string, body: any) => {
  try { const r = await fetch(`${FAUCET_URL}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chain: CHAIN.id, ...body }) }); const j: any = await r.json().catch(() => ({})); return r.ok ? j : { error: j.error || `Service returned ${r.status}` }; } catch { return { error: 'Could not reach the Heartbeat service.' }; }
};

export const Heartbeat: React.FC<Props> = ({ onUpdateBalance }) => {
  const { cfg } = useNetwork();
  const mount = useRef<HTMLDivElement>(null);
  const finishRef = useRef<() => void>(() => {});
  const [wallet, setWallet] = useState<xrpl.Wallet | null>(null);
  const [phase, setPhase] = useState<'idle' | 'count' | 'play' | 'done'>('idle');
  const [count, setCount] = useState(3);
  const [hud, setHud] = useState({ taps: 0, left: ROUND_MS, heat: 0, mult: 1, bonusLeft: 0, earned: 0 });
  const [res, setRes] = useState<Result | null>(null);
  const [board, setBoard] = useState<Board | null>(null);
  const [muted, setMuted] = useState(() => localStorage.getItem('hb_muted') === '1');
  const [floats, setFloats] = useState<Float[]>([]);
  const [best, setBest] = useState(() => parseInt(localStorage.getItem('hb_best') || '0') || 0);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'today' | 'all'>('all');
  const [name, setName] = useState(() => localStorage.getItem('hb_name') || '');
  const [nameMsg, setNameMsg] = useState('');
  const [err, setErr] = useState('');
  const live = !!FAUCET_URL && !!wallet;
  const S = useRef({ phase: 'idle' as string, taps: 0, heat: 0, kick: 0, bonusUntil: 0, mult: 1, b: { 1: 0, 10: 0, 50: 0, 100: 0 } as Record<number, number>, bonuses: [] as number[], start: 0, id: '', muted, lastBeat: 0, earned: 0 });
  const audio = useRef<AudioContext | null>(null);
  const fid = useRef(0);
  useEffect(() => { S.current.muted = muted; localStorage.setItem('hb_muted', muted ? '1' : '0'); }, [muted]);
  useEffect(() => { const seed = localStorage.getItem('xrpl_wallet_seed'); if (seed) try { setWallet(xrpl.Wallet.fromSeed(seed)); } catch {} }, []);

  const loadBoard = useCallback(async () => { if (!FAUCET_URL) return; try { const j: any = await (await fetch(`${FAUCET_URL}/lc/heart/board?chain=${CHAIN.id}${wallet ? `&address=${wallet.address}` : ''}`)).json(); if (j.ok) setBoard(j); } catch {} }, [wallet]);
  useEffect(() => { loadBoard(); const t = setInterval(loadBoard, 30000); return () => clearInterval(t); }, [loadBoard]);

  // ---------- audio ----------
  const ac = () => { if (!audio.current) { const C = window.AudioContext || (window as any).webkitAudioContext; if (C) audio.current = new C(); } audio.current?.resume?.(); return audio.current; };
  const tone = (f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine', delay = 0) => {
    if (S.current.muted) return; const a = ac(); if (!a) return; const t = a.currentTime + delay; const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  };
  const thump = (heat: number, bonus: boolean) => { tone(92 + heat * 0.9, 38, 0.18, 0.5); tone(220 + heat * 3, 110, 0.07, 0.12, 'triangle'); if (bonus) { tone(660, 990, 0.12, 0.12, 'square'); tone(990, 1480, 0.1, 0.07, 'sine', 0.05); } };
  const horn = () => { tone(110, 112, 0.7, 0.28, 'sawtooth'); tone(165, 166, 0.7, 0.2, 'sawtooth'); tone(220, 222, 0.7, 0.14, 'sawtooth'); };
  const fanfare = () => { [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, f * 1.002, 0.35, 0.16, 'triangle', i * 0.11)); };
  const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch {} };

  // ---------- 3D scene ----------
  useEffect(() => {
    const host = mount.current; if (!host) return;
    let renderer: THREE.WebGLRenderer; try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
    const cv = renderer.domElement; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:pointer'; host.appendChild(cv);
    const scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 60); cam.position.set(0, 0.1, 6.2);
    const geo = new THREE.ExtrudeGeometry(heartShape(), { depth: 0.7, bevelEnabled: true, bevelThickness: 0.4, bevelSize: 0.3, bevelSegments: 14, curveSegments: 80 }); geo.center(); geo.computeVertexNormals(); geo.computeBoundingBox(); const bb = geo.boundingBox!; const HW = (bb.max.x - bb.min.x) / 2, HH = (bb.max.y - bb.min.y) / 2;
    const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#9d0820'), roughness: 0.22, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08, emissive: new THREE.Color('#ff1c3a'), emissiveIntensity: 0.2, sheen: 1, sheenColor: new THREE.Color('#ff8a8a') });
    const heart = new THREE.Mesh(geo, mat); heart.scale.setScalar(1.55); scene.add(heart);
    const rim = new THREE.PointLight('#e8c26a', 40, 20); rim.position.set(-3.2, 2.6, 3.4); scene.add(rim);
    const core = new THREE.PointLight('#ff2a48', 6, 16); core.position.set(0, 0, 2.6); scene.add(core);
    const back = new THREE.PointLight('#ff6a2a', 18, 20); back.position.set(2.8, -2, -2.4); scene.add(back); scene.add(new THREE.AmbientLight('#ffb8c0', 0.35));
    // embers
    const N = 160; const pos = new Float32Array(N * 3), spd = new Float32Array(N); for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 7; pos[i * 3 + 1] = (Math.random() - 0.5) * 6; pos[i * 3 + 2] = (Math.random() - 0.5) * 3; spd[i] = 0.2 + Math.random() * 0.8; }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pm = new THREE.PointsMaterial({ color: '#ffb347', size: 0.045, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }); const pts = new THREE.Points(pg, pm); scene.add(pts);
    const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
    const resize = () => { const w = host.clientWidth, h = host.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); const t = Math.tan((34 * Math.PI) / 360); const zw = (HW * 1.55 * 1.35) / (t * (w / h)), zh = (HH * 1.55 * 1.5) / t; cam.position.z = Math.max(6.2, zw, zh) + 0.7; };
    resize(); const ro = new ResizeObserver(resize); ro.observe(host);
    let raf = 0, t0 = performance.now(), pointerShake = 0, lastHud = 0;
    const onDown = (e: PointerEvent) => {
      const st = S.current; if (st.phase !== 'play') return; e.preventDefault();
      const r = cv.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, cam);
      if (!ray.intersectObject(heart).length) { pointerShake = 1; return; }
      const now = performance.now(); const inBonus = now < st.bonusUntil; const m = inBonus ? st.mult : 1;
      st.taps++; st.b[m] = (st.b[m] || 0) + 1; st.kick = Math.min(0.5, st.kick + 0.2); st.earned += TAP * m;
      if (!inBonus) { st.heat = Math.min(100, st.heat + 1.8); if (st.heat >= 100) { const n = st.bonuses.length; const roll = Math.random(); const mu = n === 0 ? 10 : roll < 0.12 + n * 0.04 ? 100 : roll < 0.5 ? 50 : 10; st.mult = mu; st.bonusUntil = now + BONUS_MS; st.bonuses.push(mu); st.heat = 100; horn(); buzz([40, 30, 80, 30, 120]); } }
      thump(st.heat, inBonus); if (!inBonus) buzz(10); else buzz([14, 8, 14]);
      const id = ++fid.current; setFloats(f => [...f.slice(-14), { id, x: e.clientX - r.left, y: e.clientY - r.top, t: `+${(TAP * m).toFixed(2)}`, big: m > 1 }]); setTimeout(() => setFloats(f => f.filter(x => x.id !== id)), 900);
    };
    cv.addEventListener('pointerdown', onDown);
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop); const st = S.current; const dt = Math.min(0.05, (now - t0) / 1000); t0 = now;
      const inBonus = now < st.bonusUntil; if (st.phase === 'play') { if (inBonus) st.heat = 100; else { st.heat = Math.max(0, st.heat - dt * 12); if (st.mult > 1 && st.bonusUntil && now >= st.bonusUntil) { st.mult = 1; st.heat = 0; } } } else if (st.phase !== 'count') st.heat = Math.max(0, st.heat - dt * 30);
      const bpm = 58 + st.heat * 1.5 + (inBonus ? 40 : 0) + (st.phase === 'play' ? 10 : 0); const ph = ((now / 1000) * bpm / 60) % 1;
      st.kick *= Math.pow(0.001, dt); const sc = 1.55 * (1 + 0.075 * pump(ph) + st.kick * 0.5); heart.scale.setScalar(sc);
      heart.rotation.y = Math.sin(now / 1800) * 0.35 + Math.sin(now / 420) * 0.04 * (st.heat / 100); heart.rotation.x = Math.sin(now / 2300) * 0.08; heart.rotation.z = pointerShake * Math.sin(now / 25) * 0.05; pointerShake *= 0.9;
      const h = st.heat / 100; mat.emissiveIntensity = 0.18 + h * 1.5 + (inBonus ? 0.7 : 0) + pump(ph) * 0.25; mat.emissive.set(inBonus ? (st.mult >= 100 ? '#ffd24a' : st.mult >= 50 ? '#ff7a2a' : '#ff3a5a') : '#ff1c3a');
      core.intensity = 4 + h * 40 + pump(ph) * 8; back.intensity = 14 + h * 40;
      const p = pg.attributes.position as THREE.BufferAttribute; for (let i = 0; i < N; i++) { let y = p.getY(i) + dt * spd[i] * (0.4 + h * 3 + (inBonus ? 2 : 0)); if (y > 3.2) { y = -3.2; p.setX(i, (Math.random() - 0.5) * 7); } p.setY(i, y); } p.needsUpdate = true; pm.size = 0.04 + h * 0.04; pm.color.set(inBonus ? '#ffe08a' : '#ff9a4a');
      renderer.render(scene, cam);
      if (now - lastHud > 90) { lastHud = now; const left = st.phase === 'play' ? Math.max(0, ROUND_MS - (now - st.start)) : ROUND_MS; setHud({ taps: st.taps, left, heat: st.heat, mult: inBonus ? st.mult : 1, bonusLeft: inBonus ? st.bonusUntil - now : 0, earned: st.earned }); if (st.phase === 'play' && left <= 0) finishRef.current(); }
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); cv.removeEventListener('pointerdown', onDown); renderer.dispose(); geo.dispose(); mat.dispose(); pg.dispose(); pm.dispose(); host.removeChild(cv); };
  }, []);

  const finish = useCallback(async () => {
    const st = S.current; if (st.phase !== 'play') return; st.phase = 'done'; setPhase('done'); fanfare(); buzz([60, 40, 60, 40, 160]);
    const b10 = st.b[10] || 0, b50 = st.b[50] || 0, b100 = st.b[100] || 0, base = st.b[1] || 0;
    const r: Result = { taps: st.taps, b10, b50, b100, base: base * TAP, bonus: (b10 * 10 + b50 * 50 + b100 * 100) * TAP, total: (base + b10 * 10 + b50 * 50 + b100 * 100) * TAP, bonuses: [...st.bonuses], practice: !st.id };
    setRes(r); if (st.taps > best) { setBest(st.taps); localStorage.setItem('hb_best', String(st.taps)); }
    if (st.id && wallet && st.taps > 0) {
      setBusy(true); const j = await post('/lc/heart/claim', { address: wallet.address, id: st.id, taps: st.taps, b10, b50, b100 }); setBusy(false); loadBoard();
      if (j.ok && j.self) { setRes({ ...r, err: 'This is the fee wallet itself, so no transfer was needed. Score recorded.' }); loadBoard(); }
      else if (j.ok) { setRes({ ...r, hash: j.hash, paid: j.amount }); if (j.amount) { const cur = parseFloat(localStorage.getItem(CHAIN.balanceKey) || '0') || 0; const nb = cur + j.amount; localStorage.setItem(CHAIN.balanceKey, String(nb)); onUpdateBalance?.(nb); } loadBoard(); }
      else setRes({ ...r, err: j.error });
    }
  }, [wallet, best]);
  finishRef.current = finish;

  const saveName = async () => {
    const n = name.replace(/[^A-Za-z0-9 _.\-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16); setName(n);
    if (n.length < 3) { setNameMsg('Use 3 to 16 letters or numbers.'); return; }
    localStorage.setItem('hb_name', n);
    if (!wallet || !FAUCET_URL) { setNameMsg('Connect a wallet in the Wallet tab to put your name on the board.'); return; }
    setNameMsg('Sign with your wallet…'); setBusy(true);
    try {
      const tx: any = { TransactionType: 'AccountSet', Account: wallet.address, Memos: [{ Memo: { MemoType: hexStr('app'), MemoData: hexStr(`HBNAME:${n}`) } }] };
      const hash: string = await executeWithXrplFailover(async (client: any) => { const r: any = await client.submitAndWait(wallet.sign(await client.autofill(tx)).tx_blob); const c = r?.result?.meta?.TransactionResult; if (c !== 'tesSUCCESS') throw new Error(c || 'Signature rejected'); return r.result.hash as string; });
      const j = await post('/lc/heart/name', { address: wallet.address, name: n, hash });
      setNameMsg(j.ok ? 'Name saved to your wallet.' : (j.error || 'Could not save.')); loadBoard();
    } catch (e: any) { setNameMsg(String(e?.message || e).slice(0, 120)); }
    setBusy(false);
  };
  const payFee = async (): Promise<string> => {
    const dest = board?.feeWallet || await reserveWallet(); if (!dest) throw new Error('Fee wallet unavailable.');
    const tx: any = { TransactionType: 'Payment', Account: wallet!.address, Destination: dest, Amount: { currency: LOVE_HEX, issuer: CHAIN.loveIssuer, value: String(board?.fee ?? 5) }, Memos: [{ Memo: { MemoType: hexStr('app'), MemoData: hexStr('HEARTBEAT_PLAY') } }] };
    return executeWithXrplFailover(async (client: any) => { const r: any = await client.submitAndWait(wallet!.sign(await client.autofill(tx)).tx_blob); const c = r?.result?.meta?.TransactionResult; if (c !== 'tesSUCCESS') throw new Error(c || 'Payment rejected'); return r.result.hash as string; });
  };
  const begin = async () => {
    setErr(''); setRes(null); ac(); const st = S.current; let id = '';
    if (FAUCET_URL && wallet) {
      setBusy(true);
      try {
        let payHash = '';
        if (board?.me && board.me.freeLeft <= 0 && wallet.address !== board.feeWallet) payHash = await payFee();
        const j = await post('/lc/heart/start', { address: wallet.address, payHash: payHash || undefined });
        if (j.ok) id = j.id; else { setErr(j.error || 'Could not start a paid round.'); loadBoard(); setBusy(false); return; }
      } catch (e: any) { setErr(String(e?.message || e).slice(0, 140)); setBusy(false); return; }
      setBusy(false); loadBoard();
    }
    Object.assign(st, { phase: 'count', taps: 0, heat: 0, kick: 0, bonusUntil: 0, mult: 1, b: { 1: 0, 10: 0, 50: 0, 100: 0 }, bonuses: [], id, earned: 0 }); setPhase('count');
    for (let n = 3; n >= 1; n--) { setCount(n); tone(n === 1 ? 880 : 660, n === 1 ? 880 : 660, 0.15, 0.2, 'square'); buzz(25); await new Promise(r => setTimeout(r, 800)); }
    setCount(0); st.start = performance.now(); st.phase = 'play'; setPhase('play'); horn(); buzz([50, 30, 50]);
  };

  const heatPct = hud.heat; const inBonus = hud.mult > 1;
  const tierName = hud.mult >= 100 ? 'DRAGONFIRE ×100' : hud.mult >= 50 ? 'WILDFIRE ×50' : hud.mult >= 10 ? 'FRENZY ×10' : '';
  const fmtAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
  const me = board?.me || null; const cd = me?.nextAt && me.nextAt > Date.now() ? Math.ceil((me.nextAt - Date.now()) / 1000) : 0; const needFee = !!me && me.freeLeft <= 0; const fee = board?.fee ?? 5;
  const untilReset = me && me.resetAt > Date.now() ? Math.max(1, Math.ceil((me.resetAt - Date.now()) / 3600000)) : 0;

  return (
    <div className="space-y-6" style={{ fontFamily: 'inherit' }}>
      <div className="relative overflow-hidden rounded-[2rem] p-7 md:p-9" style={{ background: 'radial-gradient(60rem 24rem at 15% -10%,rgba(190,20,50,.35),transparent 60%),radial-gradient(40rem 20rem at 100% 100%,rgba(232,194,106,.16),transparent 60%),#07040a', border: `1px solid ${GOLD}33` }}>
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 text-[10px] font-extrabold tracking-[0.3em] uppercase" style={{ color: GOLD }}><Crown size={13} /> New · Game of Hearts</div>
            <h2 className="mt-3 text-4xl md:text-6xl font-black leading-none text-white" style={{ fontFamily: SERIF, letterSpacing: '.04em' }}>HEART<span style={{ color: GOLD }}>BEAT</span></h2>
            <p className="mt-3 text-zinc-400 max-w-xl text-sm md:text-base">Awaken the Heart of the Realm. Tap it as fast as you can for 15 seconds. Every tap earns <b style={{ color: GOLD }}>0.01 LOVE</b>. Feed the fire and bonus rounds ignite at <b className="text-white">×10, ×50 and ×100</b>.</p>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">{[['Rounds', board ? board.totals.rounds.toLocaleString() : '-'], ['Paid out', board ? `${board.totals.paid.toFixed(1)}` : '-'], ['Best round', board ? `${board.totals.best.toFixed(2)}` : '-']].map(([k, v]) => <div key={k} className="rounded-2xl px-4 py-3" style={{ background: 'rgba(255,255,255,.04)', border: `1px solid ${GOLD}22` }}><div className="text-lg font-black text-white num">{v}</div><div className="text-[9px] font-extrabold tracking-[0.2em] uppercase text-zinc-500">{k}</div></div>)}</div>
        </div>
      </div>

      <div className="grid xl:grid-cols-[1.6fr_1fr] gap-6">
        <div className="relative rounded-[2rem] overflow-hidden select-none xl:!h-auto xl:min-h-[640px]" style={{ height: 'min(74vh, 640px)', minHeight: 440, background: `radial-gradient(circle at 50% 46%,rgba(${inBonus ? '255,170,40' : '200,20,50'},${0.12 + heatPct / 260}) 0%,transparent 55%),linear-gradient(#0a0508,#050205)`, border: `1px solid ${inBonus ? '#ffd24a' : GOLD + '44'}`, boxShadow: `0 0 ${20 + heatPct}px ${inBonus ? 'rgba(255,200,60,.35)' : `rgba(220,30,60,${0.12 + heatPct / 400})`}, inset 0 0 80px rgba(0,0,0,.7)` }}>
          <div ref={mount} className="absolute inset-0" />
          {/* HUD */}
          <div className="absolute top-4 left-4 right-4 flex items-start justify-between pointer-events-none">
            <div><div className="text-[9px] font-extrabold tracking-[0.25em] uppercase text-zinc-500">Taps</div><div className="text-4xl md:text-5xl font-black text-white num" style={{ fontFamily: SERIF }}>{hud.taps}</div></div>
            <div className="text-center"><div className="text-[9px] font-extrabold tracking-[0.25em] uppercase text-zinc-500">Time</div><div className="text-4xl md:text-5xl font-black num" style={{ fontFamily: SERIF, color: hud.left < 4000 && phase === 'play' ? '#ff4d5e' : '#fff' }}>{(hud.left / 1000).toFixed(1)}</div></div>
            <div className="text-right"><div className="text-[9px] font-extrabold tracking-[0.25em] uppercase text-zinc-500">Earned</div><div className="text-4xl md:text-5xl font-black num" style={{ fontFamily: SERIF, color: GOLD }}>{hud.earned.toFixed(2)}</div></div>
          </div>
          <div className="absolute left-5 right-5 bottom-5 pointer-events-none">
            <div className="flex items-center justify-between text-[10px] font-extrabold tracking-[0.22em] uppercase mb-1.5"><span style={{ color: inBonus ? '#ffd24a' : '#ff7a8a' }}>{inBonus ? tierName : 'Heat'}</span><span className="text-zinc-500">{inBonus ? `${(hud.bonusLeft / 1000).toFixed(1)}s` : `${Math.round(heatPct)}%`}</span></div>
            <div className="h-3 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,.07)' }}><div className="h-full rounded-full" style={{ width: `${inBonus ? (hud.bonusLeft / BONUS_MS) * 100 : heatPct}%`, background: inBonus ? 'linear-gradient(90deg,#ff7a2a,#ffd24a)' : 'linear-gradient(90deg,#7a0a22,#ff2a48,#ffb347)', boxShadow: `0 0 18px ${inBonus ? '#ffd24a' : '#ff2a48'}` }} /></div>
          </div>
          {inBonus && <div className="absolute inset-x-0 top-[26%] text-center pointer-events-none"><div className="text-5xl md:text-7xl font-black" style={{ fontFamily: SERIF, color: '#ffd24a', textShadow: '0 0 30px #ff7a2a', animation: 'hbpop .5s ease-out' }}>{tierName}</div></div>}
          {floats.map(f => <div key={f.id} className="absolute pointer-events-none font-black num" style={{ left: f.x - 20, top: f.y - 20, fontSize: f.big ? 30 : 20, color: f.big ? '#ffd24a' : '#ffd6dc', textShadow: '0 0 12px rgba(255,60,80,.9)', animation: 'hbfloat .9s ease-out forwards' }}>{f.t}</div>)}
          {phase === 'count' && <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ background: 'rgba(0,0,0,.35)' }}><div key={count} className="text-[9rem] font-black" style={{ fontFamily: SERIF, color: GOLD, textShadow: '0 0 40px #c8143a', animation: 'hbpop .6s ease-out' }}>{count || ''}</div></div>}
          {(phase === 'idle' || phase === 'done') && (
            <div className="absolute inset-0 flex flex-col items-center justify-end pb-16 md:pb-20 px-5" style={{ background: 'linear-gradient(transparent 40%,rgba(5,2,5,.88))' }}>
              {res && <div className="mb-5 w-full max-w-md rounded-3xl p-5 text-center" style={{ background: 'rgba(8,4,8,.85)', border: `1px solid ${GOLD}55`, backdropFilter: 'blur(6px)' }}>
                <div className="text-[10px] font-extrabold tracking-[0.3em] uppercase" style={{ color: GOLD }}>Round complete</div>
                <div className="text-5xl font-black text-white num mt-1" style={{ fontFamily: SERIF }}>{res.total.toFixed(2)} <span className="text-lg text-zinc-400">LOVE</span></div>
                <div className="grid grid-cols-3 gap-2 mt-3 text-[11px] font-bold">{[['Taps', res.taps], ['Base', res.base.toFixed(2)], ['Bonus', res.bonus.toFixed(2)]].map(([k, v]) => <div key={String(k)} className="rounded-xl bg-white/5 py-2"><div className="text-white num text-sm">{v}</div><div className="text-zinc-500 uppercase tracking-widest text-[9px]">{k}</div></div>)}</div>
                {res.bonuses.length > 0 && <div className="mt-2 text-xs text-zinc-300">Bonus rounds: {res.bonuses.map((b, i) => <b key={i} style={{ color: GOLD }}> ×{b}</b>)}</div>}
                <div className="mt-3 text-xs font-semibold">{busy ? <span className="text-zinc-400 inline-flex items-center gap-1.5"><RefreshCw size={12} className="animate-spin" /> Sending your LOVE…</span> : res.practice ? <span className="text-amber-300">Practice round. Connect a wallet and the live service to earn LOVE.</span> : res.err ? <span className="text-red-300">{res.err}</span> : res.hash ? <span className="text-emerald-300">{(res.paid ?? 0).toFixed(2)} LOVE paid to your wallet. <a className="underline" href={`${cfg.explorer}/tx/${res.hash}`} target="_blank" rel="noreferrer">View tx <ExternalLink size={10} className="inline" /></a></span> : null}</div>
              </div>}
              {err && <div className="mb-3 text-xs font-bold text-red-300">{err}</div>}
              <button onClick={begin} disabled={busy || cd > 0} className="h-14 px-10 rounded-2xl text-sm font-black tracking-[0.25em] uppercase text-white cursor-pointer disabled:opacity-50" style={{ background: 'linear-gradient(135deg,#b3122e,#e8344f 55%,#e8c26a)', boxShadow: '0 12px 40px -8px rgba(220,30,60,.7)', fontFamily: SERIF }}>{busy ? 'Preparing…' : cd > 0 ? `Heart resting ${cd}s` : needFee ? `Play for ${fee} LOVE` : phase === 'done' ? 'Awaken again' : 'Awaken the heart'}</button>
              <div className="mt-3 text-[11px] text-zinc-500 font-semibold">{live ? (me ? (needFee ? `Free rounds used. Next free round in about ${untilReset}h, or play now for ${fee} LOVE.` : `${me.freeLeft} of ${board?.free ?? 35} free rounds left today · ${cfg.name}`) : `Paid rounds on ${cfg.name}`) : 'Practice mode · connect a wallet in the Wallet tab to earn'}</div>
            </div>)}
          <button onClick={() => setMuted(m => !m)} className="absolute top-[4.2rem] right-4 w-9 h-9 rounded-full flex items-center justify-center cursor-pointer text-zinc-300" style={{ background: 'rgba(255,255,255,.07)', border: '1px solid rgba(255,255,255,.12)' }}>{muted ? <VolumeX size={15} /> : <Volume2 size={15} />}</button>
        </div>

        <div className="space-y-5">
          <div className="rounded-3xl p-6 space-y-3" style={{ background: 'rgba(255,255,255,.03)', border: `1px solid ${GOLD}22` }}>
            <div className="flex items-center gap-2 text-white font-black" style={{ fontFamily: SERIF }}><Swords size={16} style={{ color: GOLD }} /> Your campaign</div>
            <div className="flex gap-2"><input value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && saveName()} maxLength={16} placeholder="Your name on the board" className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-black/40 border border-white/10 text-white text-sm" /><button onClick={saveName} className="h-10 px-4 rounded-xl text-xs font-black cursor-pointer text-black" style={{ background: GOLD }}>Save</button></div>
            <div className="text-[11px] text-zinc-500">{nameMsg || 'Saving signs a tiny network transaction from your wallet, so only you can set your name.'}</div>
            {[['Free rounds left', me ? `${me.freeLeft} / ${board?.free ?? 35}` : '-'], ['Best tap count', best], ['Prizes won all time', me && (me as any).won != null ? `${(me as any).won.toFixed(2)} LOVE` : '-'], ['Prize earned today', me && board ? `${me.usedToday.toFixed(2)} / ${board.dailyCap}` : '-'], ['Per tap', `${TAP} LOVE`], ['Round after free', `${fee} LOVE`]].map(([k, v]) => <div key={String(k)} className="flex justify-between text-sm border-b border-white/5 pb-2 last:border-0"><span className="text-zinc-400">{k}</span><span className="font-black text-white num">{v}</span></div>)}
          </div>
          <div className="rounded-3xl p-6" style={{ background: 'rgba(255,255,255,.03)', border: `1px solid ${GOLD}22` }}>
            <div className="flex items-center justify-between mb-3"><div className="flex items-center gap-2 text-white font-black" style={{ fontFamily: SERIF }}><Trophy size={16} style={{ color: GOLD }} /> Leaderboard</div><button onClick={loadBoard} className="text-zinc-500 hover:text-white cursor-pointer"><RefreshCw size={13} /></button></div>
            <div className="flex gap-1 mb-3 p-1 rounded-xl bg-black/30">{([['all', 'All time'], ['today', 'Today']] as const).map(([k, l]) => <button key={k} onClick={() => setTab(k)} className="flex-1 h-8 rounded-lg text-[11px] font-black uppercase tracking-widest cursor-pointer" style={tab === k ? { background: GOLD, color: '#000' } : { color: '#a1a1aa' }}>{l}</button>)}</div>
            {(() => { const rows = (tab === 'all' ? board?.allTime : board?.board) || []; return rows.length === 0 ? <div className="text-sm text-zinc-500 py-5 text-center">No rounds yet. Be the first.</div> : rows.slice(0, 10).map((b, i) => <div key={b.ts + b.a} className="flex items-center justify-between py-2 border-b border-white/5 last:border-0 text-sm"><div className="flex items-center gap-3 min-w-0"><span className="w-6 text-center font-black shrink-0" style={{ color: i < 3 ? GOLD : '#71717a' }}>{i + 1}</span><span className="truncate text-zinc-200 font-bold">{b.name || fmtAddr(b.a)}</span></div><div className="text-right shrink-0"><div className="font-black text-white num">{b.amount.toFixed(2)}</div><div className="text-[10px] text-zinc-500">{b.taps} taps · {(b.won || 0).toFixed(2)} won all time</div></div></div>); })()}
          </div>
          <div className="rounded-3xl p-6" style={{ background: 'rgba(255,255,255,.03)', border: `1px solid ${GOLD}22` }}>
            <div className="flex items-center gap-2 text-white font-black mb-3" style={{ fontFamily: SERIF }}><Flame size={16} style={{ color: GOLD }} /> Bonus rounds</div>
            {[['FRENZY', '×10', '0.10 / tap', '#ff5a6e'], ['WILDFIRE', '×50', '0.50 / tap', '#ff9a3a'], ['DRAGONFIRE', '×100', '1.00 / tap', '#ffd24a']].map(([n, m, p, c]) => <div key={n} className="flex items-center justify-between py-2 border-b border-white/5 last:border-0"><span className="font-black text-sm" style={{ color: c, fontFamily: SERIF }}>{n}</span><span className="text-white font-black num">{m}</span><span className="text-zinc-400 text-xs">{p}</span></div>)}
            <p className="text-[11px] text-zinc-500 mt-3 leading-relaxed">Fill the heat bar to trigger a 3 second bonus round. Each streak makes the bigger tiers more likely. Missing the heart does not count.</p>
          </div>
        </div>
      </div>
      <div className="rounded-2xl px-5 py-3.5 text-xs text-zinc-500 flex items-start gap-2" style={{ background: 'rgba(255,255,255,.025)', border: '1px solid rgba(255,255,255,.06)' }}><ShieldCheck size={14} className="shrink-0 mt-0.5 text-zinc-400" /> Rounds are timed by the game service. You get {board?.free ?? 35} free rounds every 24 hours, then each round costs {fee} LOVE, paid to the game wallet. Prizes are capped at 60 LOVE per round and {board?.dailyCap ?? 600} LOVE per wallet per day, with a short rest between rounds, and are paid automatically on-chain after each round from the prize pool. Practice rounds pay nothing.</div>
      <style>{`@keyframes hbfloat{from{transform:translateY(0) scale(1);opacity:1}to{transform:translateY(-70px) scale(1.25);opacity:0}}@keyframes hbpop{0%{transform:scale(.4);opacity:0}60%{transform:scale(1.15);opacity:1}100%{transform:scale(1)}}`}</style>
    </div>
  );
};
export default Heartbeat;
