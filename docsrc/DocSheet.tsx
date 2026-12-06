import React from 'react';
import { Block, DocDef, DocPage } from './types';

export const PW = 816, PH = 1056;

const T = (_dark: boolean) => ({ bg: '#07040a', ink: '#d4d4d8', mute: '#8b8b95', line: 'rgba(255,255,255,.10)', card: 'rgba(255,255,255,.04)', acc: '#e8344f', acc2: '#e8c26a', head: '#ffffff', warnBg: 'rgba(232,194,106,.10)', warn: '#e8c26a', infoBg: 'rgba(232,52,79,.10)', info: '#ffb3bd', thead: 'rgba(232,52,79,.16)' });

const FONT = "'Inter',ui-sans-serif,system-ui,sans-serif";
const MONO = "'JetBrains Mono',ui-monospace,Menlo,monospace";
const GRAD = 'linear-gradient(135deg,#b3122e,#e8344f 60%,#e8c26a)';
const GT: React.CSSProperties = { color: '#ff6b7d' };
const Title = ({ t, size, style }: { t: string; size: number; style?: React.CSSProperties }) => { const w = t.split(' '); const last = w.pop(); return <>{w.join(' ')}{w.length ? ' ' : ''}<span style={GT}>{last}</span></>; };

const Blk: React.FC<{ b: Block; c: ReturnType<typeof T>; doc: DocDef }> = ({ b, c, doc }) => {
  const dark = doc.theme === 'dark';
  switch (b.t) {
    case 'lead': return <p style={{ fontSize: 17, lineHeight: 1.55, color: c.head, margin: '0 0 16px', fontWeight: 500 }}>{b.x}</p>;
    case 'p': return <p style={{ fontSize: 13, lineHeight: 1.65, color: c.ink, margin: '0 0 12px' }}>{b.x}</p>;
    case 'h3': return <h3 style={{ fontSize: 13, letterSpacing: 1.4, textTransform: 'uppercase', color: c.acc, margin: '16px 0 6px', fontWeight: 700 }}>{b.x}</h3>;
    case 'ul': case 'ol': {
      const L: any = b.t; return <L style={{ margin: '0 0 12px', paddingLeft: 20, fontSize: 13, lineHeight: 1.65, color: c.ink }}>{b.x.map((i, k) => <li key={k} style={{ marginBottom: 3 }}>{i}</li>)}</L>;
    }
    case 'kv': return <div style={{ margin: '4px 0 14px', border: `1px solid ${c.line}`, borderRadius: 16, overflow: 'hidden' }}>{b.x.map(([k, v], i) => (
      <div key={i} style={{ display: 'flex', gap: 14, padding: '9px 14px', borderTop: i ? `1px solid ${c.line}` : 'none', fontSize: 12.5, lineHeight: 1.5 }}>
        <div style={{ width: 190, flexShrink: 0, fontWeight: 700, color: c.head }}>{k}</div><div style={{ color: c.ink }}>{v}</div></div>))}</div>;
    case 'cards': return <div style={{ display: 'grid', gridTemplateColumns: `repeat(${b.cols || 2},1fr)`, gap: 10, margin: '4px 0 14px' }}>{b.x.map(([k, v], i) => (
      <div key={i} style={{ background: c.card, border: `1px solid ${c.line}`, borderRadius: 16, padding: '13px 15px' }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: c.head, marginBottom: 4 }}>{k}</div>
        <div style={{ fontSize: 12, lineHeight: 1.55, color: c.ink }}>{v}</div></div>))}</div>;
    case 'stats': return <div style={{ display: 'grid', gridTemplateColumns: `repeat(${b.x.length},1fr)`, gap: 10, margin: '8px 0' }}>{b.x.map(([k, v], i) => (
      <div key={i} style={{ background: c.card, border: `1px solid ${c.line}`, borderRadius: 10, padding: '14px 12px', textAlign: 'center' }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: c.head, fontFamily: MONO }}>{v}</div>
        <div style={{ fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase', color: c.mute, marginTop: 3 }}>{k}</div></div>))}</div>;
    case 'steps': return <div style={{ margin: '4px 0 14px' }}>{b.x.map(([k, v], i) => (
      <div key={i} style={{ display: 'flex', gap: 12, marginBottom: 9, alignItems: 'flex-start' }}>
        <div style={{ width: 26, height: 26, borderRadius: 13, background: GRAD, color: '#fff', fontSize: 12, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{i + 1}</div>
        <div style={{ fontSize: 12.5, lineHeight: 1.55, color: c.ink }}><b style={{ color: c.head }}>{k}.</b> {v}</div></div>))}</div>;
    case 'table': return <table style={{ width: '100%', borderCollapse: 'collapse', margin: '4px 0 14px', fontSize: 11.5, lineHeight: 1.45 }}>
      <thead><tr>{b.h.map((h, i) => <th key={i} style={{ textAlign: 'left', padding: '7px 10px', background: c.thead, color: c.head, fontWeight: 700, border: `1px solid ${c.line}` }}>{h}</th>)}</tr></thead>
      <tbody>{b.r.map((r, i) => <tr key={i}>{r.map((x, j) => <td key={j} style={{ padding: '7px 10px', border: `1px solid ${c.line}`, color: c.ink, wordBreak: 'break-all', fontWeight: j === 0 ? 600 : 400, fontFamily: /^[rL][1-9A-HJ-NP-Za-km-z]{24,}$/.test(x) ? MONO : undefined }}>{x}</td>)}</tr>)}</tbody></table>;
    case 'callout': { const w = b.tone === 'warn'; return <div style={{ background: w ? c.warnBg : c.infoBg, borderLeft: `4px solid ${w ? c.warn : c.info}`, borderRadius: 8, padding: '11px 14px', margin: '6px 0 14px' }}>
      {b.title && <div style={{ fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: 800, color: w ? c.warn : c.info, marginBottom: 3 }}>{b.title}</div>}
      <div style={{ fontSize: 12.5, lineHeight: 1.55, color: c.ink }}>{b.x}</div></div>; }
    case 'code': return <pre style={{ background: c.card, border: `1px solid ${c.line}`, borderRadius: 8, padding: 12, fontSize: 11, fontFamily: MONO, color: c.ink, whiteSpace: 'pre-wrap' }}>{b.x}</pre>;
    case 'toc': return <div>{doc.pages.map((p, i) => p.toc ? (
      <div key={i} style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: '7px 0', borderBottom: `1px dotted ${c.line}`, fontSize: 13.5 }}>
        {p.kicker && <span style={{ color: c.acc, fontSize: 11, width: 150, flexShrink: 0, letterSpacing: .8, textTransform: 'uppercase' }}>{p.kicker}</span>}
        <span style={{ color: c.head, fontWeight: 600, flex: 1 }}>{p.title}</span><span style={{ color: c.mute }}>{i + 1}</span></div>) : null)}</div>;
  }
};

export function Sheet({ doc, page, n }: { doc: DocDef; page: DocPage; n: number }) {
  const c = T(doc.theme === 'dark'); const cover = page.kind === 'cover';
  const total = doc.pages.length;
  if (cover) return (
    <div className="docsheet" style={{ width: PW, height: PH, boxSizing: 'border-box', position: 'relative', overflow: 'hidden', background: 'radial-gradient(60rem 30rem at 100% 0%,rgba(232,52,79,.28),transparent 60%),radial-gradient(40rem 26rem at 0% 100%,rgba(232,194,106,.25),transparent 60%),#07040a', color: '#fff', fontFamily: FONT, padding: '90px 72px' }}>
      <div style={{ width: 64, height: 64, borderRadius: 18, background: GRAD, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30, fontWeight: 900, boxShadow: '0 12px 40px -10px rgba(232,52,79,.6)' }}>♥</div>
      <div style={{ marginTop: 130, fontSize: 11, letterSpacing: 3.2, textTransform: 'uppercase', color: '#ffb3bd', fontFamily: MONO }}>{page.kicker}</div>
      <h1 style={{ fontSize: 54, lineHeight: 1.05, margin: '14px 0 22px', fontWeight: 900, letterSpacing: -1.5 }}><Title t={page.title} size={54} /></h1>
      <div style={{ maxWidth: 520 }}>{page.blocks.filter(b => b.t === 'lead').map((b: any, i) => <p key={i} style={{ fontSize: 18, lineHeight: 1.5, color: '#ffe3e6', margin: 0 }}>{b.x}</p>)}</div>
      <div style={{ position: 'absolute', left: 72, right: 72, bottom: 150 }}>{page.blocks.filter(b => b.t === 'stats').map((b: any, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: `repeat(${b.x.length},1fr)`, gap: 10 }}>{b.x.map(([k, v]: string[], j: number) => (
          <div key={j} style={{ background: 'rgba(255,255,255,.1)', border: '1px solid rgba(255,255,255,.2)', borderRadius: 10, padding: '14px 10px', textAlign: 'center' }}>
            <div style={{ fontSize: 15, fontWeight: 800, fontFamily: MONO }}>{v}</div><div style={{ fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase', color: '#e8c26a', marginTop: 3 }}>{k}</div></div>))}</div>))}</div>
      <div style={{ position: 'absolute', left: 72, right: 72, bottom: 60, display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#e8c26a' }}><span>{doc.version}</span><span>The Heart of XRPL</span></div>
    </div>);
  return (
    <div className="docsheet" style={{ width: PW, height: PH, boxSizing: 'border-box', position: 'relative', overflow: 'hidden', background: c.bg, color: c.ink, fontFamily: FONT }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, background: 'linear-gradient(90deg,#b3122e,#e8c26a)' }} />
      <div style={{ position: 'absolute', top: 26, left: 64, right: 64, display: 'flex', justifyContent: 'space-between', fontSize: 10, letterSpacing: 1.4, textTransform: 'uppercase', color: c.mute, fontFamily: MONO }}><span>LoveCoin Network</span><span>{doc.label}</span></div>
      <div className="docbody" style={{ position: 'absolute', top: 66, left: 64, right: 64, bottom: 70, overflow: 'hidden' }}>
        {page.kicker && <div style={{ display: 'inline-block', fontSize: 9.5, letterSpacing: 2.4, textTransform: 'uppercase', color: c.acc, fontWeight: 800, fontFamily: MONO, padding: '4px 11px', borderRadius: 999, background: 'rgba(232,52,79,.10)', border: '1px solid rgba(232,52,79,.28)' }}>{page.kicker}</div>}
        <h2 style={{ fontSize: 36, lineHeight: 1.08, color: c.head, margin: '8px 0 20px', fontWeight: 900, letterSpacing: -1 }}><Title t={page.title} size={36} /></h2>
        <div className="docinner">{page.blocks.map((b, i) => <Blk key={i} b={b} c={c} doc={doc} />)}</div>
      </div>
      <div style={{ position: 'absolute', bottom: 28, left: 64, right: 64, display: 'flex', justifyContent: 'space-between', borderTop: `1px solid ${c.line}`, paddingTop: 10, fontSize: 10, color: c.mute, fontFamily: MONO }}><span>{doc.version}</span><span>{n} / {total}</span></div>
    </div>);
}
