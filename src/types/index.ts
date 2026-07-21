/**
 * 分类类型定义
 * 支持动态用户定义分类
 */
export type CategoryType = string;

/**
 * 分类配置接口
 */
export interface CategoryConfig {
  label: string;
  color: string;
}

/**
 * 默认分类配置
 */
export const DEFAULT_CATEGORY_CONFIG: Record<string, CategoryConfig> = {
  Research: { label: '学术研究', color: 'bg-blue-500/10 text-blue-400 border-blue-500/20 hover:bg-blue-500/20' },
  Creative: { label: '创意写作', color: 'bg-purple-500/10 text-purple-400 border-purple-500/20 hover:bg-purple-500/20' },
  Study:    { label: '深度学习', color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20' },
  Work:     { label: '技术/其他', color: 'bg-amber-500/10 text-amber-400 border-amber-500/20 hover:bg-amber-500/20' },
};

/**
 * 文档文件类型
 * 用于标识资料来源的具体格式
 */
export type DocFileType = 'text' | 'pdf' | 'docx' | 'xlsx' | 'bili' | 'web' | 'markdown';

/**
 * Word 文档影子模型
 * 用于 AI 理解文档结构，支持精准编辑
 */
export interface DocxShadowModel {
  paragraphs: Array<{
    id: number;      // 段落索引（从0开始）
    text: string;    // 段落纯文本
    style?: string;  // 可选：段落样式名称
  }>;
}

/**
 * Excel 文档影子模型
 * 用于 AI 理解表格结构
 */
export interface XlsxShadowModel {
  sheets: Array<{
    name: string;        // Sheet 名称
    data: any[][];       // 二维数组数据
    headers?: string[];  // 可选：表头行
  }>;
}

/**
 * 影子模型联合类型
 */
export type ShadowModel = DocxShadowModel | XlsxShadowModel | null;

/**
 * 标准化资料源接口
 * 双层模型架构：
 * - content: 纯文本层（用于 RAG 检索）
 * - shadowModel: 结构化层（用于高保真编辑）
 * - originalFileBlob: 原始二进制（用于渲染和重新打包）
 */
export interface SourceDocument {
  id: string;           // UUID (例如: "550e8400-e29b...")
  title: string;        // 显示标题 (例如: "量子力学入门.docx")
  type: DocFileType;    // 文件类型（兼容旧类型，扩展新类型）
  content: string;      // 【关键】清洗后的纯文本内容（用于 RAG）
  origin?: string;      // 可选：记录来源笔记本名称 (用于UI显示 "来自: 物理大作业")
  isSelected: boolean;  // 是否参与当前对话
  createdAt: number;    // 时间戳
  
  // ===== 新增：高保真编辑支持 =====
  
  /** 原始文件二进制数据（用于高保真渲染 & 重新打包） */
  originalFileBlob?: ArrayBuffer;
  
  /** 
   * 结构化影子模型（用于 AI 理解文档结构）
   * - Word: DocxShadowModel (段落数组)
   * - Excel: XlsxShadowModel (Sheet 数据)
   * - PDF/Text/Web/Bili: null
   */
  shadowModel?: ShadowModel;
  
  meta?: {
    url?: string;       // 原始链接 (针对 Web/Bili)
    author?: string;    // (可选) 作者
    originNotebook?: string; // (可选) 如果是从历史项目导入，记录来源项目名
    fileSize?: number;  // (可选) 文件大小（字节）
    pageCount?: number; // (可选) 页数（针对 PDF/Word）
    sheetCount?: number; // (可选) Sheet 数量（针对 Excel）
    isFormatted?: boolean; // 【关键】是否已经过 AI 排版美化（永久性整形标记）
  };
}

/**
 * 聊天消息接口
 */
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  sourceRefs?: string[]; // 引用的资料ID数组
}

/**
 * 支持的创作产物类型
 */
export type ArtifactType = 'mindmap' | 'flashcards' | 'debate' | 'quiz' | 'summary' | 'poster';

/**
 * 递归树节点定义（用于思维导图）
 */
export interface MindMapTreeNode {
  label: string;
  children?: MindMapTreeNode[];
}

/**
 * 创作产物内容类型定义（Discriminated Unions）
 * 根据 type 字段定义具体的 content 结构
 */
export type ArtifactContent =
  | { type: 'mindmap'; data: { root: MindMapTreeNode } } // 使用 root 包裹递归树结构
  | { type: 'flashcards'; data: Array<{ front: string; back: string }> }
  | { type: 'debate'; data: { topic: string; pro: string[]; con: string[] } }
  | { type: 'quiz'; data: Array<{ question: string; options: string[]; answer: number }> }
  | { type: 'summary'; data: string }
  | { type: 'poster'; data: { quote: string; author: string; keywords: string[] } };

