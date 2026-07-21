import React, { useState, useMemo, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { 
  PanelRightClose, PanelRightOpen, PanelLeftOpen,
  Send, Paperclip, Sparkles,
  ChevronLeft, Settings, Square, Trash2
} from 'lucide-react';

// Components
import MagicBento from '../components/MagicBento';
import StudioDetail from '../components/StudioDetail';
import { SourcePanel } from '../components/features/SourcePanel';
import DarkVeil from '../components/ui/DarkVeil/DarkVeil';
import GradientText from '../components/ui/GradientText/GradientText';
import ArtifactHistoryList from '../components/features/studio/ArtifactHistoryList';
import { ThinkingBubble } from '../components/ui/ThinkingBubble';
import { useStore, getSelectedContent } from '../lib/store';
import { parseFile } from '../lib/parsers';
import { streamChatCompletion } from '../lib/llm';
import { useSmoothStream } from '../lib/hooks/useSmoothStream';
import type { SourceDocument, ArtifactItem } from '../types';

// Styles & Animation
const springTransition = { 
  type: "spring", 
  stiffness: 120, // Was 300 (too stiff)
  damping: 20,    // Was 30
  mass: 1 
};

// Focus Mode Layout Animation
const layoutSpringTransition = {
  type: "spring",
  stiffness: 300,
  damping: 30,
  mass: 1
};

// Layout Mode Type
type LayoutMode = 'default' | 'focus-source' | 'focus-studio';

// Layout Variants for Three Panels
const leftPanelVariants = {
  default: { flex: '0 0 20%' },
  'focus-source': { flex: '0 0 55%' },
  'focus-studio': { flex: '0 0 20%' }
};

const middlePanelVariants = {
  default: { flex: '1 1 60%' },
  'focus-source': { flex: '0 0 25%' },
  'focus-studio': { flex: '0 0 25%' }
};

const rightPanelVariants = {
  default: { flex: '0 0 20%' },
  'focus-source': { flex: '0 0 20%' },
  'focus-studio': { flex: '0 0 55%' }
};

interface WorkspaceProps {
  projectTitle: string;
  onBack: () => void;
}

const Workspace: React.FC<WorkspaceProps> = ({ projectTitle, onBack }) => {
  // Zustand Store
  const { 
    notebooks, 
    activeNotebookId, 
    addSource,
    addChatMessage,
    clearChatHistory,
    setStreamingContent,
    setIsGenerating,
    streamingContent,
    isGenerating,
    deleteArtifactFromHistory
  } = useStore();

  // Find current notebook
  const notebook = useMemo(() => {
    if (!activeNotebookId) return null;
    return notebooks.find(nb => nb.id === activeNotebookId) || null;
  }, [notebooks, activeNotebookId]);

  // Get artifact history (default to empty array)
  const artifactHistory = notebook?.artifactHistory || [];

  // Edge case: if notebook not found, trigger back to dashboard
  useEffect(() => {
    if (activeNotebookId && !notebook) {
      onBack();
    }
  }, [activeNotebookId, notebook, onBack]);

  // Edge case: if notebook not found, show loading state
  if (!notebook) {
    return null;
  }
  // Layout State
  const [isLeftOpen, setIsLeftOpen] = useState(true);
  const [isRightOpen, setIsRightOpen] = useState(true);
  
  // Focus Mode Layout State
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('default');
  
  // Studio Navigation State
  const [activeStudioFeature, setActiveStudioFeature] = useState<string | null>(null);
  const [viewingArtifact, setViewingArtifact] = useState<ArtifactItem | null>(null);
  
  // Auto-detect Studio focus mode based on activeStudioFeature
  useEffect(() => {
    if (activeStudioFeature) {
      // When viewing detail, enter focus-studio mode
      setLayoutMode('focus-studio');
    } else {
      // When exiting detail, return to appropriate mode
      // If source is previewing, keep focus-source; otherwise return to default
      // This is handled by checking if we need to maintain focus-source
      // For now, just return to default when studio detail closes
      if (layoutMode === 'focus-studio') {
        setLayoutMode('default');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStudioFeature]);
  
  // Reset layout mode when panels are closed
  useEffect(() => {
    if (!isLeftOpen && layoutMode === 'focus-source') {
      setLayoutMode('default');
    }
  }, [isLeftOpen, layoutMode]);
  
  useEffect(() => {
    if (!isRightOpen && layoutMode === 'focus-studio') {
      setLayoutMode('default');
    }
  }, [isRightOpen, layoutMode]);
  
  // Interaction State
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [hasChatStarted, setHasChatStarted] = useState(false); // Controls Input Position
  const [inputValue, setInputValue] = useState("");
  
  // File Upload State (for Chat Area)
  const workspaceFileInputRef = useRef<HTMLInputElement>(null);
  
  // Ref for text input (for focus management)
  const textInputRef = useRef<HTMLInputElement>(null);
  
  // Ref to track accumulated streaming content (用于最终保存)
  const streamingContentRef = useRef<string>('');
  
  // Ref for auto-scroll to bottom of chat
  const chatEndRef = useRef<HTMLDivElement>(null);
  
  // 使用平滑流式输出 Hook
  const smoothStream = useSmoothStream(
    // 显示内容更新回调
    (displayContent: string) => {
      // 实时检测 Auto-Edit 指令（基于显示内容）
      const cleanedContent = parseAndExecuteAutoEdit(displayContent);
      setStreamingContent(cleanedContent);
    },
    // 缓冲区更新回调（用于 Auto-Edit 检测，基于完整缓冲区）
    (bufferContent: string) => {
      // 实时检测 Auto-Edit 指令（基于完整缓冲区，更准确）
      parseAndExecuteAutoEdit(bufferContent);
    }
  );

  // Simple toast notification function
  const showToast = (message: string) => {
    // Create a simple toast element
    const toast = document.createElement('div');
    toast.textContent = message;
    toast.className = 'fixed top-4 right-4 bg-green-500 text-white px-4 py-2 rounded-lg shadow-lg z-50 transition-opacity duration-300';
    toast.style.opacity = '0';
    document.body.appendChild(toast);
    
    // Fade in
    setTimeout(() => {
      toast.style.opacity = '1';
    }, 10);
    
    // Remove after 3 seconds
    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => {
        document.body.removeChild(toast);
      }, 300);
    }, 3000);
  };

  // 已执行的 Auto-Edit 指令去重 Set（防止重复执行）
  const executedEditIdsRef = useRef<Set<string>>(new Set());
  
  // Helper function to parse and execute auto-edit instructions
  // 使用"推土机"正则，忽略 AUTO_EDIT 和 JSON 之间的任何乱码符号，支持多指令执行
  const parseAndExecuteAutoEdit = (content: string): string => {
    // 推土机正则：匹配 AUTO_EDIT ... {json} ... END_EDIT，忽略中间的非 JSON 字符，全局匹配
    // 这个正则可以匹配各种格式变体，包括 AUTO_EDIT]{、AUTO_EDIT> { 等
    const commandRegex = /\[\[AUTO_EDIT\]\]\s*(\{[\s\S]*?\})\s*\[\[END_EDIT\]\]/gi;
    
    let executedCount = 0;
    let match;
    
    // 重置 lastIndex 防止死循环
    commandRegex.lastIndex = 0;
    
    // 1. 先执行所有指令（循环处理所有匹配）
    while ((match = commandRegex.exec(content)) !== null) {
      try {
        const jsonStr = match[1].trim(); // 捕获组1是 JSON 字符串
        
        // 容错：检查 JSON 是否完整（必须有闭合的 }）
        const openBraces = (jsonStr.match(/\{/g) || []).length;
        const closeBraces = (jsonStr.match(/\}/g) || []).length;
        if (openBraces !== closeBraces) {
          // JSON 不完整，跳过（可能是流式传输未完成）
          continue;
        }
        
        const editData = JSON.parse(jsonStr);
        
        if (editData.id && editData.original && editData.new) {
          // 防重复执行：生成唯一标识
          const editKey = `${editData.id}:${editData.original.substring(0, 20)}:${editData.new.substring(0, 20)}`;
          
          if (executedEditIdsRef.current.has(editKey)) {
            // 已执行过，跳过
            continue;
          }
          
          // 获取 scope 参数，默认为 'one'
          const scope = editData.scope === 'all' ? 'all' : 'one';
          
          const state = useStore.getState();
          const success = state.autoUpdateSource(editData.id, editData.original, editData.new, scope);
          
          if (success) {
            executedCount++;
            executedEditIdsRef.current.add(editKey);
            const scopeText = scope === 'all' ? '全局' : '单处';
            console.log(`✅ [Auto-Edit] 文档更新成功 (ID: ${editData.id}, 范围: ${scopeText})`);
          }
          // 失败时不打印日志（降噪，由 store.ts 统一处理）
        }
      } catch (error) {
        // 降噪：JSON 解析失败时不打印 error，只记录 warn（可能是流式传输未完成）
        if (error instanceof SyntaxError) {
          // JSON 不完整，静默跳过
          continue;
        } else {
          console.warn('⚠️ [Auto-Edit] 指令解析异常:', error);
        }
      }
    }
    
    // 2. 显示通知（如果有成功执行的指令）
    if (executedCount > 0) {
      showToast(executedCount > 1 ? `已自动更新 ${executedCount} 处文档` : '文档已自动更新');
    }
    
    // 3. 升级清洗正则：匹配指令及其外层的括号（支持 [[...]] 或 <<<...>>> 等多种包裹形式）
    // 匹配可选的前缀([[或<<<) + AUTO_EDIT + 内容 + END_EDIT + 可选后缀(]]或>>>)
    const cleanRegex = /(?:\[\[|<<<|\s)*AUTO_EDIT[\s\S]*?END_EDIT(?:\]\]|>>>|\s)*/gi;
    
    // 第一次清理：移除所有指令块及其外层括号
    let cleanedContent = content.replace(cleanRegex, '');
    
    // 4. 二次清理：移除开头可能残留的 ] 或 > 符号，并去除空白
    cleanedContent = cleanedContent.replace(/^[\]>\s]+/, '').trim();
    
    // 5. 清理末尾可能残留的 [ 或 < 符号
    cleanedContent = cleanedContent.replace(/[\[<\s]+$/, '').trim();
    
    return cleanedContent;
  };

  const handleSendMessage = async () => {
    // Guard: Check if input is empty or already generating
    if (!inputValue.trim() || isGenerating || !activeNotebookId) return;
    
    const userMessage = inputValue.trim();
    setHasChatStarted(true);
    setInputValue("");
    
    try {
      // Add user message to chat history
      addChatMessage(activeNotebookId, {
        role: 'user',
        content: userMessage,
      });

      // Get RAG context from selected sources
      const state = useStore.getState();
      const context = getSelectedContent(state);

      // Initialize streaming state
      streamingContentRef.current = '';
      setIsGenerating(true);
      setStreamingContent('');

      // Get updated notebook from state (includes the user message we just added)
      const updatedNotebook = state.notebooks.find(nb => nb.id === activeNotebookId);
      if (!updatedNotebook) {
        throw new Error('Notebook not found');
      }

      // Prepare chat history for LLM (convert store format to LLM format)
      const chatHistory = updatedNotebook.chatHistory.map(msg => ({
        role: msg.role === 'user' ? 'user' as const : 'assistant' as const,
        content: msg.content,
      }));

      // 重置平滑流式状态
      smoothStream.reset();
      executedEditIdsRef.current.clear();
      
      // 启动平滑流式输出
      smoothStream.start();
      
      // Call LLM with streaming
      await streamChatCompletion(
        chatHistory,
        context,
        (chunk: string) => {
          // 将接收到的 chunk 追加到缓冲区
          smoothStream.appendToBuffer(chunk);
          // 同时累积到 streamingContentRef（用于流式完成后的最终处理）
          streamingContentRef.current += chunk;
        }
      );
      
      // 流式传输完成后，等待平滑输出完成
      await smoothStream.waitForCompletion(2000);
      
      // 停止平滑流式输出
      smoothStream.stop();

      // After streaming completes, parse and execute any remaining auto-edit instructions
      // 使用最终缓冲区内容（更完整，包含所有数据）
      const finalBufferContent = smoothStream.getBufferContent();
      if (finalBufferContent) {
        // Parse and execute auto-edit (if not already executed)
        const cleanedResponse = parseAndExecuteAutoEdit(finalBufferContent);
        
        // Save the cleaned message (without instruction block)
        addChatMessage(activeNotebookId, {
          role: 'assistant',
          content: cleanedResponse,
        });
      }

      // Reset streaming state
      setStreamingContent('');
      streamingContentRef.current = '';
      smoothStream.reset();
      executedEditIdsRef.current.clear();
    } catch (error) {
      console.error('Failed to send message:', error);
      // Add error message to chat
      if (activeNotebookId) {
        addChatMessage(activeNotebookId, {
          role: 'assistant',
          content: '抱歉，处理您的消息时出现了错误。请稍后重试。',
        });
      }
    } finally {
      // Always reset generating state
      setIsGenerating(false);
      setStreamingContent('');
      streamingContentRef.current = '';
      smoothStream.reset();
      executedEditIdsRef.current.clear();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isGenerating) {
        handleSendMessage();
      }
    }
  };

  const handleStop = () => {
    // Placeholder: For now, just reset the generating state
    // In the future, this could use AbortController to cancel the fetch
    setIsGenerating(false);
    setStreamingContent('');
    streamingContentRef.current = '';
    smoothStream.reset();
    executedEditIdsRef.current.clear();
  };

  // Auto-scroll to bottom when chat updates
  useEffect(() => {
    if (hasChatStarted && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [notebook.chatHistory, streamingContent, hasChatStarted]);

  // Handle file upload from Chat Area
  const handleWorkspaceFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeNotebookId) return;

    const fileName = file.name;
    const fileExtension = fileName.split('.').pop()?.toLowerCase() || '';

    // Validate file type
    const allowedTypes = ['pdf', 'docx', 'doc', 'txt', 'md', 'markdown'];
    if (!allowedTypes.includes(fileExtension)) {
      alert(`不支持的文件类型: ${fileExtension}。支持的类型: ${allowedTypes.join(', ')}`);
      return;
    }

    // Determine source type
    let sourceType: SourceDocument['type'] = 'text';
    if (fileExtension === 'pdf') {
      sourceType = 'pdf';
    } else if (fileExtension === 'docx' || fileExtension === 'doc') {
      sourceType = 'word';
    } else if (fileExtension === 'md' || fileExtension === 'markdown') {
      sourceType = 'markdown';
    }

    try {
      // Parse file
      const content = await parseFile(file);

      // Add to store
      addSource(activeNotebookId, {
        title: fileName,
        type: sourceType,
        content: content,
        isSelected: true,
      });

      // If Source Panel is closed, open it so user can see the new file
      if (!isLeftOpen) {
        setIsLeftOpen(true);
      }
    } catch (error) {
      console.error('Failed to parse file:', error);
      alert(`解析文件失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }

    // Reset file input
    if (workspaceFileInputRef.current) {
      workspaceFileInputRef.current.value = '';
    }
  };

  // History selection handler
  const handleHistorySelect = (item: ArtifactItem) => {
    setViewingArtifact(item);
    setActiveStudioFeature(item.type);
  };

  // Back from detail handler
  const handleBackFromDetail = () => {
    setActiveStudioFeature(null);
    setViewingArtifact(null);
  };

  // Create New (Clear history view to trigger new generation)
  const handleMagicBentoClick = (feature: string) => {
    setViewingArtifact(null);
    setActiveStudioFeature(feature);
    setIsRightOpen(true); // <--- Auto-open the panel
  };

  // Delete artifact handler
  const handleDeleteArtifact = (e: React.MouseEvent, artifactId: string) => {
    e.stopPropagation();
    if (!activeNotebookId) return;
    deleteArtifactFromHistory(activeNotebookId, artifactId);
    // If we're viewing this artifact, go back
    if (viewingArtifact?.id === artifactId) {
      handleBackFromDetail();
    }
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-[#0B0F19] text-slate-200 font-sans selection:bg-purple-500/30 relative overflow-hidden">
      
      {/* --- DARKVEIL BACKGROUND --- */}
      <div className="fixed inset-0 z-0">
        <DarkVeil
          hueShift={0}
          noiseIntensity={0}
          scanlineIntensity={0}
          speed={0.5}
          scanlineFrequency={0}
          warpAmount={0}
          resolutionScale={1}
        />
      </div>
      
      {/* --- CONTENT LAYER (Above Background) --- */}
      <div className="relative z-10 flex flex-col h-full">
      
      {/* --- GLOBAL HEADER --- */}
      <header className="h-16 w-full border-b border-white/5 bg-[#0B0F19]/80 backdrop-blur-sm flex items-center justify-between px-6 shrink-0 z-50">
        <div className="flex items-center gap-4">
          {/* Back Button */}
          <button 
            onClick={onBack}
            className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
            title="Back to Dashboard"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          {/* Divider */}
          <div className="h-4 w-px bg-white/20"></div>

          {/* LEFT PANEL TOGGLE (Visible only when Closed) */}
          {!isLeftOpen && (
            <button 
              onClick={() => setIsLeftOpen(true)}
              className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors mr-2 flex-shrink-0"
              title="Open Library"
              aria-label="Open Library Panel"
            >
              <PanelLeftOpen className="w-5 h-5" />
            </button>
          )}

          {/* Project Title */}
          <GradientText
            colors={["#818cf8", "#c084fc", "#38bdf8", "#818cf8"]}
            animationSpeed={5}
            showBorder={false}
            className="text-lg font-bold truncate max-w-md cursor-default"
          >
            {notebook?.title || projectTitle}
          </GradientText>
        </div>

        <div className="flex items-center gap-2 text-slate-400 flex-shrink-0">
          {/* RIGHT PANEL TOGGLE (Visible only when Closed) */}
          {!isRightOpen && (
            <button 
              onClick={() => setIsRightOpen(true)}
              className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors flex-shrink-0"
              title="Open Studio"
              aria-label="Open Studio Panel"
            >
              <PanelRightOpen className="w-5 h-5" />
            </button>
          )}
          
          {/* Settings */}
          <button className="p-2 rounded-lg hover:bg-white/10 hover:text-white transition-colors flex-shrink-0">
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* --- MAIN CONTENT AREA (Floating Islands) --- */}
      <main className="flex-1 flex p-4 gap-4 relative overflow-hidden">

      {/* --- LEFT PANEL: Source Manager --- */}
      <AnimatePresence>
        {isLeftOpen && (
          <motion.div
            initial={{ width: 0, opacity: 0, x: -20 }}
            animate={{
              ...leftPanelVariants[layoutMode],
              opacity: 1,
              x: 0
            }}
            exit={{ width: 0, opacity: 0, x: -20 }}
            transition={layoutSpringTransition}
            className="h-full rounded-3xl border border-white/10 bg-[#0F121E]/80 backdrop-blur-xl flex flex-col relative z-40 shadow-2xl overflow-hidden"
          >
            <SourcePanel 
              isOpen={true}
              onClose={() => {
                setIsLeftOpen(false);
                // Reset layout mode when closing panel
                if (layoutMode === 'focus-source' && !activeStudioFeature) {
                  setLayoutMode('default');
                }
              }}
              notebookId={notebook.id}
              onPreviewChange={(isPreviewing) => {
                if (isPreviewing) {
                  setLayoutMode('focus-source');
                } else if (layoutMode === 'focus-source' && !activeStudioFeature) {
                  setLayoutMode('default');
                }
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden File Input for Chat Area */}
      <input
        ref={workspaceFileInputRef}
        type="file"
        accept=".pdf,.docx,.doc,.txt,.md,.markdown"
        onChange={handleWorkspaceFileUpload}
        className="hidden"
      />

      {/* --- MIDDLE PANEL: Chat & Hero --- */}
      <motion.div 
        animate={middlePanelVariants[layoutMode]}
        transition={layoutSpringTransition}
        className="flex flex-col relative z-10 h-full rounded-3xl border border-white/10 bg-[#0F121E]/50 backdrop-blur-xl shadow-2xl overflow-hidden min-w-0"
      >
        {/* Header */}
        <div className="h-14 flex items-center justify-between px-6 border-b border-white/5 bg-transparent z-20">
          <span className="font-medium text-slate-200 text-sm tracking-wide">灵犀对话</span>
          {hasChatStarted && (
            <button
                  onClick={() => {
                    if (confirm('清空对话？')) {
                      if (activeNotebookId) {
                        clearChatHistory(activeNotebookId);
                        setHasChatStarted(false);
                        setStreamingContent('');
                        streamingContentRef.current = '';
                        smoothStream.reset();
                      }
                    }
                  }}
              className="p-2 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
              title="清空对话"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Main Content Area */}
        <div className="flex-1 relative flex flex-col min-h-0">
          
          {/* Cinematic Hero Section - No layout animations */}
          <div 
            className={`absolute inset-0 flex flex-col items-center justify-center transition-opacity duration-700 ease-in-out ${
              hasChatStarted ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
            style={{ 
              transform: 'none',
              contain: 'layout style paint',
              isolation: 'isolate'
            }}
          >
            {/* --- LAYER 2: CONTENT (Foreground) --- */}
            <div className="relative z-10 flex flex-col items-center w-full max-w-4xl">
              
              {/* Title & Subtitle */}
              <h1 className="text-5xl font-bold mb-6 tracking-tight bg-gradient-to-b from-white via-slate-200 to-slate-500 bg-clip-text text-transparent drop-shadow-2xl">
                 欢迎你，创作者
              </h1>
              <p className="text-slate-300 mb-12 font-light text-lg tracking-wide drop-shadow-md">
                 今天我们将探索哪些知识?
              </p>

              {/* Glass Action Pills */}
              <div className="flex gap-3 mb-12">
                <button 
                  onClick={() => {
                    setInputValue("请帮我分析这份资料的核心内容");
                    setIsInputFocused(true);
                    // Focus the input element directly
                    setTimeout(() => {
                      textInputRef.current?.focus();
                    }, 0);
                  }}
                  className="px-5 py-2.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-md text-slate-200 text-sm hover:bg-white/15 hover:scale-105 hover:text-white transition-all duration-300 shadow-lg flex items-center gap-2 group"
                >
                  <Sparkles className="w-3.5 h-3.5 text-purple-400 group-hover:text-purple-300" />
                  分析这个 PDF
                </button>

                <button 
                  onClick={() => handleMagicBentoClick('quiz')}
                  className="px-5 py-2.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-md text-slate-200 text-sm hover:bg-white/15 hover:scale-105 hover:text-white transition-all duration-300 shadow-lg flex items-center gap-2 group"
                >
                  <Sparkles className="w-3.5 h-3.5 text-orange-400 group-hover:text-orange-300" />
                  生成一个测验
                </button>

                <button 
                  onClick={() => handleMagicBentoClick('debate')}
                  className="px-5 py-2.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-md text-slate-200 text-sm hover:bg-white/15 hover:scale-105 hover:text-white transition-all duration-300 shadow-lg flex items-center gap-2 group"
                >
                  <Sparkles className="w-3.5 h-3.5 text-blue-400 group-hover:text-blue-300" />
                  辩论一个主题
                </button>
              </div>

              {/* Central Input Box */}
              <div className="w-full max-w-2xl px-6">
                 <div 
                   className={`w-full bg-[#1A1D26]/80 backdrop-blur-2xl border transition-all duration-300 rounded-2xl shadow-2xl flex items-center p-2 gap-2 ${
                     isInputFocused ? 'border-purple-500/50 shadow-purple-500/20 ring-1 ring-purple-500/20' : 'border-white/10 shadow-black/50'
                   }`}
                 >
                    <button 
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        workspaceFileInputRef.current?.click();
                      }}
                      className="p-3 text-slate-400 hover:text-white hover:bg-white/5 rounded-xl transition-colors"
                    >
                      <Paperclip className="w-5 h-5" />
                    </button>
                    <input 
                      ref={textInputRef}
                      type="text" 
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      onFocus={() => setIsInputFocused(true)}
                      onBlur={() => setIsInputFocused(false)}
                      onKeyDown={handleKeyDown}
                      placeholder="输入您的问题..." 
                      disabled={isGenerating}
                      className="flex-1 bg-transparent border-none outline-none text-slate-200 placeholder:text-slate-500 text-base px-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                    <button 
                      onClick={isGenerating ? handleStop : handleSendMessage}
                      disabled={!isGenerating && !inputValue.trim()}
                      className={`p-3 rounded-xl transition-all duration-300 ${
                        isGenerating 
                          ? 'bg-red-600 text-white shadow-lg shadow-red-600/30 hover:bg-red-700' 
                          : inputValue.trim() 
                            ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/30' 
                            : 'bg-white/5 text-slate-500'
                      } disabled:cursor-not-allowed`}
                    >
                      {isGenerating ? (
                        <Square className="w-5 h-5" />
                      ) : (
                        <Send className="w-5 h-5" />
                      )}
                    </button>
                 </div>
              </div>
            </div>
          </div>

          {/* Chat History Area (Visible when chat HAS started) */}
          <div 
            className={`flex-1 p-6 overflow-y-auto transition-all duration-500 min-h-0 ${
              hasChatStarted ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
             <div className="flex flex-col gap-8 pt-20">
                {/* Render chat history from notebook */}
                {notebook.chatHistory.map((message) => (
                  message.role === 'assistant' ? (
                    // AI 消息：无框、Gemini 风格排版
                    <div key={message.id} className="flex w-full justify-start mb-8 px-4 md:px-0">
                      <div className="flex items-start gap-4 max-w-4xl w-full">
                        {/* 图标 */}
                        <div className="mt-1 w-8 h-8 flex-shrink-0 rounded-full bg-gradient-to-tr from-purple-500 to-blue-500 flex items-center justify-center">
                          <Sparkles className="w-5 h-5 text-white" />
                        </div>

                        {/* 核心内容区 */}
                        <div className="flex-1 overflow-hidden">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-semibold text-sm text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-blue-400">
                              LinkSpace AI
                            </span>
                          </div>
                          
                          {/* Markdown 渲染器 */}
                          <div className="max-w-none text-slate-300">
                            <ReactMarkdown 
                              remarkPlugins={[remarkGfm]}
                              components={{
                              // 自定义特定标签样式以完美复刻 Gemini
                              p: ({node, ...props}) => <p className="mb-4 text-[15px] leading-7" {...props} />,
                              ul: ({node, ...props}) => <ul className="list-disc pl-5 mb-4 space-y-1" {...props} />,
                              ol: ({node, ...props}) => <ol className="list-decimal pl-5 mb-4 space-y-1" {...props} />,
                              li: ({node, ...props}) => <li className="pl-1" {...props} />,
                              strong: ({node, ...props}) => <strong className="font-bold text-white" {...props} />,
                              h1: ({node, ...props}) => <h1 className="text-2xl font-bold text-slate-100 mt-6 mb-4 first:mt-0" {...props} />,
                              h2: ({node, ...props}) => <h2 className="text-xl font-bold text-slate-100 mt-5 mb-3 first:mt-0" {...props} />,
                              h3: ({node, ...props}) => <h3 className="text-lg font-semibold text-slate-100 mt-4 mb-2 first:mt-0" {...props} />,
                              code: ({node, inline, ...props}: any) => 
                                inline ? (
                                  <code className="bg-slate-800/50 text-purple-300 px-1.5 py-0.5 rounded text-sm" {...props} />
                                ) : (
                                  <code className="block bg-slate-800/50 text-slate-200 p-3 rounded-lg overflow-x-auto mb-4 border border-white/10" {...props} />
                                ),
                              pre: ({node, ...props}) => <pre className="bg-slate-800/50 p-3 rounded-lg overflow-x-auto mb-4 border border-white/10" {...props} />,
                              blockquote: ({node, ...props}) => <blockquote className="border-l-4 border-purple-500/50 pl-4 py-2 my-4 bg-purple-500/5 rounded-r-lg" {...props} />,
                              a: ({node, ...props}: any) => (
                                <a 
                                  href={props.href} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className="text-blue-400 hover:text-blue-300 underline underline-offset-2"
                                  {...props}
                                />
                              ),
                            }}
                            >
                              {message.content}
                            </ReactMarkdown>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    // 用户消息：保持右侧气泡样式
                    <div key={message.id} className="flex w-full justify-end mb-8 pl-12">
                      <div className="bg-[#2f3542] text-white rounded-[20px] rounded-tr-sm px-6 py-3 shadow-md max-w-[85%] text-[15px] leading-relaxed">
                        {message.content}
                      </div>
                    </div>
                  )
                ))}
                
                {/* Thinking Bubble: 显示在生成开始但内容为空时 */}
                {isGenerating && !streamingContent && (
                  <div className="flex justify-start px-4 md:px-0">
                    <div className="flex items-start gap-4 max-w-4xl w-full">
                      <div className="mt-1 w-8 h-8 flex-shrink-0 rounded-full bg-gradient-to-tr from-purple-500 to-blue-500 flex items-center justify-center">
                        <Sparkles className="w-5 h-5 text-white" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold text-sm text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-blue-400">
                            LinkSpace AI
                          </span>
                        </div>
                        <ThinkingBubble isVisible={true} />
                      </div>
                    </div>
                  </div>
                )}
                
                {/* Streaming content with blinking cursor - 仿 Gemini 风格 */}
                {streamingContent && (
                  <div className="flex justify-start px-4 md:px-0">
                    <div className="flex items-start gap-4 max-w-4xl w-full">
                      <div className="mt-1 w-8 h-8 flex-shrink-0 rounded-full bg-gradient-to-tr from-purple-500 to-blue-500 flex items-center justify-center">
                        <Sparkles className="w-5 h-5 text-white" />
                      </div>
                        <div className="flex-1 overflow-hidden">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-semibold text-sm text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-blue-400">
                              LinkSpace AI
                            </span>
                          </div>
                          <div className="max-w-none text-slate-300">
                            <ReactMarkdown 
                              remarkPlugins={[remarkGfm]}
                              components={{
                            p: ({node, ...props}) => <p className="mb-4 text-[15px] leading-7" {...props} />,
                            ul: ({node, ...props}) => <ul className="list-disc pl-5 mb-4 space-y-1" {...props} />,
                            ol: ({node, ...props}) => <ol className="list-decimal pl-5 mb-4 space-y-1" {...props} />,
                            li: ({node, ...props}) => <li className="pl-1" {...props} />,
                            strong: ({node, ...props}) => <strong className="font-bold text-white" {...props} />,
                            h1: ({node, ...props}) => <h1 className="text-2xl font-bold text-slate-100 mt-6 mb-4 first:mt-0" {...props} />,
                            h2: ({node, ...props}) => <h2 className="text-xl font-bold text-slate-100 mt-5 mb-3 first:mt-0" {...props} />,
                            h3: ({node, ...props}) => <h3 className="text-lg font-semibold text-slate-100 mt-4 mb-2 first:mt-0" {...props} />,
                            code: ({node, inline, ...props}: any) => 
                              inline ? (
                                <code className="bg-slate-800/50 text-purple-300 px-1.5 py-0.5 rounded text-sm" {...props} />
                              ) : (
                                <code className="block bg-slate-800/50 text-slate-200 p-3 rounded-lg overflow-x-auto mb-4 border border-white/10" {...props} />
                              ),
                            pre: ({node, ...props}) => <pre className="bg-slate-800/50 p-3 rounded-lg overflow-x-auto mb-4 border border-white/10" {...props} />,
                            blockquote: ({node, ...props}) => <blockquote className="border-l-4 border-purple-500/50 pl-4 py-2 my-4 bg-purple-500/5 rounded-r-lg" {...props} />,
                            a: ({node, ...props}: any) => (
                              <a 
                                href={props.href} 
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="text-blue-400 hover:text-blue-300 underline underline-offset-2"
                                {...props}
                              />
                            ),
                          }}
                            >
                              {streamingContent}
                            </ReactMarkdown>
                          </div>
                        <span className="inline-block w-0.5 h-4 bg-slate-400 ml-1 animate-pulse">|</span>
                      </div>
                    </div>
                  </div>
                )}
                
                {/* Auto-scroll anchor */}
                <div ref={chatEndRef} />
             </div>
          </div>

        </div>

        {/* Sticky Footer Input (Visible ONLY when chat HAS started) */}
        <AnimatePresence>
          {hasChatStarted && (
            <motion.div 
              initial={{ y: 100, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="p-6 pb-8 bg-gradient-to-t from-[#0B0F19] to-transparent z-30"
            >
              <div className={`w-full max-w-3xl mx-auto bg-[#1A1D26]/90 backdrop-blur-xl border rounded-2xl shadow-2xl flex items-center p-2 gap-2 ${
                   isInputFocused ? 'border-purple-500/50' : 'border-white/10'
                 }`}>
                  <button 
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      workspaceFileInputRef.current?.click();
                    }}
                    className="p-3 text-slate-400 hover:text-white hover:bg-white/5 rounded-xl transition-colors"
                  >
                    <Paperclip className="w-5 h-5" />
                  </button>
                  <input 
                    ref={textInputRef}
                    type="text" 
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onFocus={() => setIsInputFocused(true)}
                    onBlur={() => setIsInputFocused(false)}
                    onKeyDown={handleKeyDown}
                    placeholder="继续追问..." 
                    disabled={isGenerating}
                    className="flex-1 bg-transparent border-none outline-none text-slate-200 placeholder:text-slate-500 text-base px-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                  <button 
                    onClick={isGenerating ? handleStop : handleSendMessage}
                    disabled={!isGenerating && !inputValue.trim()}
                    className={`p-3 rounded-xl transition-all duration-300 ${
                      isGenerating 
                        ? 'bg-red-600 text-white shadow-lg shadow-red-600/30 hover:bg-red-700' 
                        : inputValue.trim() 
                          ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/30 hover:bg-purple-700' 
                          : 'text-slate-400 hover:text-white hover:bg-white/5'
                    } disabled:cursor-not-allowed`}
                  >
                    {isGenerating ? (
                      <Square className="w-5 h-5" />
                    ) : (
                      <Send className="w-5 h-5" />
                    )}
                  </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* --- RIGHT PANEL: Studio --- */}
      <AnimatePresence mode='wait'>
        {isRightOpen && (
          <motion.div
            initial={{ width: 0, opacity: 0, x: 20 }}
            animate={{
              ...rightPanelVariants[layoutMode],
              opacity: 1,
              x: 0
            }}
            exit={{ width: 0, opacity: 0, x: 20 }}
            transition={layoutSpringTransition}
            className="h-full rounded-3xl border border-white/10 bg-[#0F121E]/80 backdrop-blur-xl flex flex-col relative z-40 shadow-2xl overflow-hidden"
          >
            <div className="h-14 flex items-center justify-between px-6 border-b border-white/5">
              <span className="font-medium text-slate-200 text-sm tracking-wide">创作工坊</span>
              <button onClick={() => setIsRightOpen(false)} className="text-slate-500 hover:text-white transition-colors">
                <PanelRightClose className="w-4 h-4" />
              </button>
            </div>
            
            <div className="flex-1 h-full overflow-hidden relative">
              <AnimatePresence mode="wait">
                {!activeStudioFeature ? (
                  <motion.div
                    key="home"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={springTransition}
                    className="h-full overflow-y-auto p-4 custom-scrollbar"
                  >
                    {/* 1. Magic Bento Grid */}
                    <MagicBento onCardClick={handleMagicBentoClick} />
                    
                    {/* 2. Artifact History List */}
                    <div className="mt-6 border-t border-white/5 pt-6">
                      <ArtifactHistoryList 
                        items={artifactHistory} 
                        onSelect={handleHistorySelect}
                        onDelete={handleDeleteArtifact}
                      />
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="detail"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={springTransition}
                    className="h-full"
                  >
                    <StudioDetail 
                      activeFeature={activeStudioFeature}
                      onBack={handleBackFromDetail}
                      initialData={viewingArtifact?.content}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      
      </main>
      
      </div>
      {/* End Content Layer */}
    </div>
  );
};

export default Workspace;
