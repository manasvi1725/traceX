import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import ReactFlow, {
  Background,
  Controls,
  Edge,
  Handle,
  MarkerType,
  Node,
  NodeProps,
  Position,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from 'reactflow';
import 'reactflow/dist/style.css';
import {
  AtSign,
  Car,
  Cpu,
  Globe,
  Landmark,
  MapPin,
  Phone,
  Search,
  Sparkles,
  Wifi,
} from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RetroButton, RetroWindow } from '@/components/retro/RetroWindow';
import {
  DetectiveMagnifier,
  PixelCassetteIcon,
  PixelJpegIcon,
  PixelMovieIcon,
  PixelNotepadIcon,
  PixelPhoneIcon,
  RedPushpin,
} from '@/components/retro/PixelIcons';
import { EvidenceAnalysisModal } from '@/components/evidence/EvidenceAnalysisModal';
import { useData } from '@/context/DataContext';
import { EdgeVerdict, EvidenceDoc, GraphEdgeDoc, GraphNodeDoc } from '@/types/tracex';

interface CustomNodeData {
  node: GraphNodeDoc;
  isEvidenceSource?: boolean;
  evidenceKind?: string;
  highlighted: boolean;
  dimmed: boolean;
}

function getKindBadge(type: string, isEvidenceSource?: boolean, evidenceKind?: string) {
  if (isEvidenceSource) {
    switch (evidenceKind) {
      case 'image':
        return <PixelJpegIcon size={16} />;
      case 'video':
        return <PixelMovieIcon size={16} />;
      case 'audio':
        return <PixelCassetteIcon size={16} />;
      case 'calllog':
      case 'chat':
        return <PixelPhoneIcon size={16} />;
      default:
        return <PixelNotepadIcon size={16} />;
    }
  }
  switch (type) {
    case 'person':
      return <DetectiveMagnifier size={16} />;
    case 'account':
      return <Landmark className="w-3.5 h-3.5 text-[#2A4D3E]" />;
    case 'phone':
      return <Phone className="w-3.5 h-3.5 text-[#243F88]" />;
    case 'email':
    case 'handle':
      return <AtSign className="w-3.5 h-3.5 text-[#7136B8]" />;
    case 'device':
      return <Cpu className="w-3.5 h-3.5 text-[#18254A]" />;
    case 'ip':
      return <Wifi className="w-3.5 h-3.5 text-[#243F88]" />;
    case 'domain':
      return <Globe className="w-3.5 h-3.5 text-[#243F88]" />;
    case 'location':
      return <MapPin className="w-3.5 h-3.5 text-[#C9382B]" />;
    case 'vehicle':
      return <Car className="w-3.5 h-3.5 text-[#18254A]" />;
    default:
      return <PixelNotepadIcon size={16} />;
  }
}

