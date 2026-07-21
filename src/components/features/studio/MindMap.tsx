import React, { useState, useEffect, useRef, useCallback } from 'react';
import ReactFlow, { 
  Background, Controls, MiniMap, useNodesState, useEdgesState, 
  Node, Edge, Position, NodeTypes, ReactFlowInstance
} from 'reactflow';
import 'reactflow/dist/style.css';
import dagre from 'dagre';
import { RefreshCw, Loader2 } from 'lucide-react';
import { useStore, getSelectedContent } from '../../../lib/store';
import { generateArtifact } from '../../../lib/llm';
import MindMapNode from './MindMapNode';
import type { MindMapTreeNode } from '../../../types';

interface MindMapProps {
  initialData?: { root: MindMapTreeNode };
}

// 注册自定义节点类型
const nodeTypes: NodeTypes = {
  mindmap: MindMapNode,
};

// --- 布局算法配置 ---
const nodeWidth = 160;  // 稍微减小宽度，强制内容精简
const nodeHeight = 40;  // 减小高度

/**
 * 树转图算法：将嵌套的树结构转换为扁平的 nodes 和 edges
 * @param root - 根节点
 * @param collapsedIds - 已折叠的节点 ID 集合
 * @param parentId - 父节点 ID（用于递归）
 * @param depth - 当前深度（从 0 开始）
 * @returns { nodes, edges, nodeIdMap } - 节点数组、边数组、节点ID映射表
 */
function flattenTree(
  root: MindMapTreeNode,
  collapsedIds: Set<string>,
  parentId: string | null = null,
  depth: number = 0
): { nodes: Node[]; edges: Edge[]; nodeIdMap: Map<MindMapTreeNode, string> } {
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const nodeIdMap = new Map<MindMapTreeNode, string>();
  let nodeCounter = 0;

  // 生成唯一 ID
  const generateId = (): string => {
    return `node-${nodeCounter++}`;
  };

  // 递归遍历树
  const traverse = (
    node: MindMapTreeNode,
    parentId: string | null,
    depth: number,
    parentHidden: boolean = false
  ) => {
    const nodeId = generateId();
    nodeIdMap.set(node, nodeId);

    const hasChildren = node.children && node.children.length > 0;
    const isCollapsed = collapsedIds.has(nodeId);
    const isHidden = parentHidden || (parentId !== null && collapsedIds.has(parentId));

    // 创建节点
    const reactFlowNode: Node = {
      id: nodeId,
      type: 'mindmap' as const,
      data: {
        label: node.label,
        depth,
        hasChildren: !!hasChildren,
        isRoot: depth === 0,
      },
      position: { x: 0, y: 0 }, // 初始位置，由 dagre 计算
    };

    // 如果父节点被折叠，当前节点标记为 hidden
    if (isHidden) {
      reactFlowNode.hidden = true;
    }

    nodes.push(reactFlowNode);

    // 如果有父节点，创建边
    if (parentId !== null) {
      const edgeId = `edge-${parentId}-${nodeId}`;
      const edge: Edge = {
        id: edgeId,
        source: parentId,
        target: nodeId,
        type: 'bezier' as const,
        animated: false,
        style: { 
          stroke: '#64748b', 
          strokeWidth: 2,
          opacity: 0.6,
        },
        hidden: isHidden, // 如果节点被隐藏，边也隐藏
      };
      edges.push(edge);
    }

    // 递归处理子节点（如果当前节点未折叠且未隐藏）
    if (hasChildren && !isCollapsed && !isHidden) {
      node.children!.forEach((child) => {
        traverse(child, nodeId, depth + 1, isHidden);
      });
    }
  };

  traverse(root, parentId, depth, false);

  return { nodes, edges, nodeIdMap };
}

/**
 * 自动布局函数（使用 Dagre，从左到右，紧凑布局）
 */
const getLayoutedElements = (nodes: Node[], edges: Edge[], direction = 'LR') => {
  const isHorizontal = direction === 'LR';
  
  // 过滤掉隐藏的节点和边
  const visibleNodes = nodes.filter(n => !n.hidden);
  const visibleEdges = edges.filter(e => !e.hidden);

  if (visibleNodes.length === 0) {
    return { nodes, edges };
  }

  // 每次重新创建 graph，避免状态污染
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));

  // 关键配置修改：使用 tight-tree 算法，减小间距
  dagreGraph.setGraph({ 
    rankdir: direction,
    ranker: 'tight-tree', // ✅ 关键：使用紧凑树算法，避免长蛇状
    nodesep: 30,          // 垂直间距 (节点之间) - 调小
    ranksep: 100,         // 水平间距 (层级之间) - 调小
    marginx: 20,
    marginy: 20,
  });

  visibleNodes.forEach((node) => {
    dagreGraph.setNode(node.id, { width: nodeWidth, height: nodeHeight });
  });

  visibleEdges.forEach((edge) => {
    dagreGraph.setEdge(edge.source, edge.target);
  });

  dagre.layout(dagreGraph);

  // 应用布局后的位置
  const layoutedNodes = nodes.map((node) => {
    if (node.hidden) {
      return node; // 隐藏节点保持原位置
    }

    const nodeWithPosition = dagreGraph.node(node.id);
    node.targetPosition = isHorizontal ? Position.Left : Position.Top;
    node.sourcePosition = isHorizontal ? Position.Right : Position.Bottom;

    // 将 dagre 的中心点转换为左上角锚点
    node.position = {
      x: nodeWithPosition.x - nodeWidth / 2,
      y: nodeWithPosition.y - nodeHeight / 2,
    };

    return node;
  });

  return { nodes: layoutedNodes, edges };
};

