import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { Book, MoreHorizontal, Edit2, Trash2, Clock } from 'lucide-react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useStore } from '../lib/store';
import { DEFAULT_CATEGORY_CONFIG } from '../types';
import { KnowledgeGraph } from '../components/features/KnowledgeGraph';

/**
 * 灵犀档案 (Dashboard) 页面
 * 显示所有笔记本列表，提供新建功能
 */
export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { notebooks, createNotebook, renameNotebook, deleteNotebook } = useStore();
  const [newNotebookTitle, setNewNotebookTitle] = useState('');
  const [editingNotebookId, setEditingNotebookId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const handleCreateNotebook = () => {
    if (!newNotebookTitle.trim()) {
      alert('请输入笔记本名称');
      return;
    }

    createNotebook(newNotebookTitle.trim(), 'Work');
    setNewNotebookTitle('');

    // 创建后，createNotebook 会自动设置 activeNotebookId
    // 使用 setTimeout 确保 store 已更新
    setTimeout(() => {
      const currentActiveId = useStore.getState().activeNotebookId;
      if (currentActiveId) {
        navigate(`/workspace/${currentActiveId}`);
      }
    }, 50);
  };

  const handleOpenNotebook = (id: string) => {
    navigate(`/workspace/${id}`);
  };

  const startRename = (notebook: { id: string; title: string }) => {
    setEditingNotebookId(notebook.id);
    setEditingTitle(notebook.title);
  };

  const handleRename = (id: string) => {
    if (editingTitle.trim()) {
      renameNotebook(id, editingTitle.trim());
    }
    setEditingNotebookId(null);
    setEditingTitle('');
  };

  const handleDelete = (id: string) => {
    if (confirm('确定要删除这个笔记本吗？此操作无法撤销。')) {
      deleteNotebook(id);
    }
  };

  // Sort notebooks by updatedAt (newest first)
  const sortedNotebooks = [...notebooks].sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <div className="flex-1 w-full flex flex-col">
      {/* 主内容区 */}
      <main className="flex-1 overflow-y-auto p-8">
        <div className="max-w-4xl mx-auto">
          <div className="mb-8">
            <h2 className="text-3xl font-bold text-slate-200 mb-2">灵犀档案</h2>
            <p className="text-slate-400">管理您的知识库和笔记本</p>
          </div>

          {/* 知识星系可视化 */}
          {notebooks.length > 0 && (
            <div className="mb-8">
              <h3 className="text-lg font-semibold text-slate-200 mb-4">知识星系</h3>
              <KnowledgeGraph />
            </div>
          )}

          {/* 新建笔记本区域 */}
          <div className="bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-3xl shadow-2xl p-6 mb-8">
            <h3 className="text-lg font-semibold text-slate-200 mb-4">新建笔记本</h3>
            <div className="flex gap-3">
              <input
                type="text"
                value={newNotebookTitle}
                onChange={(e) => setNewNotebookTitle(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === 'Enter') {
                    handleCreateNotebook();
                  }
                }}
                placeholder="输入笔记本名称..."
                className="flex-1 px-4 py-2 bg-slate-800/60 border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent text-slate-200 placeholder-slate-500"
              />
              <button
                onClick={handleCreateNotebook}
                className="px-6 py-2 bg-gradient-to-r from-violet-600 to-indigo-600 text-white rounded-lg hover:from-violet-700 hover:to-indigo-700 transition-colors font-medium"
              >
                创建
              </button>
            </div>
          </div>

          {/* 笔记本列表 */}
          <div>
            <h3 className="text-lg font-semibold text-slate-200 mb-4">我的笔记本</h3>
            {notebooks.length === 0 ? (
              <div className="bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-3xl shadow-2xl p-12 text-center">
                <p className="text-slate-300 mb-4">还没有笔记本</p>
                <p className="text-sm text-slate-500">创建您的第一个笔记本开始使用</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <AnimatePresence>
                  {sortedNotebooks.map((notebook) => {
                    const isEditing = editingNotebookId === notebook.id;
                    return (
                      <motion.div
                        key={notebook.id}
                        layoutId={notebook.id}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        whileHover={{ y: -5, transition: { duration: 0.2 } }}
                        onClick={() => !isEditing && handleOpenNotebook(notebook.id)}
                        className="group relative aspect-[4/3] bg-[#1A1D26] border border-white/5 rounded-3xl p-6 cursor-pointer overflow-hidden hover:border-purple-500/30 hover:shadow-2xl hover:shadow-purple-900/20 transition-all duration-300 flex flex-col justify-between text-left"
                      >
                        {/* Hover Gradient */}
                        <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-blue-500/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

                        {/* === UPPER SECTION: Icon & Title === */}
                        <div className="w-full z-10">
                          {/* Icon & Menu Row */}
                          <div className="flex justify-between items-start mb-4">
                            {/* Icon Box */}
                            <div className={`p-3 rounded-2xl ${DEFAULT_CATEGORY_CONFIG[notebook.category]?.color || 'bg-slate-800 text-slate-400'} bg-opacity-20 backdrop-blur-md`}>
                              <Book className="w-6 h-6" />
                            </div>
                            
                            {/* Menu */}
                            <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                              <DropdownMenu.Root>
                                <DropdownMenu.Trigger asChild onClick={(e) => e.stopPropagation()}>
                                  <button className="p-2 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition-colors">
                                    <MoreHorizontal className="w-5 h-5" />
                                  </button>
                                </DropdownMenu.Trigger>
                                <DropdownMenu.Portal>
                                  <DropdownMenu.Content align="end" className="w-48 bg-[#1E2230] border border-white/10 rounded-lg shadow-xl z-50 p-1">
                                    <DropdownMenu.Item 
                                      className="px-3 py-2 text-sm text-slate-200 hover:bg-white/10 rounded cursor-pointer flex items-center gap-2 outline-none"
                                      onSelect={(e) => { 
                                        e.preventDefault(); 
                                        startRename(notebook); 
                                      }}
                                    >
                                      <Edit2 className="w-4 h-4" /> 重命名
                                    </DropdownMenu.Item>
                                    <DropdownMenu.Separator className="h-px bg-white/10 my-1" />
                                    <DropdownMenu.Item 
                                      className="px-3 py-2 text-sm text-red-400 hover:bg-red-500/10 rounded cursor-pointer flex items-center gap-2 outline-none"
                                      onSelect={(e) => { 
                                        e.preventDefault(); 
                                        handleDelete(notebook.id); 
                                      }}
                                    >
                                      <Trash2 className="w-4 h-4" /> 删除
                                    </DropdownMenu.Item>
                                  </DropdownMenu.Content>
                                </DropdownMenu.Portal>
                              </DropdownMenu.Root>
                            </div>
                          </div>

                          {/* Title (Directly below icon) */}
                          <div>
                            {isEditing ? (
                              <div onClick={(e) => e.stopPropagation()}>
                                <input
                                  autoFocus
                                  value={editingTitle}
                                  onChange={(e) => setEditingTitle(e.target.value)}
                                  onBlur={() => handleRename(notebook.id)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleRename(notebook.id);
                                    else if (e.key === 'Escape') {
                                      setEditingNotebookId(null);
                                      setEditingTitle('');
                                    }
                                  }}
                                  className="w-full bg-transparent text-xl font-bold text-white border-b border-purple-500 focus:outline-none px-0 py-1"
                                />
                              </div>
                            ) : (
                              <h3 className="text-xl font-bold text-slate-100 line-clamp-3 leading-tight group-hover:text-purple-100 transition-colors text-left">
                                {notebook.title}
                              </h3>
                            )}
                          </div>
                        </div>

                        {/* === LOWER SECTION: Meta Info === */}
                        <div className="relative z-10 w-full flex items-center justify-between pt-4 border-t border-white/5 mt-auto">
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{formatDistanceToNow(notebook.updatedAt, { addSuffix: true, locale: zhCN })}</span>
                          </div>
                          
                          <span className={`text-[10px] px-2 py-1 rounded-full border border-white/5 bg-white/5 ${DEFAULT_CATEGORY_CONFIG[notebook.category]?.color?.split(' ')[1] || 'text-slate-400'}`}>
                            {DEFAULT_CATEGORY_CONFIG[notebook.category]?.label || notebook.category}
                          </span>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
