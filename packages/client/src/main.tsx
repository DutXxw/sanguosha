import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
// 批①样式层:设计令牌+桌面组件类(唯一全局 CSS;App.tsx 内联样式批②迁移)
import './styles/game.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
