import { useState, useMemo, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Workspace from './pages/Workspace';
import { Book, Plus, MoreHorizontal, Clock, Edit2, Trash2, Tag, ChevronLeft } from 'lucide-react';
import { useStore } from './lib/store';
import GradientText from './components/ui/GradientText/GradientText';
import ColorBends from './components/ui/ColorBends/ColorBends';
import { DEFAULT_CATEGORY_CONFIG, type CategoryType } from './types';
import { getCategoryConfig } from './lib/categoryUtils';

// Helper function to format date
function formatDate(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (seconds < 60) return 'Just now';
  if (minutes < 60) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
  if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  if (days < 7) return `${days} day${days > 1 ? 's' : ''} ago`;
  
  return new Date(timestamp).toLocaleDateString('zh-CN', { 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric' 
  });
}

function App() {
  // Zustand Store
  const { 
    notebooks, 
    renameNotebook,
    deleteNotebook,
    updateNotebookCategory,
    setActiveNotebook, 
    activeNotebookId,
    createNotebook
  } = useStore();

  // Context Menu State
  const [editingNotebookId, setEditingNotebookId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [menuView, setMenuView] = useState<'main' | 'category-select'>('main');
  const [newCategoryInput, setNewCategoryInput] = useState("");

  // Find active notebook
  const activeNotebook = useMemo(() => {
    if (!activeNotebookId) return null;
    return notebooks.find(nb => nb.id === activeNotebookId) || null;
  }, [notebooks, activeNotebookId]);

  // Handle invalid activeNotebookId (notebook was deleted)
  useEffect(() => {
    if (activeNotebookId && !activeNotebook) {
      setActiveNotebook(null);
    }
  }, [activeNotebookId, activeNotebook, setActiveNotebook]);


  // Rename Handler
  const handleRename = (id: string, newTitle: string) => {
    if (newTitle.trim()) {
      renameNotebook(id, newTitle.trim());
    }
    setEditingNotebookId(null);
    setEditingTitle("");
  };

  // Delete Handler
  const handleDelete = (id: string, title: string) => {
    if (window.confirm(`确定要删除笔记本 "${title}" 吗？此操作无法撤销。`)) {
      deleteNotebook(id);
    }
  };

  // Quick Create Handler
  const handleQuickCreate = () => {
    // 1. Default Category
    const defaultCategory: CategoryType = 'Research';
    
    // 2. Generate Default Name based on count
    // E.g., if there are 2 notebooks, name the new one "未命名笔记本 3"
    const nextIndex = notebooks.length + 1;
    const defaultTitle = `未命名笔记本 ${nextIndex}`;
    
    // 3. Create & Enter
    // (createNotebook automatically sets activeNotebookId, triggering the view switch)
    createNotebook(defaultTitle, defaultCategory);
  };

  // Close all menus when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      // Check if click is outside any menu
      if (!target.closest('[data-menu-container]')) {
        setActiveMenuId(null);
        setMenuView('main');
        setNewCategoryInput("");
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  // --- View 1: The Dashboard (Project List) ---
  if (!activeNotebookId) {
    return (
      <div className="min-h-screen w-full bg-[#0B0F19] text-slate-200 p-8 flex flex-col items-center relative overflow-hidden">
        
        {/* ColorBends Background Layer - Only visible on Dashboard */}
        <div className="fixed inset-0 z-0 pointer-events-none opacity-50">
          <ColorBends
            colors={["#0B0F19", "#818cf8", "#c084fc"]}
            rotation={30}
            speed={0.1}
            scale={1.5}
            noise={0.1}
            transparent={true}
          />
        </div>
        
        {/* Ambient Background */}
        <div className="absolute top-0 left-0 w-full h-[500px] bg-purple-900/20 blur-[120px] pointer-events-none z-[1]"></div>

        <div className="w-full max-w-6xl relative z-10">
          {/* Dashboard Header */}
          <div className="flex items-center justify-between mb-16 mt-8">
            <div className="flex flex-col gap-1">
               <h1 className="text-4xl font-bold tracking-tight">
                 <GradientText>
                 灵犀空间
                 </GradientText>
               </h1>
               <p className="text-slate-500 text-sm">你的智能第二大脑</p>
            </div>
            
            <div className="flex items-center gap-4">
               <div className="flex items-center gap-3 px-4 py-2 rounded-full bg-white/5 border border-white/10">
                  <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></div>
                  <span className="text-xs text-slate-400">系统正常运行中</span>
               </div>
               <button className="w-10 h-10 rounded-full bg-gradient-to-tr from-purple-500 to-blue-500 shadow-lg border border-white/10"></button>
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-3">
               <h2 className="text-xl font-bold text-white">近期笔记本</h2>
               <span className="px-2 py-0.5 rounded-md bg-white/10 text-xs text-slate-400">{notebooks.length}</span>
            </div>
            
            <button 
              onClick={handleQuickCreate}
              className="px-5 py-2.5 rounded-full bg-white !text-black font-bold text-sm flex items-center gap-2 hover:bg-slate-100 hover:scale-105 hover:shadow-lg hover:shadow-white/10 transition-all duration-300 pointer-events-auto relative z-50 [&_*]:!text-black"
              style={{ color: '#000000' }}
            >
              <Plus className="w-4 h-4 !text-black" style={{ color: '#000000' }} />
              <span style={{ color: '#000000' }}>新建笔记本</span>
            </button>
          </div>

          {/* Project Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <AnimatePresence>
            {[...notebooks]
              .sort((a, b) => b.updatedAt - a.updatedAt) // 按 updatedAt 降序排序
              .map((notebook) => {
              const lastActive = formatDate(notebook.updatedAt);
              const isEditing = editingNotebookId === notebook.id;
              
              return (
                <motion.div 
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  key={notebook.id}
                  onClick={() => !isEditing && setActiveNotebook(notebook.id)}
                  className="group relative h-52 rounded-[2rem] bg-[#151925] border border-white/5 p-6 flex flex-col justify-between text-left hover:border-purple-500/30 hover:bg-[#1A1D2B] transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl hover:shadow-purple-900/10 cursor-pointer"
                >
                  {/* Hover Gradient */}
                  <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-blue-500/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

                  {/* === UPPER SECTION: Icon & Title === */}
                  <div className="w-full z-10 flex flex-col items-start">
                    {/* Row 1: Icon & Menu */}
                    <div className="w-full flex justify-between items-start mb-3">
                      {/* Icon */}
                      <div className={`p-3 rounded-2xl ${DEFAULT_CATEGORY_CONFIG[notebook.category]?.color || 'bg-slate-800 text-slate-400'} bg-opacity-20 backdrop-blur-md`}>
                        <Book className="w-6 h-6" />
                      </div>

                      {/* Context Menu (Keep existing logic) */}
                      <div className="relative" data-menu-container>
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            if (activeMenuId === notebook.id) {
                              setActiveMenuId(null);
                              setMenuView('main');
                            } else {
                              setActiveMenuId(notebook.id);
                              setMenuView('main');
                            }
                          }}
                          className="text-slate-600 hover:text-white transition-colors p-1 rounded-md hover:bg-white/10"
                        >
                          <MoreHorizontal className="w-5 h-5" />
                        </button>
                        
                        {/* Context Menu Dropdown Body */}
                        {activeMenuId === notebook.id && (
                          <div 
                            className="absolute right-0 top-8 w-48 bg-[#1A1D26] border border-white/10 rounded-lg shadow-xl z-50 overflow-hidden"
                            onClick={(e) => e.stopPropagation()}
                            data-menu-container
                          >
                            <AnimatePresence mode="wait">
                              {menuView === 'main' ? (
                                <motion.div
                                  key="main"
                                  initial={{ opacity: 0, x: -10 }}
                                  animate={{ opacity: 1, x: 0 }}
                                  exit={{ opacity: 0, x: 10 }}
                                  transition={{ duration: 0.2 }}
                                >
                                  <button
                                    onClick={() => {
                                      setEditingNotebookId(notebook.id);
                                      setEditingTitle(notebook.title);
                                      setActiveMenuId(null);
                                      setMenuView('main');
                                    }}
                                    className="w-full px-4 py-2 text-left text-sm text-slate-300 hover:bg-white/10 flex items-center gap-2"
                                  >
                                    <Edit2 className="w-4 h-4" />
                                    重命名
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setMenuView('category-select');
                                    }}
                                    className="w-full px-4 py-2 text-left text-sm text-slate-300 hover:bg-white/10 flex items-center gap-2 justify-between"
                                  >
                                    <div className="flex items-center gap-2">
                                      <Tag className="w-4 h-4" />
                                      更改分类
                                    </div>
                                    <span className="text-xs">›</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      handleDelete(notebook.id, notebook.title);
                                      setActiveMenuId(null);
                                      setMenuView('main');
                                    }}
                                    className="w-full px-4 py-2 text-left text-sm text-red-400 hover:bg-red-500/10 flex items-center gap-2"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                    删除
                                  </button>
                                </motion.div>
                              ) : (
                                <motion.div
                                  key="category-select"
                                  initial={{ opacity: 0, x: 10 }}
                                  animate={{ opacity: 1, x: 0 }}
                                  exit={{ opacity: 0, x: -10 }}
                                  transition={{ duration: 0.2 }}
                                >
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setMenuView('main');
                                    }}
                                    className="w-full px-4 py-2 text-left text-sm text-slate-300 hover:bg-white/10 flex items-center gap-2 border-b border-white/10"
                                  >
                                    <ChevronLeft className="w-4 h-4" />
                                    返回
                                  </button>
                                  {Object.entries(DEFAULT_CATEGORY_CONFIG).map(([key, config]) => {
                                    const colorMap: Record<string, string> = { 'blue': '#60a5fa', 'purple': '#a78bfa', 'emerald': '#34d399', 'amber': '#fbbf24' };
                                    const bgColorClass = config.color.split(' ').find(cls => cls.startsWith('bg-')) || 'bg-blue-500';
                                    const colorName = bgColorClass.replace('bg-', '').split('/')[0].split('-')[0];
                                    const dotColor = colorMap[colorName] || '#60a5fa';
                                    
                                    return (
                                      <button
                                        key={key}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          updateNotebookCategory(notebook.id, key);
                                          setActiveMenuId(null);
                                          setMenuView('main');
                                          setNewCategoryInput("");
                                        }}
                                        className="w-full px-4 py-2 text-left text-sm text-slate-300 hover:bg-white/10 flex items-center gap-2"
                                      >
                                        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: dotColor }}></div>
                                        {config.label}
                                      </button>
                                    );
                                  })}
                                  <div className="h-px bg-white/10 my-1"></div>
                                  <div className="px-4 py-2">
                                    <input
                                      type="text"
                                      value={newCategoryInput}
                                      onChange={(e) => { e.stopPropagation(); setNewCategoryInput(e.target.value); }}
                                      onKeyDown={(e) => {
                                        e.stopPropagation();
                                        if (e.key === 'Enter' && newCategoryInput.trim()) {
                                          updateNotebookCategory(notebook.id, newCategoryInput.trim());
                                          setNewCategoryInput("");
                                          setActiveMenuId(null);
                                          setMenuView('main');
                                        } else if (e.key === 'Escape') {
                                          setNewCategoryInput("");
                                          setMenuView('main');
                                        }
                                      }}
                                      onClick={(e) => e.stopPropagation()}
                                      onFocus={(e) => e.stopPropagation()}
                                      placeholder="[+] 新建分类..."
                                      className="w-full px-2 py-1 text-xs bg-white !text-black !placeholder-slate-500 border border-white/10 rounded-md focus:outline-none focus:border-purple-500/50"
                                      autoFocus
                                    />
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        )}
                      </div>
                    </div>
                    
                    {/* Row 2: Title (FIXED ALIGNMENT) */}
                    <div className="w-full text-left">
                      {isEditing ? (
                        <div onClick={e => e.stopPropagation()}>
                          <input
                            type="text"
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            onBlur={() => handleRename(notebook.id, editingTitle)}
                            onKeyDown={(e) => { if (e.key === 'Enter') handleRename(notebook.id, editingTitle); else if (e.key === 'Escape') { setEditingNotebookId(null); setEditingTitle(""); } }}
                            autoFocus
                            className="w-full font-bold text-xl bg-transparent border-b-2 border-purple-500/50 text-white outline-none pb-1"
                          />
                        </div>
                      ) : (
                        <h3 className="font-bold text-xl line-clamp-2 leading-snug text-left w-full">
                          {/* KEY FIX: Added !m-0 !justify-start to override GradientText default centering */}
                          <GradientText 
                            colors={["#818cf8", "#c084fc", "#38bdf8", "#818cf8"]} 
                            animationSpeed={5}
                            className="!m-0 !justify-start text-left" 
                          >
                            {notebook.title}
                          </GradientText>
                        </h3>
                      )}
                    </div>
                  </div>

                  {/* === LOWER SECTION: Meta Info === */}
                  <div className="flex items-center justify-between mt-auto pt-4 border-t border-white/5 w-full">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Clock className="w-3.5 h-3.5" />
                      {lastActive}
                    </div>
                    <span className={`text-[10px] font-medium px-2 py-1 rounded-md border ${getCategoryConfig(notebook.category).color}`}>
                      {getCategoryConfig(notebook.category).label}
                    </span>
                  </div>
                </motion.div>
              );
            })}
            </AnimatePresence>
          </div>
        </div>


      </div>
    );
  }

  // --- View 2: The Workspace (Active Project) ---
  if (!activeNotebook) {
    // If activeNotebookId exists but notebook not found, useEffect will handle reset
    // For now, show dashboard
    return (
      <div className="min-h-screen w-full bg-[#0B0F19] text-slate-200 p-8 flex flex-col items-center relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-[500px] bg-purple-900/20 blur-[120px] pointer-events-none"></div>
        <div className="w-full max-w-6xl relative z-10 flex items-center justify-center min-h-screen">
          <p className="text-slate-400">加载中...</p>
        </div>
      </div>
    );
  }

  return (
    <Workspace 
      projectTitle={activeNotebook.title} 
      onBack={() => setActiveNotebook(null)} 
    />
  );
}

export default App;
