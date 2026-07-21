import React, { useMemo } from 'react';
import ReactFlow, { 
  Background, 
  Controls, 
  useNodesState, 
  useEdgesState,
  Node,
  Edge
} from 'reactflow';
import 'reactflow/dist/style.css';
import { useStore } from '../../lib/store';
import { Book } from 'lucide-react';

/**
 * 知识星系可视化组件
 * 将 notebooks 映射为节点，展示知识图谱
 */
export const KnowledgeGraph: React.FC = () => {
  const { notebooks } = useStore();

  // 网格布局配置：每行3个节点
  const COLUMNS = 3;
  const NODE_WIDTH = 200;
  const NODE_HEIGHT = 120;
  const HORIZONTAL_SPACING = 250;
  const VERTICAL_SPACING = 180;

  // 将 notebooks 转换为节点
  const initialNodes: Node[] = useMemo(() => {
    return notebooks.map((notebook, index) => {
      const row = Math.floor(index / COLUMNS);
      const col = index % COLUMNS;
      
      return {
        id: notebook.id,
        type: 'custom',
        position: {
          x: col * HORIZONTAL_SPACING,
          y: row * VERTICAL_SPACING,
        },
        data: {
          label: notebook.title,
          category: notebook.category,
        },
        style: {
          width: NODE_WIDTH,
          height: NODE_HEIGHT,
        },
      };
    });
  }, [notebooks]);

  // 创建一些示例连线（连接相邻的节点）
  const initialEdges: Edge[] = useMemo(() => {
    const edges: Edge[] = [];
    
    // 为每行创建水平连线
    for (let i = 0; i < notebooks.length; i++) {
      const row = Math.floor(i / COLUMNS);
      const col = i % COLUMNS;
      
      // 连接同一行的相邻节点
      if (col < COLUMNS - 1 && i + 1 < notebooks.length) {
        edges.push({
          id: `e-${notebooks[i].id}-${notebooks[i + 1].id}`,
          source: notebooks[i].id,
          target: notebooks[i + 1].id,
          type: 'smoothstep',
          animated: false,
          style: {
            stroke: 'rgba(139, 92, 246, 0.3)',
            strokeWidth: 1.5,
          },
        });
      }
      
      // 连接相邻行的节点（创建一些垂直连线）
      if (row > 0 && col < notebooks.length - COLUMNS) {
        const topIndex = i - COLUMNS;
        if (topIndex >= 0) {
          edges.push({
            id: `e-${notebooks[topIndex].id}-${notebooks[i].id}`,
            source: notebooks[topIndex].id,
            target: notebooks[i].id,
            type: 'smoothstep',
            animated: false,
            style: {
              stroke: 'rgba(99, 102, 241, 0.2)',
              strokeWidth: 1,
            },
          });
        }
      }
    }
    
    return edges;
  }, [notebooks, COLUMNS]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  // 当 notebooks 变化时更新节点
  React.useEffect(() => {
    setNodes(initialNodes);
    setEdges(initialEdges);
  }, [initialNodes, initialEdges, setNodes, setEdges]);

  // 自定义节点组件
  const CustomNode = ({ data, selected }: { data: any; selected?: boolean }) => {
    return (
      <div
        className={`bg-[#1e293b] border ${
          selected ? 'border-purple-500/50' : 'border-white/10'
        } rounded-xl p-4 shadow-lg backdrop-blur-sm transition-all duration-200 hover:border-purple-500/30 hover:shadow-xl hover:shadow-purple-900/20`}
        style={{
          width: NODE_WIDTH,
          height: NODE_HEIGHT,
        }}
      >
        <div className="flex flex-col h-full">
          <div className="flex items-start gap-2 mb-2">
            <div className="p-2 bg-purple-500/20 rounded-lg">
              <Book className="w-4 h-4 text-purple-300" />
            </div>
          </div>
          <div className="flex-1 overflow-hidden">
            <p className="text-white text-sm font-semibold line-clamp-3 leading-tight">
              {data.label}
            </p>
          </div>
        </div>
      </div>
    );
  };

  const nodeTypes = {
    custom: CustomNode,
  };

  if (notebooks.length === 0) {
    return null;
  }

  return (
    <div className="w-full h-[300px] bg-slate-900/40 backdrop-blur-xl border border-white/10 rounded-3xl shadow-2xl overflow-hidden">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{
          padding: 0.2,
          maxZoom: 1.5,
          minZoom: 0.5,
        }}
        defaultViewport={{ x: 0, y: 0, zoom: 0.8 }}
        proOptions={{ hideAttribution: true }}
        className="bg-transparent"
      >
        <Background 
          color="rgba(139, 92, 246, 0.1)" 
          gap={20} 
          size={1}
        />
        <Controls 
          className="bg-slate-800/80 border border-white/10 rounded-lg"
          showZoom={true}
          showFitView={true}
          showInteractive={false}
        />
      </ReactFlow>
    </div>
  );
};

