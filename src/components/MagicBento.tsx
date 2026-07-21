import React, { useRef, useEffect, useCallback } from 'react';
import { gsap } from 'gsap';
import { 
  Network,       // Mind Map
  Zap,           // Flashcards
  Scale,         // Debate
  BrainCircuit,  // Quiz
  FileText,      // Summary
  Image as ImageIcon, // Poster
  ArrowUpRight   // "Go" indicator
} from 'lucide-react';
import './MagicBento.css';

// --- Types ---
interface BentoProps {
  onCardClick?: (featureId: string) => void;
}

// --- Config & Data ---
const cardData = [
  { 
    id: 'mindmap',
    color: '#6366f1', 
    title: '思维导图', 
    description: '可视化知识结构', 
    icon: Network 
  },   
  { 
    id: 'flashcards',
    color: '#f59e0b', 
    title: '闪念卡片', 
    description: '抽认卡学习模式', 
    icon: Zap 
  }, 
  { 
    id: 'debate',
    color: '#f43f5e', 
    title: '多维辩论', 
    description: '正反观点对抗', 
    icon: Scale 
  },     
  { 
    id: 'quiz',
    color: '#10b981', 
    title: '智能测验', 
    description: '自测掌握程度', 
    icon: BrainCircuit 
  },       
  { 
    id: 'summary',
    color: '#06b6d4', 
    title: '全篇摘要', 
    description: '快速获取文档精华', 
    icon: FileText 
  }, 
  { 
    id: 'poster',
    color: '#a855f7', 
    title: '金句海报', 
    description: '生成社交分享图片', 
    icon: ImageIcon 
  }
];

// --- Particle Component ---
const ParticleCard: React.FC<any> = ({
  children,
  className = '',
  color = '#ffffff',
  onClick
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const iconRef = useRef<HTMLDivElement>(null); // Ref for icon animation
  const isHoveredRef = useRef(false);

  const spawnParticle = useCallback(() => {
    if (!cardRef.current || !isHoveredRef.current) return;

    const { width, height } = cardRef.current.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'particle';
    
    const size = Math.random() * 4 + 2;
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.background = '#ffffff';
    el.style.boxShadow = `0 0 ${size * 3}px ${color}, 0 0 ${size}px ${color}`;
    
    const startX = Math.random() * width;
    const startY = height + 10; 

    el.style.left = `${startX}px`;
    el.style.top = `${startY}px`;
    
    cardRef.current.appendChild(el);

    const duration = Math.random() * 1.5 + 1;
    
    gsap.to(el, {
      y: -height - 50,
      x: (Math.random() - 0.5) * 60,
      opacity: 0,
      scale: 0,
      duration: duration,
      ease: 'power1.out',
      onComplete: () => el.remove()
    });

  }, [color]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isHoveredRef.current) {
      interval = setInterval(spawnParticle, 80);
    }
    return () => clearInterval(interval);
  }, [spawnParticle]); 

  const handleMouseEnter = () => {
    isHoveredRef.current = true;
    for(let i=0; i<5; i++) spawnParticle();
    
    if(cardRef.current) {
       // Enhance Glow
       gsap.to(cardRef.current.querySelector('.ambient-glow'), { opacity: 0.6, scale: 1.2, duration: 0.4 });
       gsap.to(cardRef.current, { borderColor: color, duration: 0.3 });
       
       // Icon Animation: Rotate slightly and Scale
       if (iconRef.current) {
         gsap.to(iconRef.current, { rotate: -10, scale: 1.1, duration: 0.4, ease: 'back.out(1.7)' });
       }
    }
  };

  const handleMouseLeave = () => {
    isHoveredRef.current = false;
    if(cardRef.current) {
       gsap.to(cardRef.current.querySelector('.ambient-glow'), { opacity: 0.2, scale: 1, duration: 0.5 });
       gsap.to(cardRef.current, { borderColor: `${color}40`, duration: 0.5 });
       
       const overlay = cardRef.current.querySelector('.spotlight-overlay') as HTMLElement;
       if(overlay) overlay.style.opacity = '0';

       // Reset Icon
       if (iconRef.current) {
         gsap.to(iconRef.current, { rotate: 0, scale: 1, duration: 0.4 });
       }
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    cardRef.current.style.setProperty('--mouse-x', `${x}px`);
    cardRef.current.style.setProperty('--mouse-y', `${y}px`);
  };

  return (
    <div
      ref={cardRef}
      className={`magic-bento-card ${className}`}
      style={{ 
        background: `linear-gradient(160deg, ${color}20 0%, #0a0a0a 100%)`,
        border: `1px solid ${color}40`,
        boxShadow: `0 4px 20px -5px ${color}15`
      }} 
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onMouseMove={handleMouseMove}
      onClick={onClick}
    >
      <div 
        className="ambient-glow"
        style={{
          position: 'absolute',
          top: '-20%',
          right: '-20%',
          width: '300px',
          height: '300px',
          background: `radial-gradient(circle, ${color} 0%, transparent 70%)`,
          opacity: 0.2,
          filter: 'blur(50px)',
          pointerEvents: 'none',
          zIndex: 0,
          mixBlendMode: 'screen'
        }}
      />
      <div className="spotlight-overlay" />
      {children(iconRef)} 
    </div>
  );
};

const MagicBento: React.FC<BentoProps> = ({ onCardClick }) => {
  return (
    <div className="bento-section">
      {cardData.map((card, index) => (
        <ParticleCard 
          key={index} 
          color={card.color}
          onClick={() => onCardClick && onCardClick(card.id)}
        >
          {(iconRef: React.RefObject<HTMLDivElement>) => (
            <>
              <div className="magic-bento-card__header">
                {/* Dynamic Icon Container */}
                <div 
                  ref={iconRef}
                  className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4 backdrop-blur-md border border-white/10"
                  style={{ 
                    background: `linear-gradient(135deg, ${card.color}, ${card.color}aa)`,
                    boxShadow: `0 8px 20px -4px ${card.color}80`
                  }}
                >
                  {/* Render the actual Lucide Icon */}
                  <card.icon className="w-6 h-6 text-white drop-shadow-md" strokeWidth={2.5} />
                </div>
                
                {/* Replaced English Text with Arrow Icon */}
                <div 
                  className="flex items-center justify-center w-8 h-8 rounded-full" 
                  style={{ 
                    backgroundColor: `${card.color}20`, 
                    border: `1px solid ${card.color}40`
                  }}
                >
                  <ArrowUpRight className="w-4 h-4 text-white/80" />
                </div>
              </div>
              
              <div className="magic-bento-card__content">
                <h2 className="magic-bento-card__title">{card.title}</h2>
                <p className="magic-bento-card__description">{card.description}</p>
              </div>
            </>
          )}
        </ParticleCard>
      ))}
    </div>
  );
};

export default MagicBento;