const MindMap: React.FC<MindMapProps> = ({ initialData }) => {
  const { activeNotebookId, addArtifactToHistory } = useStore();
  
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initializedRef = useRef(false);
  const reactFlowInstance = useRef<ReactFlowInstance | null>(null);
  
  // 折叠状态管理：存储已折叠的节点 ID Set
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  
  // 保存完整的原始树数据
  const [treeData, setTreeData] = useState<MindMapTreeNode | null>(null);

  /**
   * 处理节点点击：切换折叠/展开状态
   */
  const handleNodeClick = useCallback((nodeId: string) => {
    setCollapsedIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(nodeId)) {
        newSet.delete(nodeId); // 展开
      } else {
        newSet.add(nodeId); // 折叠
      }
      return newSet;
    });
  }, []);

  /**
   * 从树数据生成 React Flow 的 nodes 和 edges
   */
  const generateGraphFromTree = useCallback((root: MindMapTreeNode, collapsedSet: Set<string>) => {
    // 1. 树转图
    const { nodes: flatNodes, edges: flatEdges } = flattenTree(root, collapsedSet);
    
    // 2. 为节点添加交互数据
    const nodesWithInteraction = flatNodes.map(node => ({
      ...node,
      data: {
        ...node.data,
        onToggle: () => handleNodeClick(node.id),
        isExpanded: !collapsedSet.has(node.id),
      },
    }));

    // 3. 应用自动布局
    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
      nodesWithInteraction,
      flatEdges,
      'LR'
    );

    return { nodes: layoutedNodes, edges: layoutedEdges };
  }, [handleNodeClick]);

  // 1. 同步历史数据
  useEffect(() => {
    if (initialData?.root) {
      setTreeData(initialData.root);
      // 默认展开前 2 层（根节点和第一层子节点）
      const defaultCollapsed = new Set<string>();
      setCollapsedIds(defaultCollapsed);
      initializedRef.current = true;
    }
  }, [initialData]);

  // 2. 自动生成
  useEffect(() => {
    if (treeData || isLoading || initializedRef.current) return;
    if (!activeNotebookId) return;

    const generate = async () => {
      const context = getSelectedContent(useStore.getState());
      if (!context || context.trim().length === 0) {
        setError('请先在左侧勾选参考资料');
        return;
      }

      setIsLoading(true);
      setError(null);
      initializedRef.current = true;

      try {
        const result = await generateArtifact('mindmap', context);
        
        if (result && result.root) {
          setTreeData(result.root);
          // 默认展开前 2 层
          setCollapsedIds(new Set());
          
          addArtifactToHistory(activeNotebookId, {
            type: 'mindmap',
            title: `思维导图 - ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`,
            content: result 
          });
        } else {
          setError('AI 生成格式错误，请重试');
          initializedRef.current = false;
        }
      } catch (err) {
        console.error(err);
        setError('生成失败，请重试');
        initializedRef.current = false;
      } finally {
        setIsLoading(false);
      }
    };

    generate();
  }, [activeNotebookId, treeData, isLoading, addArtifactToHistory]);

  // 3. 当树数据或折叠状态变化时，重新生成图
  useEffect(() => {
    if (treeData) {
      const { nodes: newNodes, edges: newEdges } = generateGraphFromTree(treeData, collapsedIds);
      setNodes(newNodes);
      setEdges(newEdges);
      
      // 延迟执行 fitView，确保节点已渲染
      setTimeout(() => {
        reactFlowInstance.current?.fitView({ duration: 300 });
      }, 100);
    }
  }, [treeData, collapsedIds, generateGraphFromTree, setNodes, setEdges]);

  const handleRegenerate = useCallback(() => {
    setNodes([]);
    setEdges([]);
    setError(null);
    setTreeData(null);
    setCollapsedIds(new Set());
    initializedRef.current = false;
  }, [setNodes, setEdges]);

  if (isLoading) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-4">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        <p className="text-sm font-medium">正在规划知识结构...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-4">
        <p className="text-red-400">{error}</p>
        <button 
          onClick={handleRegenerate} 
          className="px-4 py-2 bg-white/10 rounded-lg hover:bg-white/20 transition-colors"
        >
          重试
        </button>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-[#0B0F19]">
      <div className="h-14 px-6 flex items-center justify-between border-b border-white/5 shrink-0 bg-black/10 backdrop-blur-sm z-10">
        <span className="text-slate-400 text-sm font-medium">思维导图</span>
        <button 
          onClick={handleRegenerate} 
          className="p-2 hover:bg-white/10 rounded-lg transition-colors text-slate-400 hover:text-white"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 w-full h-full">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          nodeTypes={nodeTypes}
          fitView
          className="bg-[#0B0F19]"
          minZoom={0.1}
          onInit={(instance) => {
            reactFlowInstance.current = instance;
          }}
          onNodeClick={(event, node) => {
            // 点击节点本身也可以切换折叠状态
            if (node.data.hasChildren) {
              handleNodeClick(node.id);
            }
          }}
        >
          <Background variant="dots" color="#1e293b" gap={24} size={1} />
          <Controls className="bg-[#1E293B] border border-white/10 fill-slate-400" />
          <MiniMap 
            className="bg-[#1E293B] border border-white/10" 
            nodeColor="#475569" 
            maskColor="rgba(0, 0, 0, 0.6)"
          />
        </ReactFlow>
      </div>
    </div>
  );
};

export default MindMap;
