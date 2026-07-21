# LinkSpace（灵犀空间）· 项目上下文

## 项目概述
一个围绕知识资料获取、理解、组织、生成与回改的 AI 工作台。三栏布局：资料库 → 对话 → 创作工坊。
参赛项目，需在赛题要求基础上做创新升级。

## 技术栈
- 前端：React 18 + TypeScript + Vite 7 + Tailwind CSS + Zustand + Framer Motion
- 后端：Python API Server (Gemini API 代理)
- 关键库：ReactFlow (节点图)、AG Grid (表格)、Three.js/OGL (3D)、PDF.js、docx/mammoth (文档处理)、Lucide React (图标)

## 项目结构
```
src/
  components/
    features/          # 核心功能：SourcePanel、KnowledgeGraph、StudioCard
      studio/          # 创作工坊子模块：Summary、MindMap、Flashcards、Quiz、Debate、SharePoster
      viewers/         # 文档查看器：PDF、Word、Excel、SmartText、PagedDoc
    layout/            # 布局：AppShell、ResizablePanel
    ui/                # UI 组件：ColorBends、DarkVeil、GradientText、ThinkingBubble
  pages/               # 页面：Dashboard、Workspace
  lib/                 # 核心逻辑：store.ts (Zustand)、llm.ts (LLM 调用)、parsers.ts (文档解析)、doc_engine.ts
  types/               # TypeScript 类型定义
api_server.py          # Python 后端 API
```

## 核心数据流
用户导入文档 → 解析为纯文本 → 存入 Zustand Store → 选中文档加入对话上下文 → 发送给 Gemini API → 流式返回 → 结果可用于创作工坊

## 编码规范
- 中文注释，英文代码命名
- 状态管理统一用 Zustand store
- 组件文件：功能组件放 features/，UI 组件放 ui/，布局组件放 layout/
- 新功能先加类型定义（types/index.ts），再写逻辑，最后写 UI
- 不要直接修改 store 结构，通过 store 提供的方法操作
