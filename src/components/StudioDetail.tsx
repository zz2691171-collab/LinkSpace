import React from 'react';
import { ChevronLeft, Network, Zap, Scale, BrainCircuit, FileText, Image as ImageIcon } from 'lucide-react';
import MindMap from './features/studio/MindMap';
import Flashcards from './features/studio/Flashcards';
import Debate from './features/studio/Debate';
import Quiz from './features/studio/Quiz';
import Summary from './features/studio/Summary';
import SharePoster from './features/studio/SharePoster';

const FEATURE_MAP: Record<string, { title: string, icon: any, color: string }> = {
  'mindmap': { title: '思维导图', icon: Network, color: '#6366f1' },
  'flashcards': { title: '闪念卡片', icon: Zap, color: '#f59e0b' },
  'debate': { title: '多维辩论', icon: Scale, color: '#f43f5e' },
  'quiz': { title: '智能测验', icon: BrainCircuit, color: '#10b981' },
  'summary': { title: '全篇摘要', icon: FileText, color: '#06b6d4' },
  'poster': { title: '金句海报', icon: ImageIcon, color: '#a855f7' },
};

interface StudioDetailProps {
  activeFeature: string | null;
  onBack: () => void;
  initialData?: any; // Receive history data
}

const StudioDetail: React.FC<StudioDetailProps> = ({ activeFeature, onBack, initialData }) => {
  if (!activeFeature) return null;
  const feature = FEATURE_MAP[activeFeature];
  if (!feature) return null;

  const Icon = feature.icon;

  // Render content based on feature type
  const renderContent = () => {
    switch (activeFeature) {
      case 'mindmap':
        return <MindMap initialData={initialData} />;
      case 'flashcards':
        return <Flashcards initialData={initialData} />;
      case 'debate':
        return <Debate initialData={initialData} />;
      case 'quiz':
        return <Quiz initialData={initialData} />;
      case 'summary':
        return <Summary initialData={initialData} />;
      case 'poster':
        return <SharePoster initialData={initialData} />;
      default:
        return (
          <div className="flex-1 p-6 flex items-center justify-center flex-col text-slate-500">
            <div className="w-24 h-24 rounded-full bg-white/5 flex items-center justify-center mb-4 animate-pulse">
              <Icon className="w-10 h-10 opacity-50" />
            </div>
            <p>Feature "{feature.title}" is under construction.</p>
          </div>
        );
    }
  };

  return (
    <div className="flex flex-col h-full w-full bg-[#0F121E]/50">
      {/* Header */}
      <div className="h-14 flex items-center px-4 border-b border-white/10 bg-white/5 backdrop-blur-md shrink-0 gap-3">
        <button 
          onClick={onBack}
          className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        
        <div className="flex items-center gap-2 text-white font-bold">
           <div className="p-1.5 rounded-md" style={{ backgroundColor: `${feature.color}20` }}>
             <Icon className="w-4 h-4" style={{ color: feature.color }} />
           </div>
           {feature.title}
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-hidden">
        {renderContent()}
      </div>
    </div>
  );
};

export default StudioDetail;

