// src/main.tsx
import React from 'react'  // 👈 关键！必须显式引入 React
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'

// 检查是否能找到 root 节点，防止报错
const rootElement = document.getElementById('app');
if (!rootElement) throw new Error('Failed to find the root element');

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>
)