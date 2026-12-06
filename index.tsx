
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { NetworkProvider } from './services/network';

class Boundary extends (React.Component as any) {
  constructor(props: any) { super(props); (this as any).state = { err: null }; }
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidCatch(err: Error) { console.error('App crashed:', err); }
  render() {
    const err = (this as any).state.err; if (!err) return (this as any).props.children;
    return (
      <div style={{ minHeight: '100vh', background: '#040406', color: '#fff', fontFamily: 'system-ui', padding: '48px 24px', textAlign: 'center' }}>
        <h1 style={{ fontSize: 24, fontWeight: 800 }}>Something went wrong loading LoveCoin Network</h1>
        <p style={{ opacity: .6, margin: '12px auto', maxWidth: 560, wordBreak: 'break-word' }}>{String(err.message || err)}</p>
        <button onClick={() => { try { localStorage.clear(); } catch {} location.reload(); }} style={{ marginTop: 12, padding: '12px 22px', borderRadius: 999, background: '#ff4d4d', color: '#fff', border: 0, fontWeight: 700, cursor: 'pointer' }}>Reset and reload</button>
      </div>
    );
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <Boundary>
      <NetworkProvider>
        <App />
      </NetworkProvider>
    </Boundary>
  </React.StrictMode>
);
