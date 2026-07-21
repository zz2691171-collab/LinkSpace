import React from 'react';

import { 

  Zap, BrainCircuit, MessageSquare, CheckCircle2, FileText, Image, 

  Trash2, ChevronRight 

} from 'lucide-react';

import { ArtifactItem } from '../../../types'; 



interface ArtifactHistoryListProps {

  items: ArtifactItem[];

  onSelect: (item: ArtifactItem) => void;

  onDelete: (e: React.MouseEvent, id: string) => void;

}



// Configuration for all 6 types

const TYPE_CONFIG: Record<string, { icon: any; label: string; color: string; bgColor: string }> = {

  flashcards: { icon: Zap, label: '闪念卡', color: 'text-amber-400', bgColor: 'bg-amber-400/10' },

  mindmap: { icon: BrainCircuit, label: '思维导图', color: 'text-purple-400', bgColor: 'bg-purple-400/10' },

  debate: { icon: MessageSquare, label: '多维辩论', color: 'text-blue-400', bgColor: 'bg-blue-400/10' },

  quiz: { icon: CheckCircle2, label: '智能测验', color: 'text-orange-400', bgColor: 'bg-orange-400/10' },

  summary: { icon: FileText, label: '全篇摘要', color: 'text-emerald-400', bgColor: 'bg-emerald-400/10' },

  poster: { icon: Image, label: '金句海报', color: 'text-pink-400', bgColor: 'bg-pink-400/10' },

};



// Simple date formatter (replaces date-fns)

const formatDate = (timestamp: number): string => {

  const date = new Date(timestamp);

  const month = String(date.getMonth() + 1).padStart(2, '0');

  const day = String(date.getDate()).padStart(2, '0');

  const hours = String(date.getHours()).padStart(2, '0');

  const minutes = String(date.getMinutes()).padStart(2, '0');

  return `${month}-${day} ${hours}:${minutes}`;

};



const ArtifactHistoryList: React.FC<ArtifactHistoryListProps> = ({ items, onSelect, onDelete }) => {

  // If no items, don't render anything (keep UI clean)

  if (!items || items.length === 0) return null;



  // Sort by newest first

  const sortedItems = [...items].sort((a, b) => b.createdAt - a.createdAt);



  return (

    <div className="w-full mt-8 px-1 animate-in slide-in-from-bottom-5 duration-500">

      <div className="flex items-center justify-between mb-4 px-1">

        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">

          <span className="w-1.5 h-1.5 rounded-full bg-slate-600"></span>

          已生成内容 ({items.length})

        </h3>

      </div>

      

      <div className="flex flex-col gap-2.5">

        {sortedItems.map((item) => {

          // Fallback to summary if type is unknown

          const config = TYPE_CONFIG[item.type] || TYPE_CONFIG.summary;

          const Icon = config.icon;

          

          return (

            <div 

              key={item.id}

              onClick={() => onSelect(item)}

              className="group relative flex items-center gap-4 p-3 rounded-xl bg-[#1A1D26] border border-white/5 hover:border-white/10 hover:bg-[#20242E] transition-all cursor-pointer overflow-hidden"

            >

              {/* Left Highlight Bar (Hover) */}

              <div className={`absolute left-0 top-0 bottom-0 w-1 ${config.color.replace('text-', 'bg-')} opacity-0 group-hover:opacity-100 transition-opacity`} />



              {/* Type Icon Box */}

              <div className={`w-10 h-10 rounded-lg flex items-center justify-center border border-white/5 ${config.bgColor} ${config.color} shrink-0`}>

                <Icon className="w-5 h-5" />

              </div>



              {/* Info Area */}

              <div className="flex-1 min-w-0 flex flex-col gap-0.5">

                <h4 className="text-slate-200 font-medium text-sm truncate pr-8 group-hover:text-white transition-colors">

                  {item.title}

                </h4>

                <div className="flex items-center gap-2">

                  <span className={`text-[10px] px-1.5 py-0.5 rounded border border-white/5 bg-black/20 ${config.color} opacity-80`}>

                    {config.label}

                  </span>

                  <span className="text-[10px] text-slate-500 font-mono">

                    {formatDate(item.createdAt)}

                  </span>

                </div>

              </div>



              {/* Action Buttons */}

              <div className="flex items-center gap-1 z-10">

                 {/* Delete Button (Visible on Hover) */}

                 <button 

                  onClick={(e) => {

                    e.stopPropagation(); // Stop card click

                    onDelete(e, item.id);

                  }}

                  className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all transform translate-x-2 group-hover:translate-x-0"

                  title="删除记录"

                >

                  <Trash2 className="w-4 h-4" />

                </button>

                

                {/* Arrow (Visible default, hides on hover) */}

                <ChevronRight className="w-4 h-4 text-slate-600 group-hover:opacity-0 transition-opacity absolute right-4" />

              </div>

            </div>

          );

        })}

      </div>

    </div>

  );

};



export default ArtifactHistoryList;

