/**
 * 创作产物历史记录项
 */
export interface ArtifactItem {
  id: string;           // Unique ID for this specific generation
  type: ArtifactType;   // One of the 6 types
  title: string;        // Display title (e.g. "Quantum Physics - Flashcards")
  content: ArtifactContent | any; // 使用 Discriminated Unions 增强类型安全，暂时保留 | any 以兼容旧代码
  createdAt: number;    // Timestamp
}

/**
 * Notebook 的创作产物（持久化缓存）
 * 任何功能生成过一次后，结果存入这里。
 * 再次进入该功能时，先检查这里有没有数据，有则直接渲染，无则调用API。
 */
export interface NotebookArtifacts {
  mindMap?: {
    nodes: Array<{
      id: string;
      label: string;
      position?: { x: number; y: number };
    }>;
    edges: Array<{
      id: string;
      source: string;
      target: string;
    }>;
  };
  flashcards?: Array<{
    front: string;
    back: string;
  }>;
  debate?: {
    topic: string;
    pro: string[];
    con: string[];
  };
  quiz?: Array<{
    question: string;
    options: string[];
    answer: number; // 正确选项的索引 (0-3)
  }>;
  summary?: string; // Markdown String
  poster?: {
    quote: string;
    author: string;
    keywords: string[];
  };
}

/**
 * Notebook 接口
 * 这是项目的"脊柱"，包含资料层、对话层和创作层
 */
export interface Notebook {
  id: string;
  title: string;
  category: CategoryType;  // 分类
  createdAt: number;
  updatedAt: number;        // 最后更新时间（用于排序）
  
  // 1. 资料层
  sources: SourceDocument[];
  
  // 2. 对话层
  chatHistory: ChatMessage[];

  // 3. 创作层 (Artifacts - 持久化缓存)
  artifacts: NotebookArtifacts;
  
  // 4. 创作历史 (Artifact History - 历史记录列表)
  artifactHistory: ArtifactItem[];
}

/**
 * 应用全局状态接口
 */
export interface AppState {
  notebooks: Notebook[];
  activeNotebookId: string | null;
  
  // Chat & RAG State
  isGenerating: boolean;
  suggestedQuestions: string[];
  streamingContent: string;
  
  // Actions
  createNotebook: (title: string, category: CategoryType) => void;
  renameNotebook: (id: string, newTitle: string) => void;
  updateNotebookCategory: (id: string, category: CategoryType) => void;
  deleteNotebook: (id: string) => void;
  setActiveNotebook: (id: string | null) => void;
  addSource: (notebookId: string, source: Omit<SourceDocument, 'id' | 'createdAt'>) => void;
  addFileSource: (notebookId: string, file: File) => Promise<{ success: boolean; type?: DocFileType; error?: string }>;
  deleteSource: (notebookId: string, sourceId: string) => void;
  updateSourceContent: (notebookId: string, sourceId: string, newBlob: ArrayBuffer, newShadow: ShadowModel, newPlainText: string) => void;
  formatSourceContent: (notebookId: string, sourceId: string, formattedContent: string) => void;
  importSourceFromHistory: (targetNotebookId: string, sourceId: string, sourceNotebookId: string) => void;
  batchImportSources: (targetNotebookId: string, sourcesToImport: { sourceId: string; sourceNotebookId: string }[]) => void;
  toggleSourceSelection: (notebookId: string, sourceId: string) => void;
  autoUpdateSource: (sourceId: string, originalText: string, newText: string, scope?: 'one' | 'all') => boolean;
  updateNotebookArtifacts: (notebookId: string, artifacts: Partial<NotebookArtifacts>) => void;
  addChatMessage: (notebookId: string, message: Omit<ChatMessage, 'id' | 'timestamp'>) => void;
  clearChatHistory: (notebookId: string) => void;
  
  // Artifact History Actions
  addArtifactToHistory: (notebookId: string, item: Omit<ArtifactItem, 'id' | 'createdAt'>) => void;
  deleteArtifactFromHistory: (notebookId: string, artifactId: string) => void;
  
  // Chat & RAG Actions
  generateSuggestionsAction: (notebookId: string) => Promise<void>;
  setStreamingContent: (content: string) => void;
  setIsGenerating: (isGenerating: boolean) => void;
}

/**
 * Selector function type for getting selected content
 * This is exported separately from store, not part of AppState
 */
export type GetSelectedContentSelector = (state: AppState) => string;

