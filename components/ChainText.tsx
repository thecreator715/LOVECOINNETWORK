import { useEffect } from 'react';
import { CHAIN } from '../services/chain';

/**
 * With LUMA selected, every module should talk about LOVE on LUMA. The legacy modules were written
 * for XRPL, so this rewrites their visible wording (XRPL → LUMA, XRP → LUMA, XRP Ledger → LUMA Network,
 * explorer links) as the DOM updates. Anything inside [data-keep-chain] (e.g. the XRPL-vs-LUMA
 * comparison, network cards) is left exactly as written.
 */
const RULES: [RegExp, string][] = [
  [/\bXRP Ledger\b/g, 'LUMA Network'],
  [/\bXRPL\b/g, 'LUMA'],
  [/\bXRPSCAN\b/gi, 'LUMA SCAN'],
  [/\bXRP\b/g, 'LUMA'],
  [/\bXaman\b/g, 'Starsky'],
];
const quick = /XRP|Xaman/i;

const rewrite = (t: string) => { let o = t; for (const [r, v] of RULES) o = o.replace(r, v); return o; };
const skip = (el: Element | null) => !!el?.closest('[data-keep-chain],script,style,textarea,input,code[data-raw]');

function fixNode(n: Node) {
  if (n.nodeType === Node.TEXT_NODE) {
    const v = n.nodeValue || '';
    if (quick.test(v) && !skip(n.parentElement)) { const nv = rewrite(v); if (nv !== v) n.nodeValue = nv; }
    return;
  }
  if (n.nodeType !== Node.ELEMENT_NODE) return;
  const el = n as Element;
  if (skip(el)) return;
  for (const a of ['placeholder', 'title', 'aria-label'] as const) {
    const v = el.getAttribute(a); if (v && quick.test(v)) { const nv = rewrite(v); if (nv !== v) el.setAttribute(a, nv); }
  }
  if (el.tagName === 'A') {
    const h = el.getAttribute('href') || '';
    const m = /^https:\/\/(?:www\.)?xrpscan\.com\/(.*)$/.exec(h);
    if (m) el.setAttribute('href', `https://lumanetwork.org/${m[1]}`);
  }
  el.childNodes.forEach(fixNode);
}

export default function ChainText() {
  useEffect(() => {
    if (!CHAIN.isLuma) return;
    const root = document.getElementById('root'); if (!root) return;
    fixNode(root);
    let queued = false; const pending = new Set<Node>();
    const flush = () => { queued = false; pending.forEach(n => { if (n.isConnected) fixNode(n); }); pending.clear(); };
    const mo = new MutationObserver(muts => {
      for (const m of muts) {
        if (m.type === 'characterData') pending.add(m.target);
        else if (m.type === 'attributes') pending.add(m.target);
        else m.addedNodes.forEach(n => pending.add(n));
      }
      if (!queued) { queued = true; requestAnimationFrame(flush); }
    });
    mo.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title', 'aria-label', 'href'] });
    return () => mo.disconnect();
  }, []);
  return null;
}
