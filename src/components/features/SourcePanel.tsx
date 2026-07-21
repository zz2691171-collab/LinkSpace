import React, { useState, useMemo, useEffect, useRef, useCallback, forwardRef, memo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { 
  PanelLeftClose, Paperclip, Sparkles, 
  FileText, Globe, Trash2, CheckSquare, Square,
  History, ChevronDown, ChevronRight, File, Loader2, ChevronLeft, Maximize2, AlertCircle, PlayCircle, Bot, FileSpreadsheet, AlignLeft, Eye,
  Search, ArrowLeft, Plus, ExternalLink
} from 'lucide-react';
import { useStore } from '../../lib/store';
import type { SourceDocument, CategoryType, Notebook, XlsxShadowModel } from '../../types';
import { getCategoryConfig } from '../../lib/categoryUtils';
import { parseFile, parseWebUrl } from '../../lib/parsers';
import { WordViewer, ExcelViewer, SmartTextViewer, PagedDocViewer } from './viewers';
import { analyzeSearchIntent } from '../../lib/llm';

// 搜索结果类型
interface SearchResult {
  title: string;
  link: string;
  snippet: string;
  source: 'web' | 'bilibili';
  thumbnail?: string;
}

// 搜索阶段类型
type SearchStage = 'idle' | 'analyzing' | 'fetching' | 'loading-preview';

// View State Type (新增 'search-results' 模式)
type ViewState = 'list' | 'reader' | 'history-notebooks' | 'history-sources' | 'search-results';

const springTransition = { 
  type: "spring", 
  stiffness: 120, // Was 300 (too stiff)
  damping: 20,    // Was 30
  mass: 1 
};

interface SourcePanelProps {
  isOpen: boolean;
  onClose: () => void;
  notebookId: string;
  onPreviewChange?: (isPreviewing: boolean) => void;
}

// Helper to get icon based on source type
const getSourceIcon = (type: SourceDocument['type']) => {
  switch (type) {
    case 'word':
    case 'docx':
      return <FileText className="w-4 h-4 text-blue-400" />;
    case 'xlsx':
      return <FileSpreadsheet className="w-4 h-4 text-green-400" />;
    case 'pdf':
      return <File className="w-4 h-4 text-red-400" />;
    case 'web':
      return <Globe className="w-4 h-4" />;
    case 'bili':
      return <PlayCircle className="w-4 h-4" style={{ color: '#FB7299' }} />;
    case 'markdown':
    case 'text':
      return <FileText className="w-4 h-4 text-green-400" />;
    default:
      return <Paperclip className="w-4 h-4" />;
  }
};

// Helper to format date
const formatDate = (timestamp: number): string => {
  const now = Date.now();
  const diff = now - timestamp;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (minutes < 60) return `${minutes} 分钟前`;
  if (hours < 24) return `${hours} 小时前`;
  if (days < 7) return `${days} 天前`;
  return new Date(timestamp).toLocaleDateString('zh-CN');
};

// Reader View Component
interface ReaderViewProps {
  source: SourceDocument;
  notebookId: string;
  onClose: () => void;
  /** 是否为临时预览（搜索结果预览，尚未入库） */
  isTempPreview?: boolean;
  /** 确认添加到资料库的回调 */
  onConfirmAdd?: () => void;
  /** 强制刷新回调（用于空白页自动修复） */
  onForceRefresh?: () => void;
}

// 视图模式类型
type ReaderViewMode = 'rich' | 'text';

const ReaderView = memo(forwardRef<HTMLDivElement, ReaderViewProps>(({ source, notebookId, onClose, isTempPreview = false, onConfirmAdd, onForceRefresh }, ref) => {
  // ===== DEBUG 探针 =====
  console.log("DEBUG_READER_VIEW_PROPS:", {
    sourceId: source?.id,
    sourceTitle: source?.title,
    contentLength: source?.content?.length,
    contentPreview: source?.content?.substring(0, 50),
    isFormatted: source?.meta?.isFormatted,
    isTempPreview
  });
  
  // 检查内容状态
  const isEmpty = !source.content || source.content.trim() === '';
  
  // 检查原始二进制数据是否存在且有效
  const hasValidBlob = !!(
    source.originalFileBlob && 
    source.originalFileBlob.byteLength > 0
  );
  const hasShadowModel = !!source.shadowModel;
  
  // 是否支持高保真渲染（必须有有效的原始文件且是支持的类型）
  const supportsRichView = ['docx', 'word', 'xlsx', 'pdf'].includes(source.type) && 
    (hasValidBlob || (source.type === 'xlsx' && hasShadowModel));
  
  // 视图模式状态 - 如果不支持高保真，强制为纯文本模式
  const [viewMode, setViewMode] = useState<ReaderViewMode>(
    supportsRichView ? 'rich' : 'text'
  );
  
  // 当 supportsRichView 变化时，自动切换到合适的模式
  useEffect(() => {
    if (!supportsRichView && viewMode === 'rich') {
      setViewMode('text');
    }
  }, [supportsRichView, viewMode]);

  // 渲染高保真视图
  const renderRichView = () => {
    // ===== Word 文档 - 虚拟桌面效果 =====
    if ((source.type === 'docx' || source.type === 'word') && hasValidBlob) {
      return (
        <div className="h-full w-full overflow-auto bg-slate-900/50 backdrop-blur-xl">
          {/* 深色桌面背景 */}
          <div className="flex justify-center p-8 min-h-full">
            {/* 白纸效果 */}
            <div 
              className="bg-white shadow-2xl rounded-sm overflow-hidden"
              style={{ 
                minHeight: '800px',
                width: '800px',
                maxWidth: '100%',
              }}
            >
              <WordViewer 
                blob={source.originalFileBlob!} 
                content={source.content}
                className="h-full" 
              />
            </div>
          </div>
        </div>
      );
    }

    // ===== Excel 文档 =====
    if (source.type === 'xlsx' && hasShadowModel && source.shadowModel && 'sheets' in source.shadowModel) {
      return (
        <div className="h-full overflow-hidden">
          <ExcelViewer model={source.shadowModel as XlsxShadowModel} className="h-full" />
        </div>
      );
    }

    // ===== PDF 文档 =====
    if (source.type === 'pdf' && hasValidBlob) {
      return (
        <div className="h-full overflow-hidden">
          <PagedDocViewer
            content={source.content}
            title={source.title}
            className="h-full"
          />
        </div>
      );
    }

    // ===== 空内容 =====
    if (isEmpty) {
      return (
        <div className="flex flex-col items-center justify-center h-full p-8 text-center">
          <AlertCircle className="w-12 h-12 text-slate-500 mb-4" />
          <h3 className="text-lg font-medium text-slate-300 mb-2">
            暂无内容预览
          </h3>
          <p className="text-sm text-slate-500 max-w-md">
            可能是解析失败或原始内容为空。
          </p>
        </div>
      );
    }

    // ===== 默认：使用 SmartTextViewer（永久性整形） =====
    // 临时预览模式下，跳过自动整形（内容不入库，无法持久化）
    return (
      <SmartTextViewer 
        sourceId={source.id}
        notebookId={notebookId}
        content={source.content}
        isFormatted={source.meta?.isFormatted}
        isReadOnly={isTempPreview}
        onForceRefresh={onForceRefresh}
        className="h-full" 
      />
    );
  };

  // 渲染纯文本视图（SmartTextViewer - 永久性整形）
  const renderTextView = () => {
    if (isEmpty) {
      return (
        <div className="flex flex-col items-center justify-center h-full p-8 text-center">
          <AlertCircle className="w-12 h-12 text-slate-500 mb-4" />
          <h3 className="text-lg font-medium text-slate-300 mb-2">
            暂无内容
          </h3>
          <p className="text-sm text-slate-500 max-w-md">
            该文件没有可显示的文本内容。
          </p>
        </div>
      );
    }
    
    // 临时预览模式下，跳过自动整形（内容不入库，无法持久化）
    return (
      <SmartTextViewer 
        sourceId={source.id}
        notebookId={notebookId}
        content={source.content}
        isFormatted={source.meta?.isFormatted}
        isReadOnly={isTempPreview}
        onForceRefresh={onForceRefresh}
        className="h-full" 
      />
    );
  };

  return (
    <motion.div
      ref={ref}
      initial={{ x: '100%', opacity: 0.8 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: '100%', opacity: 0.8 }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      className="flex flex-col h-full w-full bg-[#0F121E] absolute inset-0 z-[60]"
    >
      {/* Header */}
      <div className="h-14 flex items-center justify-between px-4 border-b border-white/5 flex-shrink-0">
        {/* 左侧：返回 + 标题 */}
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0"
            title="返回"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="text-slate-400 flex-shrink-0">
            {getSourceIcon(source.type)}
          </div>
          <h3 className="text-sm font-medium text-slate-200 truncate">
            {source.title}
          </h3>
        </div>

        {/* 中间：视图切换开关（仅支持高保真的文件类型显示） */}
        {supportsRichView && (
          <div className="flex items-center bg-slate-800/50 p-1 rounded-lg border border-white/10 mx-4">
            <button
              onClick={() => setViewMode('rich')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                viewMode === 'rich'
                  ? 'bg-white/10 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="原貌视图"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>原貌</span>
            </button>
            <button
              onClick={() => setViewMode('text')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                viewMode === 'text'
                  ? 'bg-white/10 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="纯文本视图"
            >
              <AlignLeft className="w-3.5 h-3.5" />
              <span>纯文</span>
            </button>
          </div>
        )}

        {/* 右侧按钮组 */}
        <div className="flex items-center gap-2">
          {/* 添加到资料库按钮（仅在临时预览时显示） */}
          {isTempPreview && onConfirmAdd && (
            <button
              onClick={onConfirmAdd}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-green-500 to-emerald-500 text-white text-xs font-medium hover:from-green-600 hover:to-emerald-600 transition-all shadow-lg shadow-green-500/20"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>添加到资料库</span>
            </button>
          )}
          
          {/* 展开按钮 */}
          <button
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0"
            title="展开"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {viewMode === 'text' ? renderTextView() : renderRichView()}
      </div>
    </motion.div>
  );
}));

ReaderView.displayName = 'ReaderView';

// Export memoized version (already memoized above)
const MemoizedReaderView = ReaderView;

// List View Component
interface ListViewProps {
  fileInputRef: React.RefObject<HTMLInputElement>;
  handleFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  isParsing: boolean;
  parsingFileName: string | null;
  sources: SourceDocument[];
  notebookId: string;
  onSourceClick: (source: SourceDocument) => void;
  deleteSource: (notebookId: string, sourceId: string) => void;
  toggleSourceSelection: (notebookId: string, sourceId: string) => void;
  getSourceIcon: (type: SourceDocument['type']) => React.ReactNode;
  formatDate: (timestamp: number) => string;
  onImportFromHistory: () => void;
  urlInput: string;
  setUrlInput: (value: string) => void;
  handleUrlImport: () => void;
  // 全网搜索相关
  searchStage: SearchStage;
  onNetworkSearch: (query: string) => void;
  onClearSearch: () => void;
}

const ListView = forwardRef<HTMLDivElement, ListViewProps>(({
  fileInputRef,
  handleFileSelect,
  isParsing,
  parsingFileName,
  sources,
  notebookId,
  onSourceClick,
  deleteSource,
  toggleSourceSelection,
  getSourceIcon,
  formatDate,
  onImportFromHistory,
  urlInput,
  setUrlInput,
  handleUrlImport,
  searchStage,
  onNetworkSearch,
  onClearSearch,
}, ref) => {
  return (
    <motion.div
      ref={ref}
      initial={{ x: -20, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: -20, opacity: 0 }}
      transition={springTransition}
      className="absolute inset-0 flex flex-col overflow-hidden"
    >
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.doc,.xlsx,.xls,.txt,.md,.markdown"
        onChange={handleFileSelect}
        className="hidden"
      />

      {/* ===== 固定顶部区域 (搜索框 + 操作按钮) ===== */}
      <div className="shrink-0 px-6 pt-6 pb-2">
              {/* New Source Action Group */}
              <div className="flex flex-col gap-4">
                <button 
          onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3 rounded-full bg-white shadow-[0_0_20px_rgba(255,255,255,0.1)] hover:shadow-[0_0_25px_rgba(255,255,255,0.2)] hover:scale-[1.02] transition-all duration-300 flex items-center justify-center gap-2 group"
                  style={{ color: '#000000' }}
                >
                  <span className="font-bold text-base">＋ 添加来源</span>
                </button>
                
                <div className="relative group">
                  <input 
                    type="text" 
            value={urlInput || ''}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                const input = urlInput.trim();
                // 智能判断：如果是 URL 则直接导入，否则进行全网搜索
                if (input.startsWith('http://') || input.startsWith('https://')) {
                  handleUrlImport();
                } else if (input) {
                  onNetworkSearch(input);
                }
              }
            }}
                    placeholder="输入网址导入 / 关键词搜索全网..." 
            className="w-full py-2.5 px-4 pl-10 pr-24 rounded-xl bg-white border border-slate-200 text-sm text-black placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500/50 transition-all shadow-inner"
            style={{ color: '#000000', backgroundColor: '#ffffff' }}
            disabled={searchStage !== 'idle'}
          />
          {/* 左侧图标 */}
          <div className="absolute left-3 top-3">
            {searchStage !== 'idle' ? (
              <Loader2 className="w-4 h-4 text-purple-400 animate-spin" />
            ) : (
              <Search className="w-4 h-4 text-slate-500 group-focus-within:text-purple-400 transition-colors" />
            )}
          </div>
          
          {/* 右侧状态指示器 */}
          <div className="absolute right-3 top-2.5 flex items-center gap-1">
            {searchStage === 'analyzing' && (
              <span className="text-xs text-purple-500 font-medium animate-pulse">AI分析中...</span>
            )}
            {searchStage === 'fetching' && (
              <span className="text-xs text-blue-500 font-medium animate-pulse">搜索中...</span>
            )}
            {searchStage === 'loading-preview' && (
              <span className="text-xs text-green-500 font-medium animate-pulse">抓取内容...</span>
            )}
          </div>
                </div>
                
                <div className="flex items-center gap-3 px-2 text-xs text-slate-500 font-medium flex-wrap">
                  <div className="flex items-center gap-1.5"><div className="w-1.5 h-1.5 rounded-full bg-blue-500/80 shadow-[0_0_8px_rgba(59,130,246,0.6)]"></div>Word</div>
                  <div className="flex items-center gap-1.5"><div className="w-1.5 h-1.5 rounded-full bg-green-500/80 shadow-[0_0_8px_rgba(34,197,94,0.6)]"></div>Excel</div>
                  <div className="flex items-center gap-1.5"><div className="w-1.5 h-1.5 rounded-full bg-red-500/80 shadow-[0_0_8px_rgba(239,68,68,0.6)]"></div>PDF</div>
                  <div className="flex items-center gap-1.5"><div className="w-1.5 h-1.5 rounded-full bg-purple-500/80 shadow-[0_0_8px_rgba(168,85,247,0.6)]"></div>Web</div>
                </div>

                {/* Import from History Button */}
                <button
                  onClick={onImportFromHistory}
                  className="w-full py-2.5 px-4 rounded-xl bg-white/5 border border-white/10 text-slate-300 text-sm hover:bg-white/10 hover:border-white/20 transition-all flex items-center justify-center gap-2"
                >
                  <History className="w-4 h-4" />
                  <span>从历史库导入</span>
                </button>
              </div>
      </div>

      {/* ===== 滚动内容区域 ===== */}
      <div className="flex-1 overflow-y-auto min-h-0 px-6 pb-6 no-scrollbar">
        {/* Divider */}
              <div className="flex items-center gap-3 mb-4">
                <div className="h-px bg-white/10 flex-1"></div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-600">已导入文件</span>
                <div className="h-px bg-white/10 flex-1"></div>
              </div>

      {/* Parsing Card (Temporary) */}
      <AnimatePresence>
        {isParsing && parsingFileName && (
          <motion.div
            layout
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="mb-2 p-4 rounded-xl bg-gradient-to-br from-purple-500/10 to-blue-500/10 border border-purple-500/20"
          >
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="relative flex-shrink-0">
                <Loader2 className="w-5 h-5 text-purple-400 animate-spin" />
              </div>
              <div className="flex-1 min-w-0 overflow-hidden">
                <div className="text-sm font-medium text-slate-200 mb-1">
                  正在解析知识...
                </div>
                <div className="text-xs text-slate-400 truncate block max-w-full">
                  {parsingFileName}
                </div>
                {/* Progress Bar */}
                <div className="mt-2 h-1 w-full bg-white/10 rounded-full overflow-hidden">
                  <motion.div
                    className="h-full bg-gradient-to-r from-purple-500 to-blue-500 rounded-full"
                    initial={{ width: '0%' }}
                    animate={{ width: '100%' }}
                    transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
                  />
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

              {/* Source List */}
      {sources.length === 0 && !isParsing ? (
                <div className="flex flex-col items-center justify-center py-12 text-slate-600 opacity-50">
                  <div className="w-12 h-12 rounded-2xl border-2 border-dashed border-slate-700 mb-3 flex items-center justify-center">
                    <Paperclip className="w-5 h-5" />
                  </div>
                  <span className="text-xs">暂无资料，请先导入</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {sources.map((source) => (
                    <motion.div
                      key={source.id}
              layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
              onClick={() => onSourceClick(source)}
              className={`group relative p-3 rounded-xl border transition-all cursor-pointer ${
                source.isSelected
                  ? 'bg-purple-500/10 border-purple-500/30 hover:bg-purple-500/15'
                  : 'bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20'
              }`}
                    >
                      <div className="flex items-start gap-3">
                        {/* Icon */}
                        <div className="mt-0.5 text-slate-400 group-hover:text-purple-400 transition-colors">
                          {getSourceIcon(source.type)}
                        </div>
                        
                        {/* Content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2 mb-1">
                            <h4 className="text-sm font-medium text-slate-200 truncate">
                              {source.title}
                            </h4>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteSource(notebookId, source.id);
                              }}
                              className="p-1 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors opacity-0 group-hover:opacity-100"
                              title="删除"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          
                          <div className="flex items-center gap-3 text-xs text-slate-500">
                            <span>{formatDate(source.createdAt)}</span>
                            {source.origin && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20">
                                来自: {source.origin}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Selection Toggle */}
                        <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleSourceSelection(notebookId, source.id);
                  }}
                          className={`p-1.5 rounded-lg transition-colors ${
                            source.isSelected
                              ? 'text-purple-400 bg-purple-500/10 border border-purple-500/20'
                              : 'text-slate-500 hover:text-slate-300 hover:bg-white/5 border border-transparent'
                          }`}
                          title={source.isSelected ? '取消选择' : '选择'}
                        >
                          {source.isSelected ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
      </div>{/* 滚动区域结束 */}
    </motion.div>
  );
});

ListView.displayName = 'ListView';

// History Notebook List View Component
interface HistoryNotebookListViewProps {
  notebooksByCategory: [string, Notebook[]][];
  onBack: () => void;
  onNotebookSelect: (notebookId: string) => void;
  getSourceIcon: (type: SourceDocument['type']) => React.ReactNode;
}

const HistoryNotebookListView = forwardRef<HTMLDivElement, HistoryNotebookListViewProps>(({
  notebooksByCategory,
  onBack,
  onNotebookSelect,
  getSourceIcon,
}, ref) => {
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);

  return (
    <motion.div
      ref={ref}
      initial={{ x: 20, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 20, opacity: 0 }}
      transition={springTransition}
      className="absolute inset-0 p-6 overflow-y-auto no-scrollbar"
    >
      {/* Header with Back Button */}
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={onBack}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0"
          title="返回资料库"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <h3 className="text-lg font-semibold text-slate-200 flex items-center gap-2 flex-1 min-w-0">
          <History className="w-5 h-5 text-purple-400 flex-shrink-0" />
          <span className="truncate">从历史库导入</span>
        </h3>
      </div>

      {/* Notebooks List by Category */}
      {notebooksByCategory.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-slate-500">
          <History className="w-12 h-12 mb-3 opacity-50" />
          <p className="text-sm">暂无其他笔记本</p>
        </div>
      ) : (
        <div className="space-y-3">
          {notebooksByCategory.map(([category, categoryNotebooks]) => {
            const categoryConfig = getCategoryConfig(category);
            const isCategoryExpanded = expandedCategory === category;

            return (
              <div
                key={category}
                className="bg-white/5 border border-white/10 rounded-xl overflow-hidden"
              >
                {/* Category Header */}
                <button
                  onClick={() => {
                    setExpandedCategory(isCategoryExpanded ? null : category);
                  }}
                  className={`w-full px-4 py-3 flex items-center justify-between transition-colors ${
                    isCategoryExpanded 
                      ? 'bg-white/10' 
                      : 'hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {isCategoryExpanded ? (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    )}
                    <span className={`text-sm font-semibold ${categoryConfig.color.split(' ')[1]}`}>
                      {categoryConfig.label}
                    </span>
                    <span className="text-xs text-slate-500">
                      ({categoryNotebooks.length} 个笔记本)
                    </span>
                  </div>
                </button>

                {/* Notebooks List (Expanded) */}
                <AnimatePresence>
                  {isCategoryExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="border-t border-white/10"
                    >
                      <div className="space-y-1 p-1">
                        {categoryNotebooks.map((otherNotebook) => (
                          <button
                            key={otherNotebook.id}
                            onClick={() => onNotebookSelect(otherNotebook.id)}
                            className="w-full px-3 py-2 flex items-center justify-between hover:bg-white/10 transition-colors rounded-lg"
                          >
                            <div className="flex items-center gap-2 flex-1 min-w-0">
                              <span className="text-sm font-medium text-slate-200 truncate">
                                {otherNotebook.title}
                              </span>
                              <span className="text-xs text-slate-500 flex-shrink-0">
                                ({otherNotebook.sources.length} 个资料)
                              </span>
                            </div>
                            <ChevronRight className="w-4 h-4 text-slate-400 flex-shrink-0" />
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
});

HistoryNotebookListView.displayName = 'HistoryNotebookListView';

// History Source List View Component
interface HistorySourceListViewProps {
  notebook: { id: string; title: string; sources: SourceDocument[] } | null;
  pendingImports: Map<string, string>;
  onBack: () => void;
  onToggleSource: (sourceId: string, sourceNotebookId: string) => void;
  onConfirmImport: () => void;
  getSourceIcon: (type: SourceDocument['type']) => React.ReactNode;
  formatDate: (timestamp: number) => string;
}

const HistorySourceListView = forwardRef<HTMLDivElement, HistorySourceListViewProps>(({
  notebook,
  pendingImports,
  onBack,
  onToggleSource,
  onConfirmImport,
  getSourceIcon,
  formatDate,
}, ref) => {
  if (!notebook) return null;

  // Count selected sources from this notebook
  const pendingEntries = Array.from(pendingImports.entries()) as [string, string][];
  const selectedCount = pendingEntries.filter(
    ([_, sourceNotebookId]) => sourceNotebookId === notebook.id
  ).length;

  return (
    <motion.div
      ref={ref}
      initial={{ x: 20, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 20, opacity: 0 }}
      transition={springTransition}
      className="absolute inset-0 flex flex-col"
    >
      {/* Header with Back Button */}
      <div className="h-14 flex items-center gap-3 px-6 border-b border-white/5 flex-shrink-0">
        <button
          onClick={onBack}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0"
          title="返回笔记本列表"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <h3 className="text-sm font-medium text-slate-200 truncate">
            {notebook.title}
          </h3>
          <span className="text-xs text-slate-500 flex-shrink-0">
            ({notebook.sources.length} 个资料)
          </span>
          {selectedCount > 0 && (
            <span className="text-xs text-purple-400 flex-shrink-0 px-2 py-0.5 rounded-full bg-purple-500/10 border border-purple-500/20">
              已选 {selectedCount}
            </span>
          )}
        </div>
      </div>

      {/* Sources List */}
      <div className="flex-1 overflow-y-auto p-6 no-scrollbar">
        {notebook.sources.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-500">
            <FileText className="w-12 h-12 mb-3 opacity-50" />
            <p className="text-sm">该笔记本暂无资料</p>
          </div>
        ) : (
          <div className="space-y-2">
            {notebook.sources.map((source) => {
              const isSelected = pendingImports.has(source.id);
              
              return (
                <motion.div
                  key={source.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`group relative p-3 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-purple-500/10 border-purple-500/30 hover:bg-purple-500/15'
                      : 'bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20'
                  }`}
                  onClick={() => onToggleSource(source.id, notebook.id)}
                >
                  <div className="flex items-start gap-3">
                    {/* Icon */}
                    <div className="mt-0.5 text-slate-400 group-hover:text-purple-400 transition-colors">
                      {getSourceIcon(source.type)}
                    </div>
                    
                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-medium text-slate-200 truncate mb-1">
                        {source.title}
                      </h4>
                      <div className="flex items-center gap-3 text-xs text-slate-500">
                        <span>{formatDate(source.createdAt)}</span>
                      </div>
                    </div>

                    {/* Selection Toggle */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSource(source.id, notebook.id);
                      }}
                      className={`p-1.5 rounded-lg transition-colors ${
                        isSelected
                          ? 'text-purple-400 bg-purple-500/10 border border-purple-500/20'
                          : 'text-slate-500 hover:text-slate-300 hover:bg-white/5 border border-transparent'
                      }`}
                      title={isSelected ? '取消选择' : '选择'}
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirm Import Button (Sticky Footer) - Always visible */}
      <div className="p-6 border-t border-white/5 bg-[#0F121E]/95 backdrop-blur-sm flex-shrink-0">
        <button
          onClick={onConfirmImport}
          disabled={pendingImports.size === 0}
          className={`w-full py-3 px-4 rounded-xl font-medium text-sm transition-all shadow-lg flex items-center justify-center gap-2 ${
            pendingImports.size > 0
              ? 'bg-gradient-to-r from-purple-500 to-blue-500 text-white hover:from-purple-600 hover:to-blue-600 shadow-purple-500/30 cursor-pointer'
              : 'bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>
            {pendingImports.size > 0 
              ? `导入已选 (${pendingImports.size} 个)`
              : '请选择要导入的资料'
            }
          </span>
        </button>
      </div>
    </motion.div>
  );
});

HistorySourceListView.displayName = 'HistorySourceListView';

// ===== 搜索结果列表视图组件（Search-Select-Import 流程）=====
interface SearchResultsViewProps {
  results: SearchResult[];
  selectedLinks: Set<string>;
  onToggleSelection: (link: string) => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onBatchImport: () => void;
  onBack: () => void;
  onPreviewResult: (result: SearchResult) => void;
  importProgress: {
    isImporting: boolean;
    current: number;
    total: number;
    currentTitle: string;
    currentLink: string;
  };
}

const SearchResultsView = forwardRef<HTMLDivElement, SearchResultsViewProps>(({
  results,
  selectedLinks,
  onToggleSelection,
  onSelectAll,
  onDeselectAll,
  onBatchImport,
  onBack,
  onPreviewResult,
  importProgress,
}, ref) => {
  const selectedCount = selectedLinks.size;
  const allSelected = results.length > 0 && selectedCount === results.length;
  
  // 获取选中的结果列表（按顺序）
  const selectedResults = results.filter(r => selectedLinks.has(r.link));
  
  return (
    <motion.div
      ref={ref}
      initial={{ x: 20, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 20, opacity: 0 }}
      transition={springTransition}
      className="absolute inset-0 flex flex-col"
    >
      {/* Header with Back Button */}
      <div className="h-14 flex items-center justify-between px-6 border-b border-white/5 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            disabled={importProgress.isImporting}
            className={`p-1.5 rounded-lg transition-colors flex-shrink-0 ${
              importProgress.isImporting
                ? 'text-slate-600 cursor-not-allowed'
                : 'text-slate-400 hover:text-white hover:bg-white/10'
            }`}
            title={importProgress.isImporting ? '导入中，无法返回' : '返回资料库'}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-purple-400" />
            <span className="text-sm font-medium text-slate-200">
              找到 {results.length} 个结果
            </span>
          </div>
        </div>
        
        {/* 全选/取消全选按钮 */}
        <button
          onClick={allSelected ? onDeselectAll : onSelectAll}
          disabled={importProgress.isImporting}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            importProgress.isImporting
              ? 'text-slate-600 cursor-not-allowed'
              : 'text-slate-400 hover:text-white hover:bg-white/10'
          }`}
        >
          {allSelected ? (
            <>
              <Square className="w-3.5 h-3.5" />
              <span>取消全选</span>
            </>
          ) : (
            <>
              <CheckSquare className="w-3.5 h-3.5" />
              <span>全选</span>
            </>
          )}
        </button>
      </div>

      {/* 搜索结果列表 - 添加 pb-40 彻底防止底部按钮遮挡最后一项 */}
      <div className="flex-1 overflow-y-auto p-4 pb-40 no-scrollbar">
        <div className="space-y-2">
          {results.map((result, index) => {
            const isSelected = selectedLinks.has(result.link);
            
            // 状态判断
            const isProcessing = importProgress.isImporting && importProgress.currentLink === result.link;
            const currentIndex = selectedResults.findIndex(r => r.link === result.link);
            // current 从 1 开始，所以 currentIndex < current - 1 表示已完成
            const isDone = importProgress.isImporting && isSelected && !isProcessing && currentIndex >= 0 && currentIndex < importProgress.current - 1;
            // currentIndex >= current - 1 且不是正在处理的，表示等待中
            const isPending = importProgress.isImporting && isSelected && !isProcessing && !isDone;
            
            return (
              <motion.div
                key={`${result.link}-${index}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.03 }}
                className={`group relative p-3 rounded-xl border transition-all overflow-hidden ${
                  isProcessing
                    ? 'border-purple-500/50 bg-purple-500/5 shadow-[0_0_15px_rgba(168,85,247,0.15)]'
                    : isSelected
                    ? 'bg-purple-500/10 border-purple-500/30 hover:bg-purple-500/15'
                    : 'bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20'
                }`}
              >
                {/* 背景扫描光（仅在处理中时显示） */}
                {isProcessing && (
                  <motion.div
                    className="absolute inset-0 bg-gradient-to-r from-transparent via-purple-500/10 to-transparent -skew-x-12 pointer-events-none"
                    initial={{ x: '-100%' }}
                    animate={{ x: '200%' }}
                    transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
                  />
                )}
                
                <div className="flex items-start gap-3 relative z-10">
                  {/* 勾选框/状态图标 */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      // 只有在非处理中状态才能点击
                      if (!isProcessing) {
                        onToggleSelection(result.link);
                      }
                    }}
                    disabled={isProcessing}
                    className={`flex-shrink-0 mt-1 p-1 rounded-md transition-colors ${
                      isProcessing
                        ? 'text-purple-400 cursor-not-allowed'
                        : isSelected
                        ? 'text-purple-400 bg-purple-500/20 hover:bg-purple-500/30'
                        : 'text-slate-500 hover:text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {isProcessing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : isDone ? (
                      <CheckSquare className="w-4 h-4 text-green-400" />
                    ) : isSelected ? (
                      <CheckSquare className="w-4 h-4" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                  
                  {/* 缩略图或图标 */}
                  <div 
                    className={`flex-shrink-0 w-14 h-14 rounded-lg overflow-hidden bg-slate-800 flex items-center justify-center transition-all ${
                      importProgress.isImporting ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:ring-2 hover:ring-purple-500/50'
                    }`}
                    onClick={() => !importProgress.isImporting && onPreviewResult(result)}
                  >
                    {result.thumbnail ? (
                      <img 
                        src={result.thumbnail} 
                        alt="" 
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : result.source === 'bilibili' ? (
                      <PlayCircle className="w-7 h-7" style={{ color: '#FB7299' }} />
                    ) : (
                      <Globe className="w-7 h-7 text-blue-400" />
                    )}
                  </div>
                  
                  {/* 内容 */}
                  <div 
                    className={`flex-1 min-w-0 ${
                      importProgress.isImporting ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                    }`}
                    onClick={() => !importProgress.isImporting && onPreviewResult(result)}
                  >
                    <h4 className="text-sm font-medium text-slate-200 line-clamp-1 mb-1 group-hover:text-white transition-colors">
                      {result.title}
                    </h4>
                    <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed mb-2">
                      {result.snippet}
                    </p>
                    <div className="flex items-center gap-2">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                        result.source === 'bilibili' 
                          ? 'bg-pink-500/10 text-pink-400 border border-pink-500/20'
                          : 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                      }`}>
                        {result.source === 'bilibili' ? '哔哩哔哩' : '网页'}
                      </span>
                      <a
                        href={result.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-slate-500 hover:text-slate-300 transition-colors"
                        title="在新标签页打开"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    
                    {/* 状态文字（仅在处理中时显示） */}
                    {isProcessing && (
                      <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="text-xs text-purple-300 mt-2 font-medium"
                      >
                        正在抓取...
                      </motion.p>
                    )}
                    {isPending && (
                      <p className="text-xs text-slate-500 mt-2">
                        等待中...
                      </p>
                    )}
                  </div>
                </div>
                
                {/* 底部进度条（仅在处理中时显示） */}
                {isProcessing && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-white/10 overflow-hidden">
                    <motion.div
                      className="h-full bg-gradient-to-r from-purple-500 via-blue-500 to-purple-500"
                      style={{ backgroundSize: '200% 100%' }}
                      initial={{ width: '0%' }}
                      animate={{
                        width: '100%',
                        backgroundPosition: ['0% 0%', '100% 0%', '0% 0%'],
                      }}
                      transition={{
                        width: { duration: 2, ease: 'linear' },
                        backgroundPosition: { duration: 1, repeat: Infinity, ease: 'linear' }
                      }}
                    />
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* 底部固定按钮 */}
      <div className="p-4 border-t border-white/5 bg-[#0F121E] relative z-10 flex-shrink-0">
        <button
          onClick={onBatchImport}
          disabled={selectedCount === 0 || importProgress.isImporting}
          className={`w-full py-3 px-4 rounded-xl font-medium text-sm transition-all shadow-lg flex items-center justify-center gap-2 ${
            importProgress.isImporting
              ? 'bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed'
              : selectedCount > 0
              ? 'bg-gradient-to-r from-purple-500 to-blue-500 text-white hover:from-purple-600 hover:to-blue-600 shadow-purple-500/30 cursor-pointer'
              : 'bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed'
          }`}
        >
          {importProgress.isImporting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>正在导入... ({importProgress.current}/{importProgress.total})</span>
            </>
          ) : (
            <>
              <Plus className="w-4 h-4" />
              <span>
                {selectedCount > 0 
                  ? `导入选中资料 (${selectedCount})`
                  : '请选择要导入的资料'
                }
              </span>
            </>
          )}
        </button>
      </div>
    </motion.div>
  );
});

SearchResultsView.displayName = 'SearchResultsView';

// ===== 导入进度遮罩组件（独立，用于覆盖整个面板）=====
interface ImportProgressOverlayProps {
  importProgress: {
    isImporting: boolean;
    current: number;
    total: number;
    currentTitle: string;
  };
  className?: string;
}

const ImportProgressOverlay: React.FC<ImportProgressOverlayProps> = ({ 
  importProgress, 
  className = '' 
}) => {
  if (!importProgress.isImporting) return null;
  
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={`absolute inset-0 z-[9999] bg-[#0F121E]/98 backdrop-blur-md flex flex-col items-center justify-center ${className}`}
    >
      {/* 光晕背景 */}
      <div className="relative mb-8">
        <div className="absolute -inset-8 bg-gradient-to-r from-purple-500/20 via-blue-500/20 to-purple-500/20 rounded-full blur-3xl animate-pulse" />
        <div className="absolute -inset-4 bg-purple-500/10 rounded-full blur-xl animate-ping" style={{ animationDuration: '2s' }} />
        
        {/* 圆形进度指示器 */}
        <div className="relative w-24 h-24 flex items-center justify-center">
          <svg className="absolute inset-0 w-24 h-24 -rotate-90">
            <circle
              cx="48"
              cy="48"
              r="40"
              strokeWidth="4"
              stroke="rgba(255,255,255,0.1)"
              fill="none"
            />
            <motion.circle
              cx="48"
              cy="48"
              r="40"
              strokeWidth="4"
              stroke="url(#progressGradient)"
              fill="none"
              strokeLinecap="round"
              initial={{ strokeDasharray: '251.2', strokeDashoffset: '251.2' }}
              animate={{ 
                strokeDashoffset: 251.2 - (251.2 * (importProgress.current / importProgress.total))
              }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
            />
            <defs>
              <linearGradient id="progressGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#a855f7" />
                <stop offset="100%" stopColor="#3b82f6" />
              </linearGradient>
            </defs>
          </svg>
          
          {/* 中心数字 */}
          <div className="text-center">
            <span className="text-2xl font-bold text-white">{importProgress.current}</span>
            <span className="text-slate-400 text-sm">/{importProgress.total}</span>
          </div>
        </div>
      </div>
      
      {/* 步骤提示 */}
      <div className="text-center space-y-3 mb-8 max-w-sm px-6">
        <motion.p 
          key={importProgress.current}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-lg font-medium text-slate-200"
        >
          正在抓取第 {importProgress.current} 个资料
        </motion.p>
        <motion.p 
          key={`title-${importProgress.current}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-sm text-purple-300 truncate"
        >
          📄 {importProgress.currentTitle}
        </motion.p>
        <p className="text-xs text-slate-500">
          请稍候，正在从网页提取内容...
        </p>
      </div>
      
      {/* 底部进度条 */}
      <div className="w-72">
        <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
          <motion.div
            className="h-full bg-gradient-to-r from-purple-500 via-blue-500 to-purple-500 rounded-full"
            style={{ backgroundSize: '200% 100%' }}
            initial={{ width: '0%' }}
            animate={{ 
              width: `${(importProgress.current / importProgress.total) * 100}%`,
              backgroundPosition: ['0% 0%', '100% 0%', '0% 0%'],
            }}
            transition={{ 
              width: { duration: 0.3 },
              backgroundPosition: { duration: 2, repeat: Infinity, ease: 'linear' }
            }}
          />
        </div>
        <p className="text-center text-xs text-slate-500 mt-3">
          {Math.round((importProgress.current / importProgress.total) * 100)}% 完成
        </p>
      </div>
    </motion.div>
  );
};

// ===== 知识加载动态文字组件 =====
const KnowledgeLoaderText: React.FC = () => {
  const [textIndex, setTextIndex] = useState(0);
  const loadingTexts = [
    { main: '正在连接知识库...', sub: '建立数据通道' },
    { main: 'AI 正在深入阅读...', sub: '理解内容结构' },
    { main: '正在提取关键信息...', sub: '识别核心知识点' },
    { main: '正在生成智能排版...', sub: '优化阅读体验' },
  ];
  
  useEffect(() => {
    const interval = setInterval(() => {
      setTextIndex(prev => (prev + 1) % loadingTexts.length);
    }, 1500);
    return () => clearInterval(interval);
  }, []);
  
  return (
    <div className="text-center space-y-2">
      <motion.p
        key={textIndex}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        className="text-base font-medium text-slate-200"
      >
        {loadingTexts[textIndex].main}
      </motion.p>
      <motion.p
        key={`sub-${textIndex}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="text-xs text-slate-500"
      >
        {loadingTexts[textIndex].sub}
      </motion.p>
    </div>
  );
};

export const SourcePanel: React.FC<SourcePanelProps> = ({ isOpen, onClose, notebookId, onPreviewChange }) => {
  const { notebooks, deleteSource, toggleSourceSelection, batchImportSources, addSource, addFileSource } = useStore();
  
  // Find current notebook
  const notebook = notebooks.find(nb => nb.id === notebookId);
  const sources = notebook?.sources || [];

  // File Upload State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parsingFileName, setParsingFileName] = useState<string | null>(null);
  
  // URL Input State
  const [urlInput, setUrlInput] = useState("");
  
  // View State Machine
  const [viewMode, setViewMode] = useState<ViewState>('list');
  
  // ===== 强制重绘机制 (Watchdog) =====
  const [renderTick, setRenderTick] = useState(0);
  const forceRefresh = useCallback(() => {
    console.log('🔄 [Watchdog] 触发强制重绘');
    setRenderTick(t => t + 1);
  }, []);
  
  // ===== 全网搜索状态 =====
  const [searchStage, setSearchStage] = useState<SearchStage>('idle');
  const [netSearchResults, setNetSearchResults] = useState<SearchResult[]>([]);
  const [tempPreviewSource, setTempPreviewSource] = useState<SourceDocument | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false); // 预览加载状态
  
  // ===== 批量选择状态（Search-Select-Import 流程）=====
  const [selectedResultLinks, setSelectedResultLinks] = useState<Set<string>>(new Set());
  const [batchImportProgress, setBatchImportProgress] = useState<{
    isImporting: boolean;
    current: number;
    total: number;
    currentTitle: string;
    currentLink: string; // 新增：用于精确匹配当前正在处理的卡片
  }>({ isImporting: false, current: 0, total: 0, currentTitle: '', currentLink: '' });
  
  // Preview State: 只存储 ID，不存储整个对象（Single Source of Truth）
  const [previewSourceId, setPreviewSourceId] = useState<string | null>(null);
  
  // 实时派生状态：从 Store 中根据 ID 查找最新的 source 对象
  // 当 Store 中的数据更新时，这里会自动重新计算，确保预览视图实时刷新
  const previewSource = useMemo(() => {
    if (!previewSourceId || !notebook) return null;
    return notebook.sources.find(s => s.id === previewSourceId) || null;
  }, [notebook, previewSourceId]);
  
  // 监听预览状态变化，通知父组件（用于 Focus Mode）
  useEffect(() => {
    if (onPreviewChange) {
      onPreviewChange(previewSourceId !== null);
    }
  }, [previewSourceId, onPreviewChange]);

  // Selection State (Shopping Cart) - Map<SourceId, SourceNotebookId>
  const [pendingImports, setPendingImports] = useState<Map<string, string>>(new Map());
  
  // History Navigation State
  const [selectedHistoryNotebookId, setSelectedHistoryNotebookId] = useState<string | null>(null);

  // Get other notebooks (excluding current)
  const otherNotebooks = notebooks.filter(nb => nb.id !== notebookId);

  // Group notebooks by category (dynamic grouping)
  const notebooksByCategory = useMemo(() => {
    const grouped = otherNotebooks.reduce((acc, notebook) => {
      const category = notebook.category;
      if (!acc[category]) {
        acc[category] = [];
      }
      acc[category].push(notebook);
      return acc;
    }, {} as Record<string, Notebook[]>);

    // Return as array of entries, sorted by category name
    return Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b)) as [string, Notebook[]][];
  }, [otherNotebooks]);

  // Get selected history notebook (with null safety)
  const selectedHistoryNotebook = useMemo(() => {
    if (!selectedHistoryNotebookId) return null;
    const found = notebooks.find(nb => nb.id === selectedHistoryNotebookId);
    // If notebook was deleted, clear selection and return to notebook list
    if (!found && viewMode === 'history-sources') {
      setSelectedHistoryNotebookId(null);
      setViewMode('history-notebooks');
      return null;
    }
    return found || null;
  }, [notebooks, selectedHistoryNotebookId, viewMode]);

  // Toggle source selection in pending imports
  const togglePendingImport = useCallback((sourceId: string, sourceNotebookId: string) => {
    setPendingImports(prev => {
      const newMap = new Map(prev);
      if (newMap.has(sourceId)) {
        newMap.delete(sourceId);
      } else {
        newMap.set(sourceId, sourceNotebookId);
      }
      return newMap;
    });
  }, []);

  // Confirm batch import
  const handleConfirmBatchImport = useCallback(() => {
    if (pendingImports.size === 0) return;
    
    // Filter out any sources that no longer exist (edge case: deleted in another tab)
    const pendingEntries = Array.from(pendingImports.entries()) as [string, string][];
    const sourcesToImport: { sourceId: string; sourceNotebookId: string }[] = pendingEntries
      .filter(([sourceId, sourceNotebookId]) => {
        const notebook = notebooks.find(nb => nb.id === sourceNotebookId);
        return notebook?.sources.some(s => s.id === sourceId) ?? false;
      })
      .map(([sourceId, sourceNotebookId]) => ({
        sourceId,
        sourceNotebookId,
      }));

    // Only proceed if there are valid sources to import
    if (sourcesToImport.length === 0) {
      alert('所选资料已不存在，请重新选择');
      setPendingImports(new Map());
      return;
    }

    batchImportSources(notebookId, sourcesToImport);
    
    // Reset state and return to list view
    setPendingImports(new Map());
    setSelectedHistoryNotebookId(null);
    setViewMode('list');
  }, [pendingImports, notebookId, batchImportSources, notebooks]);

  // File Upload Handler
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const fileName = file.name;
    const fileExtension = fileName.split('.').pop()?.toLowerCase() || '';

    // Validate file type (扩展支持 xlsx)
    const allowedTypes = ['pdf', 'docx', 'doc', 'xlsx', 'xls', 'txt', 'md', 'markdown'];
    if (!allowedTypes.includes(fileExtension)) {
      alert(`不支持的文件类型: ${fileExtension}。支持的类型: ${allowedTypes.join(', ')}`);
      return;
    }

    // Start parsing
    setIsParsing(true);
    setParsingFileName(fileName);

    try {
      // 使用 doc_engine 处理支持高保真预览的文件类型 (docx/xlsx/pdf)
      if (['docx', 'xlsx', 'xls', 'pdf'].includes(fileExtension)) {
        const result = await addFileSource(notebookId, file);
        if (!result.success) {
          throw new Error(result.error || '文件处理失败');
        }
        console.log(`✅ 高保真导入成功: ${fileName} (类型: ${result.type})`);
      } else {
        // 其他文件类型使用原有的 parseFile 逻辑 (txt/md/doc)
        let sourceType: SourceDocument['type'] = 'text';
        if (fileExtension === 'doc') {
          sourceType = 'word';
        } else if (fileExtension === 'md' || fileExtension === 'markdown') {
          sourceType = 'markdown';
        }

        const content = await parseFile(file);
        addSource(notebookId, {
          title: fileName,
          type: sourceType,
          content: content,
          isSelected: true,
        });
      }

      // Reset state
      setIsParsing(false);
      setParsingFileName(null);
    } catch (error) {
      console.error('Failed to parse file:', error);
      alert(`解析文件失败: ${error instanceof Error ? error.message : '未知错误'}`);
      setIsParsing(false);
      setParsingFileName(null);
    }

    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // URL Import Handler
  const handleUrlImport = async () => {
    // Validation
    if (!urlInput.trim()) return;
    
    const trimmedUrl = urlInput.trim();
    if (!trimmedUrl.startsWith('http://') && !trimmedUrl.startsWith('https://')) {
      alert('请输入有效的网址 (http/https)');
      return;
    }

    // Loading state
    setIsParsing(true);
    setParsingFileName(`正在抓取: ${trimmedUrl}`);

    try {
      // Parse URL
      const { title, content } = await parseWebUrl(trimmedUrl);

      // Detect Bilibili URLs
      const isBilibili = trimmedUrl.includes('bilibili.com') || trimmedUrl.includes('b23.tv');
      const sourceType: SourceDocument['type'] = isBilibili ? 'bili' : 'web';

      // Add to store
      addSource(notebookId, {
        title: title,
        type: sourceType,
        content: content,
        isSelected: true,
        meta: {
          url: trimmedUrl,
        },
      });

      // Reset state
      setIsParsing(false);
      setParsingFileName(null);
      setUrlInput('');
    } catch (error) {
      console.error('Failed to parse URL:', error);
      alert(`解析网址失败: ${error instanceof Error ? error.message : '未知错误'}`);
      setIsParsing(false);
      setParsingFileName(null);
    }
  };

  // ===== 全网搜索逻辑 =====
  
  // 执行全网搜索
  const performNetworkSearch = async (query: string) => {
    if (!query.trim()) return;
    
    console.log('🔍 [Search] 开始全网搜索:', query);
    
    try {
      // Step 1: AI 意图分析
      setSearchStage('analyzing');
      setNetSearchResults([]);
      
      const intent = await analyzeSearchIntent(query);
      console.log('✅ [Search] 意图分析完成:', intent);
      
      // Step 2: 调用搜索 API
      setSearchStage('fetching');
      
      const response = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: intent.webQuery, // 使用 AI 优化后的关键词
          type: 'mixed',
        }),
      });
      
      if (!response.ok) {
        throw new Error(`搜索失败: ${response.status}`);
      }
      
      const data = await response.json();
      console.log('✅ [Search] 搜索完成:', data.results?.length, '条结果');
      
      // Step 3: 展示结果并切换到搜索结果视图
      const results = data.results || [];
      setNetSearchResults(results);
      setSelectedResultLinks(new Set()); // 清空之前的选择
      setSearchStage('idle');
      
      // 有结果时切换到搜索结果视图
      if (results.length > 0) {
        setViewMode('search-results');
      }
      
    } catch (error) {
      console.error('❌ [Search] 搜索失败:', error);
      alert(`搜索失败: ${error instanceof Error ? error.message : '未知错误'}`);
      setSearchStage('idle');
      setNetSearchResults([]);
    }
  };
  
  // 处理搜索结果点击（预览）
  const handleSearchResultClick = async (result: SearchResult) => {
    console.log('🔍 [Preview] 开始抓取:', result.title, result.link);
    
    // ===== 关键：立即切换到 reader 视图并显示 Loading =====
    console.log('🔄 [Preview] 切换到 Loading 状态');
    setIsPreviewLoading(true);
    setViewMode('reader');
    setSearchStage('loading-preview');
    
    try {
      // 调用现有的解析器抓取内容
      console.log('📡 [Preview] 调用 parseWebUrl...');
      const { title, content } = await parseWebUrl(result.link);
      console.log('📝 [Preview] 解析完成, 内容长度:', content?.length || 0);
      
      // ===== 强化内容兜底处理 =====
      let finalContent: string;
      let contentIsFormatted = true; // 默认标记为已格式化，避免触发 AI 排版
      
      if (content && content.trim().length > 50) {
        // 内容足够长，直接使用
        finalContent = content;
        contentIsFormatted = false; // 允许 AI 排版（如果需要）
      } else {
        // 内容太短或为空，构造人工兜底内容
        console.log('⚠️ [Preview] 内容过短，使用兜底模板');
        finalContent = `## ${result.title}

**来源**: [${result.source === 'bilibili' ? '哔哩哔哩' : '网页'}](${result.link})

---

### 摘要

${result.snippet || '暂无摘要信息'}

---

> ⚠️ **内容提取受限**
> 
> 该网页的完整内容无法自动提取，可能由于以下原因：
> - 需要登录才能查看
> - 网站启用了反爬虫保护
> - 内容为动态加载（JavaScript 渲染）
> 
> 👉 **建议**: 点击右上角按钮在浏览器中打开原始页面查看完整内容。`;
      }
      
      // 构造临时 Source 对象（不入库，仅用于预览）
      // 优先使用搜索结果中的中文标题，避免乱码
      const tempSource: SourceDocument = {
        id: 'temp-preview-' + Date.now(),
        title: result.title || title || '未命名资料',
        type: result.source === 'bilibili' ? 'bili' : 'web',
        content: finalContent,
        isSelected: true,
        createdAt: Date.now(),
        meta: {
          url: result.link,
          isFormatted: contentIsFormatted, // 根据内容长度决定是否需要 AI 排版
        },
      };
      
      console.log('✨ [Preview] 设置 tempPreviewSource:', tempSource.title, '内容长度:', finalContent.length);
      
      // ===== DEBUG 探针 =====
      console.log("DEBUG_TEMP_SOURCE_DATA:", JSON.stringify({
        id: tempSource.id,
        title: tempSource.title,
        type: tempSource.type,
        contentLength: tempSource.content?.length,
        contentPreview: tempSource.content?.substring(0, 100),
        isFormatted: tempSource.meta?.isFormatted
      }, null, 2));
      
      // ===== 关键：先设置数据，再关闭 Loading =====
      setTempPreviewSource(tempSource);
      
      // 使用 setTimeout 确保状态更新后再关闭 Loading
      setTimeout(() => {
        console.log('🎬 [Preview] 关闭 Loading, 显示内容');
        setIsPreviewLoading(false);
        setSearchStage('idle');
      }, 100);
      
      console.log('✅ [Preview] 抓取流程完成');
      
    } catch (error) {
      console.error('❌ [Preview] 抓取失败:', error);
      alert(`内容抓取失败: ${error instanceof Error ? error.message : '未知错误'}`);
      setIsPreviewLoading(false);
      setTempPreviewSource(null);
      setSearchStage('idle');
      setViewMode('list');
    }
  };
  
  // 确认添加到资料库
  const confirmAddToLibrary = () => {
    if (!tempPreviewSource) return;
    
    console.log('✅ [Library] 添加到资料库:', tempPreviewSource.title);
    
    // 添加到 Store
    addSource(notebookId, {
      title: tempPreviewSource.title,
      type: tempPreviewSource.type,
      content: tempPreviewSource.content,
      isSelected: true,
      meta: tempPreviewSource.meta,
    });
    
    // 清理状态
    setTempPreviewSource(null);
    setNetSearchResults([]);
    setUrlInput('');
    setViewMode('list');
  };
  
  // 清空搜索结果
  const clearSearch = () => {
    setNetSearchResults([]);
    setSearchStage('idle');
    setTempPreviewSource(null);
    setIsPreviewLoading(false);
    setUrlInput('');
    setSelectedResultLinks(new Set());
    setViewMode('list');
  };
  
  // ===== 搜索结果选择控制 =====
  const toggleResultSelection = (link: string) => {
    setSelectedResultLinks(prev => {
      const newSet = new Set(prev);
      if (newSet.has(link)) {
        newSet.delete(link);
      } else {
        newSet.add(link);
      }
      return newSet;
    });
  };
  
  const selectAllResults = () => {
    setSelectedResultLinks(new Set(netSearchResults.map(r => r.link)));
  };
  
  const deselectAllResults = () => {
    setSelectedResultLinks(new Set());
  };
  
  // ===== 批量导入逻辑 =====
  const handleBatchImport = async () => {
    if (selectedResultLinks.size === 0) return;
    
    // 获取选中的搜索结果
    const selectedResults = netSearchResults.filter(r => selectedResultLinks.has(r.link));
    const total = selectedResults.length;
    
    console.log(`🚀 [BatchImport] 开始批量导入 ${total} 个资料`);
    
    setBatchImportProgress({
      isImporting: true,
      current: 0,
      total,
      currentTitle: selectedResults[0]?.title || '',
      currentLink: selectedResults[0]?.link || '',
    });
    
    const importedSourceIds: string[] = [];
    
    for (let i = 0; i < selectedResults.length; i++) {
      const result = selectedResults[i];
      
      setBatchImportProgress(prev => ({
        ...prev,
        current: i + 1,
        currentTitle: result.title,
        currentLink: result.link, // 新增：用于精确匹配当前卡片
      }));
      
      console.log(`📥 [BatchImport] (${i + 1}/${total}) 正在抓取: ${result.title}`);
      
      try {
        // 调用解析器抓取内容
        const { title, content } = await parseWebUrl(result.link);
        
        // 内容兜底处理
        let finalContent: string;
        let contentIsFormatted = true;
        
        if (content && content.trim().length > 50) {
          finalContent = content;
          contentIsFormatted = false;
        } else {
          finalContent = `## ${result.title}

**来源**: [${result.source === 'bilibili' ? '哔哩哔哩' : '网页'}](${result.link})

---

### 摘要

${result.snippet || '暂无摘要信息'}

---

> ⚠️ **内容提取受限** - 该网页的完整内容无法自动提取`;
        }
        
        // 添加到 Store（优先使用搜索结果中的中文标题，避免乱码）
        const finalTitle = result.title || title || '未命名资料';
        const newSource = addSource(notebookId, {
          title: finalTitle,
          type: result.source === 'bilibili' ? 'bili' : 'web',
          content: finalContent,
          isSelected: true,
          meta: {
            url: result.link,
            isFormatted: contentIsFormatted,
          },
        });
        
        if (newSource) {
          importedSourceIds.push(newSource.id);
        }
        
        console.log(`✅ [BatchImport] (${i + 1}/${total}) 导入成功: ${finalTitle}`);
        
      } catch (error) {
        console.error(`❌ [BatchImport] (${i + 1}/${total}) 导入失败:`, result.title, error);
        // 继续导入其他资料，不中断流程
      }
    }
    
    console.log(`🎉 [BatchImport] 批量导入完成，成功 ${importedSourceIds.length}/${total} 个`);
    
    // 重置状态
    setBatchImportProgress({ isImporting: false, current: 0, total: 0, currentTitle: '', currentLink: '' });
    setSelectedResultLinks(new Set());
    setNetSearchResults([]);
    setUrlInput('');
    setViewMode('list');
    
    // 自动选中第一个导入的资料进行预览
    if (importedSourceIds.length > 0) {
      setTimeout(() => {
        setPreviewSourceId(importedSourceIds[0]);
        setViewMode('reader');
      }, 300);
    }
  };

  // ===== 关键：统一渲染源 =====
  // 优先显示临时预览，如果没有，再显示选中的文件
  const sourceToDisplay = tempPreviewSource || previewSource;
  const isTempPreview = !!tempPreviewSource;
  
  // 调试日志
  console.log('[SourcePanel] 渲染状态:', {
    viewMode,
    isPreviewLoading,
    hasTempSource: !!tempPreviewSource,
    hasPreviewSource: !!previewSource,
    sourceToDisplay: sourceToDisplay?.title || null,
  });

  if (!isOpen) return null;

  return (
    // ===== 根容器：必须有 relative，承载所有 absolute 子元素 =====
    <div className="h-full w-full flex flex-col relative overflow-hidden bg-[#0F121E]">
      
      {/* ===== 1. Loading 遮罩层 (absolute 定位，限制在 Panel 内部) ===== */}
      <AnimatePresence>
        {isPreviewLoading && (
          <motion.div
            key="loading-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="absolute inset-0 z-[100] bg-[#0F121E] flex flex-col"
          >
            {/* Header */}
            <div className="h-14 flex items-center px-4 border-b border-white/5 flex-shrink-0">
              <button
                onClick={() => {
                  setIsPreviewLoading(false);
                  setTempPreviewSource(null);
                  setSearchStage('idle');
                  setViewMode('list');
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm text-slate-400 ml-2">知识提取中...</span>
            </div>
            
            {/* Knowledge Loader - 生动的加载动画 */}
            <div className="flex-1 flex flex-col items-center justify-center">
              {/* 光晕背景 */}
              <div className="relative mb-8">
                <div className="absolute inset-0 w-24 h-24 bg-gradient-to-r from-purple-500/30 to-blue-500/30 rounded-full blur-3xl animate-pulse" />
                <div className="absolute inset-0 w-24 h-24 bg-purple-500/20 rounded-full blur-2xl animate-ping" style={{ animationDuration: '2s' }} />
                
                {/* 大脑/文档图标 */}
                <div className="relative w-20 h-20 flex items-center justify-center">
                  <Bot className="w-12 h-12 text-purple-400 animate-bounce" style={{ animationDuration: '1.5s' }} />
                </div>
              </div>
              
              {/* 动态提示文字 */}
              <KnowledgeLoaderText />
              
              {/* 流动进度条 */}
              <div className="w-64 h-1.5 bg-white/10 rounded-full overflow-hidden mt-8">
                <motion.div
                  className="h-full bg-gradient-to-r from-purple-500 via-blue-500 to-purple-500 rounded-full"
                  style={{ backgroundSize: '200% 100%' }}
                  animate={{
                    backgroundPosition: ['0% 0%', '100% 0%', '0% 0%'],
                  }}
                  transition={{
                    duration: 2,
                    repeat: Infinity,
                    ease: 'linear',
                  }}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ===== 2. Header (固定高度，z-10 确保在内容之上) ===== */}
      <div className="h-14 flex items-center justify-between px-6 border-b border-white/5 flex-shrink-0 z-10 bg-[#0F121E]">
        <span className="font-medium text-slate-200 text-sm tracking-wide">资料库</span>
        <button onClick={onClose} className="text-slate-500 hover:text-white transition-colors">
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      {/* ===== 3. Content Area (自适应高度，relative 承载内部 absolute) ===== */}
      <div className="flex-1 relative w-full overflow-hidden min-h-0">
              {/* ===== 主视图切换 ===== */}
              <AnimatePresence mode="wait" initial={false}>
                {/* ===== 阅读器视图（有数据就显示）===== */}
                {viewMode === 'reader' && sourceToDisplay ? (
                  <MemoizedReaderView 
                    key={`reader-view-${sourceToDisplay.id}-${renderTick}`}
                    source={sourceToDisplay}
                    notebookId={notebookId}
                    isTempPreview={isTempPreview}
                    onConfirmAdd={isTempPreview ? confirmAddToLibrary : undefined}
                    onForceRefresh={forceRefresh}
                    onClose={() => {
                      console.log('[SourcePanel] 关闭阅读器');
                      setPreviewSourceId(null);
                      setTempPreviewSource(null);
                      setIsPreviewLoading(false);
                      setViewMode('list');
                    }}
                  />
                
                /* ===== 空状态（有 reader 视图但无数据）===== */
                ) : viewMode === 'reader' ? (
                  <motion.div
                    key="empty-reader"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="absolute inset-0 flex items-center justify-center bg-[#0F121E]"
                  >
                    <div className="text-center text-slate-500">
                      <AlertCircle className="w-12 h-12 mx-auto mb-4 opacity-50" />
                      <p>没有可预览的内容</p>
                      <button
                        onClick={() => {
                          setViewMode('list');
                          setIsPreviewLoading(false);
                        }}
                        className="mt-4 text-sm text-purple-400 hover:underline"
                      >
                        返回资料库
                      </button>
                    </div>
                  </motion.div>
                
                ) : viewMode === 'search-results' ? (
                  <SearchResultsView
                    key="search-results-view"
                    results={netSearchResults}
                    selectedLinks={selectedResultLinks}
                    onToggleSelection={toggleResultSelection}
                    onSelectAll={selectAllResults}
                    onDeselectAll={deselectAllResults}
                    onBatchImport={handleBatchImport}
                    onBack={clearSearch}
                    onPreviewResult={handleSearchResultClick}
                    importProgress={batchImportProgress}
                  />
                ) : viewMode === 'history-notebooks' ? (
                  <HistoryNotebookListView
                    key="history-notebooks-view"
                    notebooksByCategory={notebooksByCategory}
                    onBack={() => setViewMode('list')}
                    onNotebookSelect={(notebookId) => {
                      setSelectedHistoryNotebookId(notebookId);
                      setViewMode('history-sources');
                    }}
                    getSourceIcon={getSourceIcon}
                  />
                ) : viewMode === 'history-sources' && selectedHistoryNotebook ? (
                  <HistorySourceListView
                    key="history-sources-view"
                    notebook={selectedHistoryNotebook}
                    pendingImports={pendingImports}
                    onBack={() => {
                      // Don't clear pendingImports - preserve selections when navigating
                      setSelectedHistoryNotebookId(null);
                      setViewMode('history-notebooks');
                    }}
                    onToggleSource={togglePendingImport}
                    onConfirmImport={handleConfirmBatchImport}
                    getSourceIcon={getSourceIcon}
                    formatDate={formatDate}
                  />
                ) : (
                  <ListView
                    key="list-view"
                    fileInputRef={fileInputRef}
                    handleFileSelect={handleFileSelect}
                    isParsing={isParsing}
                    parsingFileName={parsingFileName}
                    sources={sources}
                    notebookId={notebookId}
                    onSourceClick={(source) => {
                      setPreviewSourceId(source.id);
                      setViewMode('reader');
                    }}
                    deleteSource={deleteSource}
                    toggleSourceSelection={toggleSourceSelection}
                    getSourceIcon={getSourceIcon}
                    formatDate={formatDate}
                    onImportFromHistory={() => setViewMode('history-notebooks')}
                    urlInput={urlInput}
                    setUrlInput={setUrlInput}
                    handleUrlImport={handleUrlImport}
                    searchStage={searchStage}
                    onNetworkSearch={performNetworkSearch}
                    onClearSearch={clearSearch}
                  />
                )}
              </AnimatePresence>
            </div>

      {/* ===== 4. 导入进度遮罩已移除，改为卡片内联动画 ===== */}
    </div>
  );
};


