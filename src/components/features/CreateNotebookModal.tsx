import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { CATEGORY_CONFIG, type CategoryType } from '../../types';

interface CreateNotebookModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (title: string, category: CategoryType) => void;
}

export default function CreateNotebookModal({ isOpen, onClose, onCreate }: CreateNotebookModalProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<CategoryType>('Research');

  // If modal is not open, return null
  if (!isOpen) {
    return null;
  }

  const handleCreate = () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      console.warn('Cannot create notebook: title is empty');
      return;
    }
    
    onCreate(trimmedTitle, category);
    // Reset local state
    setTitle("");
    setCategory('Research');
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  const modalContent = (
    <>
      {/* Backdrop */}
      <div 
        onClick={handleBackdropClick}
        className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm"
      />
      
      {/* Content */}
      <div 
        onClick={(e) => e.stopPropagation()}
        className="fixed inset-0 z-[10000] flex items-center justify-center p-4 pointer-events-none"
      >
        <div className="w-full max-w-md bg-[#1A1D26] border border-white/10 p-8 rounded-2xl pointer-events-auto">
          {/* Header */}
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-2xl font-bold text-white">新建笔记本</h3>
            <button 
              onClick={onClose}
              className="p-2 rounded-full hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-6">
            {/* Title Input */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider ml-1">
                项目名称
              </label>
              <input 
                type="text" 
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCreate();
                  }
                }}
                placeholder="例如：深度学习笔记..." 
                className="w-full bg-black/40 border border-white/20 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-purple-500 pointer-events-auto"
              />
            </div>

            {/* Category Selection */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider ml-1">
                选择分类
              </label>
              <div className="grid grid-cols-2 gap-3">
                {(Object.keys(CATEGORY_CONFIG) as CategoryType[]).map(cat => {
                  const config = CATEGORY_CONFIG[cat];
                  const isSelected = category === cat;
                  return (
                    <button
                      key={cat}
                      onClick={() => setCategory(cat)}
                      className={`px-4 py-3 rounded-xl border text-sm font-medium flex items-center gap-2 transition-all ${
                        isSelected 
                          ? `${config.color} border-opacity-50 shadow-lg shadow-current/20` 
                          : 'bg-black/30 border-white/10 text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <div className={`w-2 h-2 rounded-full ${isSelected ? 'opacity-100' : 'opacity-50'}`} style={{
                        backgroundColor: isSelected 
                          ? cat === 'Research' ? '#3b82f6' 
                            : cat === 'Creative' ? '#a855f7'
                            : cat === 'Study' ? '#10b981'
                            : '#f59e0b'
                          : '#6b7280'
                      }}></div>
                      {config.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 mt-6">
              <button 
                onClick={onClose}
                className="flex-1 px-4 py-3 rounded-lg bg-black/30 border border-white/10 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
              >
                取消
              </button>
              <button 
                onClick={handleCreate}
                disabled={!title.trim()}
                className={`flex-1 px-4 py-3 rounded-lg font-bold transition-colors ${
                  title.trim() 
                    ? 'bg-white text-black hover:bg-gray-200 active:bg-gray-300' 
                    : 'bg-gray-400 text-gray-600 cursor-not-allowed opacity-50'
                }`}
              >
                创建
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );

  // Render to document.body using Portal
  return createPortal(modalContent, document.body);
}
