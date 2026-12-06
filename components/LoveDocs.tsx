import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Download, ZoomIn, ZoomOut, Maximize2, FileText, PanelLeft } from 'lucide-react';
import { Sheet, PW, PH } from '../docsrc/DocSheet';
import { GUIDE } from '../docsrc/guide';
import { WHITEPAPER } from '../docsrc/whitepaper';
import { DocDef } from '../docsrc/types';

const DOCS: DocDef[] = [GUIDE, WHITEPAPER];
const RAW = 'https://raw.githubusercontent.com/thecreator715/LOVECOINNETWORK/main/public/docs/';

const Thumb: React.FC<{ d: DocDef; i: number; on: boolean; go: () => void }> = ({ d, i, on, go }) => (
  <button onClick={go} className={`block w-full text-left rounded-lg p-1.5 border transition ${on ? 'border-rose-500/60 bg-rose-500/10' : 'border-white/10 hover:border-white/25'}`}>
    <div style={{ width: 120, height: 155, overflow: 'hidden', borderRadius: 4, margin: '0 auto', pointerEvents: 'none' }}>
      <div style={{ transform: `scale(${120 / PW})`, transformOrigin: 'top left', width: PW, height: PH }}><Sheet doc={d} page={d.pages[i]} n={i + 1} /></div>
    </div>
    <div className="text-[10px] text-zinc-400 mt-1 text-center truncate">{i + 1}. {d.pages[i].title}</div>
  </button>
);

const LoveDocs: React.FC = () => {
  const [di, setDi] = useState(0);
  const [pg, setPg] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null); // null = fit width
  const [side, setSide] = useState(true);
  const [fit, setFit] = useState(0.8);
  const box = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const doc = DOCS[di];

  useLayoutEffect(() => {
    const f = () => { if (box.current) setFit(Math.max(0.3, Math.min(1.6, (box.current.clientWidth - 24) / PW))); };
    f(); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f);
  }, [side]);
  const scale = zoom ?? fit;
  const go = (n: number) => { const c = Math.max(0, Math.min(doc.pages.length - 1, n)); setPg(c); scroller.current?.scrollTo({ top: 0 }); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'ArrowRight' || e.key === 'PageDown') go(pg + 1); if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(pg - 1); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  const pick = (i: number) => { setDi(i); setPg(0); };
  const btn = 'h-9 min-w-9 px-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-zinc-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-30';

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-[2rem] p-7 md:p-10" style={{ background: 'radial-gradient(50rem 20rem at 10% -20%,rgba(190,20,50,.35),transparent 60%),radial-gradient(40rem 18rem at 100% 100%,rgba(232,194,106,.14),transparent 60%),#07040a', border: '1px solid rgba(232,194,106,.25)' }}>
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 text-[10px] font-extrabold tracking-[0.3em] uppercase" style={{ color: '#e8c26a' }}><BookOpen size={12} /> LoveCoin Docs</div>
            <h1 className="mt-3 text-4xl md:text-6xl font-black text-white leading-none" style={{ fontFamily: "'Cinzel',Georgia,serif", letterSpacing: '.03em' }}>Read the <span style={{ color: '#e8c26a' }}>docs</span></h1>
            <p className="mt-3 text-zinc-400 max-w-xl text-sm md:text-base">The full product guide to every page of the app and the LoveCoin white paper, in a PDF-style reader.</p>
          </div>
          <a href={RAW + doc.file} target="_blank" rel="noreferrer" className="btn-primary inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold"><Download size={15} /> Download PDF</a>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        {DOCS.map((d, i) => (
          <button key={d.id} onClick={() => pick(i)} className={`text-left rounded-2xl border p-4 flex items-center gap-4 transition ${i === di ? 'border-rose-500/60 bg-rose-500/10' : 'border-white/10 bg-white/[0.03] hover:border-white/25'}`}>
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${d.theme === 'dark' ? 'bg-zinc-800 text-rose-400' : 'bg-white text-rose-700'}`}><FileText size={20} /></div>
            <div className="min-w-0"><div className="font-extrabold text-white truncate">{d.title}</div><div className="text-xs text-zinc-400">{d.pages.length} pages · {d.version}</div></div>
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-white/10 bg-black/30 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 p-2.5 border-b border-white/10 bg-white/[0.03]">
          <button className={btn} onClick={() => setSide(s => !s)} title="Pages"><PanelLeft size={15} /></button>
          <button className={btn} onClick={() => go(pg - 1)} disabled={pg === 0}><ChevronLeft size={15} /></button>
          <div className="text-xs text-zinc-300 flex items-center gap-1.5">
            <input value={pg + 1} onChange={e => { const n = parseInt(e.target.value); if (!isNaN(n)) go(n - 1); }} className="w-10 h-9 text-center rounded-lg bg-black/40 border border-white/10 text-white font-bold" />
            / {doc.pages.length}
          </div>
          <button className={btn} onClick={() => go(pg + 1)} disabled={pg === doc.pages.length - 1}><ChevronRight size={15} /></button>
          <div className="ml-auto flex items-center gap-2">
            <button className={btn} onClick={() => setZoom(Math.max(0.3, scale - 0.1))}><ZoomOut size={15} /></button>
            <span className="text-xs text-zinc-300 w-10 text-center">{Math.round(scale * 100)}%</span>
            <button className={btn} onClick={() => setZoom(Math.min(2, scale + 0.1))}><ZoomIn size={15} /></button>
            <button className={btn} onClick={() => setZoom(null)} title="Fit width"><Maximize2 size={15} /></button>
          </div>
        </div>
        <div className="flex" style={{ height: 'min(78vh, 900px)' }}>
          {side && (
            <div className="hidden sm:block w-[150px] shrink-0 overflow-y-auto p-2 space-y-2 border-r border-white/10 bg-black/20">
              {doc.pages.map((_, i) => <Thumb key={doc.id + i} d={doc} i={i} on={i === pg} go={() => go(i)} />)}
            </div>
          )}
          <div ref={box} className="flex-1 min-w-0 relative">
            <div ref={scroller} className="absolute inset-0 overflow-auto p-3" style={{ background: '#1a1c26' }}>
              <div style={{ width: PW * scale, height: PH * scale, margin: '0 auto', boxShadow: '0 10px 40px rgba(0,0,0,.55)' }}>
                <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left', width: PW, height: PH }}>
                  <Sheet doc={doc} page={doc.pages[pg]} n={pg + 1} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <p className="text-[11px] text-zinc-500">Use the arrow keys to turn pages. The PDF download comes from the project repository. These documents describe the app as built and are not investment, legal or tax advice.</p>
    </div>
  );
};

export default LoveDocs;
