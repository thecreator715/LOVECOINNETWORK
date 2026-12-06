
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { NetworkProvider } from './services/network';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <NetworkProvider>
      <App />
    </NetworkProvider>
  </React.StrictMode>
);
