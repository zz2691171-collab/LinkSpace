import React from 'react';
import { Handle, Position, NodeProps } from 'reactflow';
import { Plus, Minus } from 'lucide-react';

interface MindMapNodeData {
  label: string;
  depth?: number; // 节点深度（0 为根节点）
  isExpanded?: boolean;
  onToggle?: () => void;
  hasChildren?: boolean;
  isRoot?: boolean;
}

const MindMapNode: React.FC<NodeProps<MindMapNodeData>> = ({ data, selected }) => {
  const hasChildren = data.hasChildren ?? false;
  const isExpanded = data.isExpanded ?? true;
  const isRoot = data.isRoot ?? false;
  const depth = data.depth ?? 0;

  // 根据 depth 区分样式
  // Level 0 (根节点)：bg-blue-600, border-blue-400, 白字
  // Level > 0 (子节点)：bg-slate-800, border-slate-600, 灰字
  const isLevel0 = depth === 0;

  return (
    <div className="relative">
      {/* Target Handle (Left) */}
      <Handle
        type="target"
        position={Position.Left}
        className="!bg-slate-500 !w-1 !h-4"
      />

      {/* Node Content - 根据 depth 区分样式，固定宽度，强制 truncate */}
      <div
        className={`
          w-[160px] px-2 py-2 rounded-lg shadow-md border transition-all duration-300
          flex items-center justify-center relative
          ${isLevel0 
            ? 'bg-blue-600 border-blue-400 text-white font-bold text-sm shadow-lg shadow-blue-500/30' 
            : 'bg-slate-800 border-slate-600 text-slate-200 text-xs'
          }
          ${selected 
            ? isLevel0 
              ? 'ring-2 ring-blue-400 ring-offset-2 ring-offset-[#0B0F19]' 
              : 'ring-2 ring-purple-400/50 ring-offset-2 ring-offset-[#0B0F19] border-purple-500/50'
            : ''
          }
          hover:shadow-lg hover:scale-105
        `}
        style={{
          boxShadow: isLevel0 
            ? '0 4px 12px rgba(37, 99, 235, 0.3)' 
            : '0 2px 8px rgba(0, 0, 0, 0.2)',
        }}
      >
        {/* 文字内容：强制单行省略，防止撑开布局 */}
        <span className="truncate w-full text-center" title={data.label}>
          {data.label}
        </span>
        
        {/* 折叠/展开标记 - 仅当有子节点时显示，在节点右侧边缘 */}
        {hasChildren && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              data.onToggle?.();
            }}
            className={`
              flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center
              transition-all duration-200 cursor-pointer
              ${isLevel0 
                ? 'bg-white/20 hover:bg-white/30 text-white' 
                : 'bg-slate-700/50 hover:bg-slate-600/50 text-slate-400 hover:text-slate-200'
              }
            `}
            title={isExpanded ? '折叠子节点' : '展开子节点'}
            aria-label={isExpanded ? '折叠' : '展开'}
          >
            {isExpanded ? (
              <Minus className="w-3 h-3" />
            ) : (
              <Plus className="w-3 h-3" />
            )}
          </button>
        )}
      </div>

      {/* Source Handle (Right) */}
      <Handle
        type="source"
        position={Position.Right}
        className="!bg-slate-500 !w-1 !h-4"
      />
    </div>
  );
};

export default MindMapNode;