const CrimeBoardNode: React.FC<NodeProps<CustomNodeData>> = ({ data, selected }) => {
  const { node, isEvidenceSource, evidenceKind, highlighted, dimmed } = data;
  const isPerson = node.type === 'person' && !isEvidenceSource;
  const isAccount = node.type === 'account' && !isEvidenceSource;

  return (
    <div className={`relative transition-all duration-150 ${dimmed ? 'opacity-30' : 'opacity-100'}`}>
      <Handle type="target" position={Position.Top} className="!bg-[#C9382B] !w-2 !h-2" />
      <Handle type="source" position={Position.Bottom} className="!bg-[#C9382B] !w-2 !h-2" />

      <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
        <RedPushpin size={20} />
      </div>

      {isPerson ? (
        <div
          className={`w-36 h-36 rounded-full flex flex-col items-center justify-center text-center p-3 bg-[#FFFDF5] shadow-polaroid border-2 ${
            selected || highlighted
              ? 'border-[#EA55B5] ring-2 ring-[#C9382B]'
              : 'border-[#18254A]'
          }`}
        >
          <div className="mb-1">{getKindBadge(node.type)}</div>
          <p className="font-serif font-bold text-xs text-[#18254A] leading-tight line-clamp-2">
            {node.label}
          </p>
          <span className="mt-1 px-1.5 py-0.5 bg-[#EAE3D2] font-mono text-[9px] text-[#18254A]">
            {node._id} • deg:{node.degree}
          </span>
        </div>
      ) : isAccount ? (
        <div
          className={`rounded-full px-4 py-2.5 bg-[#E6F4EA] shadow-polaroid border-2 flex items-center gap-2 min-w-[180px] ${
            selected || highlighted ? 'border-[#C9382B] ring-2 ring-[#EA55B5]' : 'border-[#2A4D3E]'
          }`}
        >
          {getKindBadge(node.type)}
          <div>
            <p className="font-mono text-xs font-bold text-[#18254A]">{node.label}</p>
            <p className="font-mono text-[9px] text-[#2A4D3E]">
              {node._id} • deg:{node.degree}
            </p>
          </div>
        </div>
      ) : isEvidenceSource ? (
        <div
          className={`px-3 py-2 bg-[#FFF8C5] shadow-polaroid border-2 border-dashed min-w-[165px] max-w-[195px] ${
            selected || highlighted ? 'border-[#C9382B] ring-2 ring-[#EA55B5]' : 'border-[#8A6D3B]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span className="inline-flex items-center gap-1 font-mono text-[9px] font-bold uppercase text-[#8A6D3B]">
              {getKindBadge(node.type, true, evidenceKind)}
              SOURCE • {evidenceKind}
            </span>
          </div>
          <p className="font-mono text-xs font-bold text-[#18254A] truncate">{node.label}</p>
          <p className="font-mono text-[9px] text-[#555551]">{node._id}</p>
        </div>
      ) : (
        <div
          className={`px-3 py-2.5 bg-[#FFFDF5] shadow-polaroid border-2 min-w-[170px] max-w-[210px] ${
            selected || highlighted ? 'border-[#C9382B] ring-2 ring-[#EA55B5]' : 'border-[#243F88]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="inline-flex items-center gap-1 font-mono text-[9px] font-bold uppercase text-[#243F88]">
              {getKindBadge(node.type)}
              {node.type}
            </span>
            <span className="px-1 bg-[#EAE3D2] text-[#18254A] font-mono text-[8px] font-bold">
              deg:{node.degree}
            </span>
          </div>
          <p className="font-mono text-xs font-bold text-[#18254A] truncate">{node.label}</p>
          <p className="font-mono text-[9px] text-[#555551] truncate">{node._id}</p>
        </div>
      )}
    </div>
  );
};

const NODE_TYPES = { crimeNode: CrimeBoardNode };

const KnowledgeGraphInner: React.FC = () => {
  const { activeCase, updateEdgeVerdict, updateNodeNote, updateNodePosition } = useData();
  const [searchParams] = useSearchParams();
  const { fitView } = useReactFlow();

  const col = activeCase.collections;
  const allTypes = useMemo(
    () => Array.from(new Set(col.nodes.map((n) => n.type))),
    [col.nodes]
  );

  const [search, setSearch] = useState('');
  const [enabledTypes, setEnabledTypes] = useState<Set<string>>(() => new Set(allTypes));
  const [showEvidenceNodes, setShowEvidenceNodes] = useState<boolean>(false);
  const [selectedNode, setSelectedNode] = useState<GraphNodeDoc | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<GraphEdgeDoc | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [inspectedEvidence, setInspectedEvidence] = useState<EvidenceDoc | null>(null);

  const handleSaveNodeNote = async () => {
    if (!selectedNode) return;
    setMutationError(null);
    try {
      await updateNodeNote(activeCase.id, selectedNode._id, noteDraft);
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : 'Node note could not be saved.');
    }
  };

  const handleUpdateEdgeVerdict = async (verdict: EdgeVerdict) => {
    if (!selectedEdge) return;
    setMutationError(null);
    try {
      await updateEdgeVerdict(activeCase.id, selectedEdge._id, verdict);
      setSelectedEdge({ ...selectedEdge, verdict });
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : 'Edge verdict could not be updated.');
    }
  };

  useEffect(() => {
    setEnabledTypes(new Set(allTypes));
    setSelectedNode(null);
    setSelectedEdge(null);
  }, [activeCase.id, allTypes]);

  useEffect(() => {
    const focusId = searchParams.get('focus');
    if (focusId) {
      const found = col.nodes.find((n) => n._id === focusId);
      if (found) {
        setSelectedNode(found);
        setNoteDraft(found.note || '');
        setSelectedEdge(null);
      }
    }
  }, [searchParams, col.nodes]);

  const evidenceSourceGraph = useMemo(() => {
    if (!showEvidenceNodes) return { evNodes: [] as Array<{ node: GraphNodeDoc; kind: string; pos: { x: number; y: number } }>, evEdges: [] as Edge[] };

    const referencedIds = Array.from(new Set(col.edges.flatMap((e) => e.evidence)));
    const evNodes = referencedIds
      .map((evId, idx) => {
        const ev = col.evidence.find((item) => item._id === evId);
        if (!ev) return null;
        const pos = activeCase.nodePositions[`__ev__${evId}`] || {
          x: 60 + idx * 210,
          y: 590,
        };
        return {
          node: {
            _id: `__ev__${ev._id}`,
            type: 'evidence',
            label: `${ev._id}: ${ev.orig_name}`,
            degree: col.edges.filter((ed) => ed.evidence.includes(ev._id)).length,
            note: `Evidence ${ev._id} (${ev.kind}) • Stage: ${ev.stage}`,
          } as GraphNodeDoc,
          kind: ev.kind,
          pos,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const evEdges: Edge[] = [];
    const seenLinks = new Set<string>();
    col.edges.forEach((edge) => {
      edge.evidence.forEach((evId) => {
        const linkKey = `${evId}->${edge.src}`;
        if (seenLinks.has(linkKey)) return;
        seenLinks.add(linkKey);
        evEdges.push({
          id: `evlink-${evId}-${edge.src}`,
          source: `__ev__${evId}`,
          target: edge.src,
          label: `SOURCE (${evId})`,
          style: {
            stroke: '#8A6D3B',
            strokeWidth: 1.5,
            strokeDasharray: '4 4',
          },
          labelStyle: {
            fill: '#8A6D3B',
            fontWeight: 700,
            fontSize: 9,
            fontFamily: 'JetBrains Mono, monospace',
          },
          labelBgStyle: { fill: '#FFF8C5', fillOpacity: 0.9 },
        });
      });
    });

    return { evNodes, evEdges };
  }, [showEvidenceNodes, col.edges, col.evidence, activeCase.nodePositions]);

  const connectedToSelected = useMemo(() => {
    const set = new Set<string>();
    if (!selectedNode) return set;
    set.add(selectedNode._id);
    col.edges.forEach((e) => {
      if (e.src === selectedNode._id) set.add(e.dst);
      if (e.dst === selectedNode._id) set.add(e.src);
    });
    return set;
  }, [selectedNode, col.edges]);

  const filteredNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return col.nodes.filter((n) => {
      const typeMatch = enabledTypes.has(n.type);
      const qMatch =
        !q ||
        n._id.toLowerCase().includes(q) ||
        n.label.toLowerCase().includes(q) ||
        (n.note || '').toLowerCase().includes(q);
      return typeMatch && qMatch;
    });
  }, [col.nodes, enabledTypes, search]);

  const visibleIds = useMemo(() => new Set(filteredNodes.map((n) => n._id)), [filteredNodes]);

  const initialFlowNodes: Node<CustomNodeData>[] = useMemo(() => {
    const entityNodes: Node<CustomNodeData>[] = filteredNodes.map((n, idx) => {
      const pos = activeCase.nodePositions[n._id] || {
        x: 100 + (idx % 4) * 230,
        y: 100 + Math.floor(idx / 4) * 180,
      };
      return {
        id: n._id,
        type: 'crimeNode',
        position: pos,
        data: {
          node: n,
          highlighted: selectedNode ? connectedToSelected.has(n._id) : false,
          dimmed: selectedNode ? !connectedToSelected.has(n._id) : false,
        },
      };
    });

    const sourceNodes: Node<CustomNodeData>[] = evidenceSourceGraph.evNodes.map((ev) => ({
      id: ev.node._id,
      type: 'crimeNode',
      position: ev.pos,
      data: {
        node: ev.node,
        isEvidenceSource: true,
        evidenceKind: ev.kind,
        highlighted: false,
        dimmed: false,
      },
    }));

    return [...entityNodes, ...sourceNodes];
  }, [filteredNodes, activeCase.nodePositions, selectedNode, connectedToSelected, evidenceSourceGraph.evNodes]);

  const initialFlowEdges: Edge[] = useMemo(() => {
    const entityEdges: Edge[] = col.edges
      .filter((e) => visibleIds.has(e.src) && visibleIds.has(e.dst))
      .map((e) => {
        const active =
          selectedEdge?._id === e._id ||
          (selectedNode && (e.src === selectedNode._id || e.dst === selectedNode._id));

        const strokeColor = active
          ? '#EA55B5'
          : e.verdict === 'supported'
          ? '#C9382B'
          : e.verdict === 'weak'
          ? '#7136B8'
          : '#B45309';

        return {
          id: e._id,
          source: e.src,
          target: e.dst,
          label: `${e.type} [${e.evidence.join(', ')}]`,
          animated: e.verdict === 'weak',
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: strokeColor,
          },
          style: {
            stroke: strokeColor,
            strokeWidth: active ? 3 : 2,
            strokeDasharray:
              e.verdict === 'supported' ? undefined : e.verdict === 'weak' ? '6 4' : '3 3',
          },
          labelStyle: {
            fill: '#18254A',
            fontWeight: 700,
            fontSize: 10,
            fontFamily: 'JetBrains Mono, monospace',
          },
          labelBgStyle: {
            fill: e.verdict === 'contradicted' ? '#FFF8C5' : '#FFFDF5',
            fillOpacity: 0.94,
          },
        };
      });

    const filteredEvEdges = evidenceSourceGraph.evEdges.filter((ed) => visibleIds.has(ed.target));
    return [...entityEdges, ...filteredEvEdges];
  }, [col.edges, visibleIds, selectedEdge, selectedNode, evidenceSourceGraph.evEdges]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialFlowNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialFlowEdges);

  useEffect(() => {
    setNodes(initialFlowNodes);
  }, [initialFlowNodes, setNodes]);

  useEffect(() => {
    setEdges(initialFlowEdges);
  }, [initialFlowEdges, setEdges]);

  const toggleType = (type: string) => {
    setEnabledTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  const openEvidenceById = (evId: string) => {
    const found = col.evidence.find((e) => e._id === evId);
    if (found) setInspectedEvidence(found);
  };

  return (
    <div className="space-y-4">
      <RetroWindow
        title={`Knowledge Graph Controls — ${activeCase.dbName}`}
        icon={<DetectiveMagnifier size={16} />}
        bodyClassName="bg-[#FFFDF5] space-y-3"
      >
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#555551] absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search node _id, label, or note..."
              className="w-full win95-inset pl-8 pr-3 py-1.5 text-xs font-mono bg-[#FFFDF5]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="win95-btn px-2.5 py-1.5 font-mono text-xs flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showEvidenceNodes}
                onChange={(e) => setShowEvidenceNodes(e.target.checked)}
                className="accent-[#C9382B]"
              />
              Show Evidence Source Nodes
            </label>

            <RetroButton
              variant="paper"
              size="sm"
              onClick={() => {
                setSelectedNode(null);
                setSelectedEdge(null);
              }}
            >
              Clear Highlight
            </RetroButton>
            <RetroButton variant="default" size="sm" onClick={() => setEnabledTypes(new Set(allTypes))}>
              All Types
            </RetroButton>
            <RetroButton variant="primary" size="sm" onClick={() => fitView({ padding: 0.2 })}>
              Fit to Screen
            </RetroButton>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {allTypes.map((type) => {
            const active = enabledTypes.has(type);
            return (
              <button
                key={type}
                type="button"
                onClick={() => toggleType(type)}
                className={`px-2 py-1 font-mono text-[10px] uppercase border transition-colors ${
                  active
                    ? 'bg-[#18254A] text-white border-[#18254A]'
                    : 'bg-[#E2E2DE] text-[#555551] border-[#868682]'
                }`}
              >
                {type}
              </button>
            );
          })}
        </div>
      </RetroWindow>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8">
          <div className="border-2 border-[#18254A] paper-texture h-[600px] shadow-polaroid relative">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={NODE_TYPES}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onNodeClick={(_, node) => {
                if (node.id.startsWith('__ev__')) {
                  openEvidenceById(node.id.replace('__ev__', ''));
                  return;
                }
                const found = col.nodes.find((n) => n._id === node.id) || null;
                setSelectedNode(found);
                setNoteDraft(found?.note || '');
                setSelectedEdge(null);
              }}
              onNodeDragStop={(_, node) => {
                updateNodePosition(activeCase.id, node.id, node.position);
              }}
              onEdgeClick={(_, edge) => {
                const found = col.edges.find((e) => e._id === edge.id) || null;
                setSelectedEdge(found);
                if (found) setSelectedNode(null);
              }}
              fitView
              fitViewOptions={{ padding: 0.2 }}
            >
              <Background color="#C6C6C2" gap={22} size={1} />
              <Controls />
            </ReactFlow>

            <div className="absolute bottom-3 left-14 z-10 bg-[#FFFDF5]/95 border border-[#18254A] px-3 py-2 text-[10px] font-mono shadow-sm hidden sm:block">
              <p className="font-bold text-[#18254A] mb-1">VERDICT LEGEND</p>
              <div className="flex flex-wrap gap-3">
                <span className="flex items-center gap-1">
                  <span className="w-3 h-0.5 bg-[#C9382B] inline-block" /> supported
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-0.5 border-b-2 border-dashed border-[#7136B8] inline-block" /> weak
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-0.5 border-b-2 border-dotted border-[#B45309] inline-block" /> contradicted
                </span>
                {showEvidenceNodes && <span>▢ Dashed = Source File (E#)</span>}
              </div>
            </div>
          </div>
        </div>

        <div className="xl:col-span-4 space-y-4">
          <RetroWindow
            title={
              selectedNode
                ? `Node — ${selectedNode._id}`
                : selectedEdge
                ? `Edge — ${selectedEdge.type}`
                : 'Graph Inspector (nodes & edges)'
            }
            icon={<Sparkles className="w-4 h-4 text-[#EA55B5]" />}
            titleBarVariant="navy"
            bodyClassName="bg-[#FFFDF5] space-y-3"
          >
            {mutationError && (
              <div
                role="alert"
                className="bg-[#FCE8E6] border border-[#C9382B] px-3 py-2 text-xs font-mono text-[#C9382B]"
              >
                {mutationError}
              </div>
            )}
            {selectedNode ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 bg-[#18254A] text-white font-mono text-[10px] uppercase">
                    type: {selectedNode.type}
                  </span>
                  <span className="px-2 py-0.5 bg-[#EAE3D2] border border-[#868682] font-mono text-[10px]">
                    degree: {selectedNode.degree}
                  </span>
                </div>

                <div>
                  <h3 className="font-serif font-bold text-lg text-[#18254A]">
                    {selectedNode.label}
                  </h3>
                  <p className="font-mono text-[10px] text-[#555551]">{selectedNode._id}</p>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-mono text-[10px] font-bold uppercase text-[#555551]">
                    note (Analytical Summary)
                  </label>
                  <textarea
                    rows={3}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    className="w-full win95-inset p-2 text-xs bg-[#F3F0E8]"
                  />
                  <div className="flex justify-end">
                    <RetroButton
                      variant="paper"
                      size="sm"
                      onClick={() => void handleSaveNodeNote()}
                    >
                      Save Note
                    </RetroButton>
                  </div>
                </div>

                <div>
                  <p className="font-mono text-[11px] font-bold text-[#18254A] mb-1">
                    CONNECTED EDGES (
                    {col.edges.filter((e) => e.src === selectedNode._id || e.dst === selectedNode._id).length})
                  </p>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto retro-scroll">
                    {col.edges
                      .filter((e) => e.src === selectedNode._id || e.dst === selectedNode._id)
                      .map((e) => (
                        <button
                          key={e._id}
                          type="button"
                          onClick={() => {
                            setSelectedEdge(e);
                            setSelectedNode(null);
                          }}
                          className="w-full text-left p-2 border border-[#C6C6C2] bg-[#F3F0E8] hover:border-[#C9382B] font-mono text-[11px]"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[#C9382B]">{e.type}</span>
                            <span className="uppercase text-[9px]">{e.verdict}</span>
                          </div>
                          <p className="text-[10px] text-[#555551] truncate">
                            {e.src} → {e.dst} • [{e.evidence.join(', ')}]
                          </p>
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            ) : selectedEdge ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 bg-[#C9382B] text-white font-mono text-[10px] uppercase">
                    {selectedEdge.type}
                  </span>
                  <span className="font-mono text-[10px] uppercase font-bold">
                    verdict: {selectedEdge.verdict}
                  </span>
                </div>

                <div className="win95-inset p-2.5 bg-[#F3F0E8] font-mono text-[11px] break-all">
                  {selectedEdge._id}
                </div>

                <div>
                  <p className="font-mono text-[10px] font-bold uppercase text-[#555551] mb-1">
                    Set Analyst Verdict
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(['supported', 'weak', 'contradicted'] as EdgeVerdict[]).map((v) => (
                      <RetroButton
                        key={v}
                        variant={selectedEdge.verdict === v ? 'primary' : 'paper'}
                        size="sm"
                        onClick={() => void handleUpdateEdgeVerdict(v)}
                      >
                        {v}
                      </RetroButton>
                    ))}
                  </div>
                </div>

                <div className="p-3 border border-[#18254A] bg-[#EAE3D2] font-mono text-[11px] space-y-2">
                  <p className="font-bold text-[#18254A]">
                    CORROBORATING EVIDENCE ({selectedEdge.evidence.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedEdge.evidence.map((evId) => (
                      <RetroButton
                        key={evId}
                        variant="paper"
                        size="sm"
                        onClick={() => openEvidenceById(evId)}
                      >
                        Inspect {evId}
                      </RetroButton>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs space-y-3 text-[#555551] font-mono">
                <p>
                  Click any node to inspect its precalculated <code>degree</code> and{' '}
                  <code>note</code>, or click an edge to review its <code>verdict</code> and
                  corroborating <code>E#</code> evidence.
                </p>
                <p>
                  Toggle <strong>Show Evidence Source Nodes</strong> above to display source files
                  directly on the crime board.
                </p>
                <Link to="/investigator/upload" className="inline-block">
                  <RetroButton variant="danger" size="sm">
                    + Register Evidence
                  </RetroButton>
                </Link>
              </div>
            )}
          </RetroWindow>
        </div>
      </div>

      <EvidenceAnalysisModal
        item={inspectedEvidence}
        caseRecord={activeCase}
        onClose={() => setInspectedEvidence(null)}
      />
    </div>
  );
};

export const KnowledgeGraphPage: React.FC = () => {
  return (
    <DashboardLayout
      title="Unified Knowledge Graph"
      subtitle="Aggregated entity vertices (nodes) & verdict-tracked relationships (edges)"
    >
      <ReactFlowProvider>
        <KnowledgeGraphInner />
      </ReactFlowProvider>
    </DashboardLayout>
  );
};
