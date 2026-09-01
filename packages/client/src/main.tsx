import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
// 批①②样式层:设计令牌 + 桌面组件类 + 屏幕级类(App.tsx 内联样式已全部迁出)
import './styles/tokens.css';
import './styles/game.css';
import './styles/screens.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
