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
import { Car, MapPin, Phone, Search, CalendarClock, Sparkles } from 'lucide-react';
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
import { useData } from '@/context/DataContext';
import { GraphEdgePayload, GraphNodeKind, GraphNodePayload } from '@/types/tracex';

interface CustomNodeData {
  payload: GraphNodePayload;
  highlighted: boolean;
  dimmed: boolean;
}

function getKindBadge(kind: GraphNodeKind) {
  switch (kind) {
    case 'suspect':
      return <DetectiveMagnifier size={16} />;
    case 'phone':
      return <Phone className="w-3.5 h-3.5 text-[#243F88]" />;
    case 'location':
      return <MapPin className="w-3.5 h-3.5 text-[#C9382B]" />;
    case 'vehicle':
      return <Car className="w-3.5 h-3.5 text-[#18254A]" />;
    case 'image':
      return <PixelJpegIcon size={16} />;
    case 'video':
      return <PixelMovieIcon size={16} />;
    case 'audio':
      return <PixelCassetteIcon size={16} />;
    case 'message':
    case 'call':
      return <PixelPhoneIcon size={16} />;
    case 'event':
      return <CalendarClock className="w-3.5 h-3.5 text-[#7136B8]" />;
    case 'document':
    default:
      return <PixelNotepadIcon size={16} />;
  }
}

/** Custom Crime-Board Node Component with distinct shapes per entity kind */
const CrimeBoardNode: React.FC<NodeProps<CustomNodeData>> = ({ data, selected }) => {
  const { payload, highlighted, dimmed } = data;
  const isSuspect = payload.kind === 'suspect';
  const isPhone = payload.kind === 'phone';
  const isLocation = payload.kind === 'location';

  return (
    <div
      className={`relative transition-all duration-150 ${
        dimmed ? 'opacity-30' : 'opacity-100'
      }`}
    >
      <Handle type="target" position={Position.Top} className="!bg-[#C9382B] !w-2 !h-2" />
      <Handle type="source" position={Position.Bottom} className="!bg-[#C9382B] !w-2 !h-2" />

      {/* Red pushpin at top */}
      <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
        <RedPushpin size={20} />
      </div>

      {isSuspect ? (
        /* Circular Suspect Node */
        <div
          className={`w-32 h-32 rounded-full flex flex-col items-center justify-center text-center p-2.5 bg-[#FFFDF5] shadow-polaroid border-2 ${
            selected || highlighted
              ? 'border-[#EA55B5] ring-2 ring-[#C9382B]'
              : payload.verified
              ? 'border-[#18254A]'
              : 'border-dashed border-[#C9382B]'
          }`}
        >
          <div className="mb-1">{getKindBadge(payload.kind)}</div>
          <p className="font-serif font-bold text-xs text-[#18254A] leading-tight">
            {payload.label}
          </p>
          <span
            className={`mt-1 px-1.5 py-0.5 font-mono text-[9px] uppercase ${
              payload.verified
                ? 'bg-[#E6F4EA] text-[#2A4D3E]'
                : 'bg-[#FCE8E6] text-[#C9382B]'
            }`}
          >
            {payload.verified ? 'Verified' : 'Unverified'}
          </span>
        </div>
      ) : isPhone ? (
        /* Rounded Pill Phone Node */
        <div
          className={`rounded-full px-4 py-2.5 bg-[#FFFDF5] shadow-polaroid border-2 flex items-center gap-2 min-w-[165px] ${
            selected || highlighted ? 'border-[#C9382B] ring-2 ring-[#EA55B5]' : 'border-[#243F88]'
          }`}
        >
          {getKindBadge(payload.kind)}
          <div>
            <p className="font-mono text-xs font-bold text-[#18254A]">{payload.label}</p>
            <p className="font-mono text-[9px] text-[#555551]">{payload.subtitle}</p>
          </div>
        </div>
      ) : isLocation ? (
        /* Octagon / Cut-corner Location Card */
        <div
          className={`px-3.5 py-2.5 bg-[#EAD7A4] shadow-polaroid border-2 min-w-[170px] ${
            selected || highlighted ? 'border-[#C9382B] ring-2 ring-[#C9382B]' : 'border-[#8A6D3B]'
          }`}
        >
          <div className="flex items-center gap-1.5">
            {getKindBadge(payload.kind)}
            <span className="font-mono text-[9px] font-bold uppercase text-[#C9382B]">
              LOCATION
            </span>
          </div>
          <p className="font-serif font-bold text-xs text-[#18254A] mt-0.5">{payload.label}</p>
          <p className="font-mono text-[9px] text-[#555551]">{payload.subtitle}</p>
        </div>
      ) : (
        /* Rectangular Evidence / Vehicle / Event Card */
        <div
          className={`px-3 py-2.5 bg-[#FFFDF5] shadow-polaroid border-2 min-w-[175px] max-w-[205px] ${
            selected || highlighted
              ? 'border-[#C9382B] ring-2 ring-[#EA55B5]'
              : payload.verified
              ? 'border-[#18254A]'
              : 'border-dashed border-[#7136B8]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="inline-flex items-center gap-1 font-mono text-[9px] font-bold uppercase text-[#243F88]">
              {getKindBadge(payload.kind)}
              {payload.kind}
            </span>
            {!payload.verified && (
              <span className="px-1 bg-[#FCE8E6] text-[#C9382B] font-mono text-[8px] font-bold">
                UNVERIFIED
              </span>
            )}
          </div>
          <p className="font-mono text-xs font-bold text-[#18254A] truncate">{payload.label}</p>
          {payload.subtitle && (
            <p className="font-mono text-[10px] text-[#555551] truncate">{payload.subtitle}</p>
          )}
        </div>
      )}
    </div>
  );
};

const NODE_TYPES = { crimeNode: CrimeBoardNode };

const ALL_KINDS: GraphNodeKind[] = [
  'suspect',
  'phone',
  'location',
  'vehicle',
  'image',
  'video',
  'audio',
  'message',
  'call',
  'event',
  'document',
];

const KnowledgeGraphInner: React.FC = () => {
  const { graphNodes, graphEdges, evidence, updateNodePosition } = useData();
  const [searchParams] = useSearchParams();
  const { fitView } = useReactFlow();

  const [search, setSearch] = useState('');
  const [enabledKinds, setEnabledKinds] = useState<Set<GraphNodeKind>>(new Set(ALL_KINDS));
  const [selectedNode, setSelectedNode] = useState<GraphNodePayload | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<GraphEdgePayload | null>(null);

  // Check ?focus=nodeId from Correlation Engine
  useEffect(() => {
    const focusId = searchParams.get('focus');
    if (focusId) {
      const found = graphNodes.find((n) => n.id === focusId);
      if (found) {
        setSelectedNode(found);
        setSelectedEdge(null);
      }
    }
  }, [searchParams, graphNodes]);

  const connectedToSelected = useMemo(() => {
    const set = new Set<string>();
    if (!selectedNode) return set;
    set.add(selectedNode.id);
    graphEdges.forEach((e) => {
      if (e.source === selectedNode.id) set.add(e.target);
      if (e.target === selectedNode.id) set.add(e.source);
    });
    return set;
  }, [selectedNode, graphEdges]);

  const filteredPayloads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return graphNodes.filter((n) => {
      const kindMatch = enabledKinds.has(n.kind);
      const qMatch =
        !q ||
        n.label.toLowerCase().includes(q) ||
        (n.subtitle || '').toLowerCase().includes(q) ||
        n.details.toLowerCase().includes(q);
      return kindMatch && qMatch;
    });
  }, [graphNodes, enabledKinds, search]);

  const visibleNodeIds = useMemo(
    () => new Set(filteredPayloads.map((n) => n.id)),
    [filteredPayloads]
  );

  const initialFlowNodes: Node<CustomNodeData>[] = useMemo(() => {
    return filteredPayloads.map((n) => {
      const isHighlight = selectedNode ? connectedToSelected.has(n.id) : false;
      const isDimmed = selectedNode ? !connectedToSelected.has(n.id) : false;
      return {
        id: n.id,
        type: 'crimeNode',
        position: n.position,
        data: {
          payload: n,
          highlighted: isHighlight,
          dimmed: isDimmed,
        },
      };
    });
  }, [filteredPayloads, selectedNode, connectedToSelected]);

  const initialFlowEdges: Edge[] = useMemo(() => {
    return graphEdges
      .filter((e) => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target))
      .map((e) => {
        const active =
          selectedEdge?.id === e.id ||
          (selectedNode && (e.source === selectedNode.id || e.target === selectedNode.id));
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          label: e.label,
          animated: !e.verified,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: e.verified ? '#C9382B' : '#7136B8',
          },
          style: {
            stroke: active ? '#EA55B5' : e.verified ? '#C9382B' : '#7136B8',
            strokeWidth: active ? 3 : 2,
            strokeDasharray: e.verified ? undefined : '6 4',
          },
          labelStyle: {
            fill: '#18254A',
            fontWeight: 700,
            fontSize: 10,
            fontFamily: 'JetBrains Mono, monospace',
          },
          labelBgStyle: {
            fill: '#FFFDF5',
            fillOpacity: 0.92,
          },
        };
      });
  }, [graphEdges, visibleNodeIds, selectedEdge, selectedNode]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialFlowNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialFlowEdges);

  useEffect(() => {
    setNodes(initialFlowNodes);
  }, [initialFlowNodes, setNodes]);

  useEffect(() => {
    setEdges(initialFlowEdges);
  }, [initialFlowEdges, setEdges]);

  const toggleKind = (kind: GraphNodeKind) => {
    setEnabledKinds((prev) => {
      const next = new Set(prev);
      if (next.has(kind)) {
        next.delete(kind);
      } else {
        next.add(kind);
      }
      return next;
    });
  };

  const supportingEvidenceItem = selectedEdge
    ? evidence.find((ev) => ev.id === selectedEdge.supportingEvidenceId)
    : selectedNode?.linkedId
    ? evidence.find((ev) => ev.id === selectedNode.linkedId)
    : undefined;

  return (
    <div className="space-y-4">
      {/* Search & Node Type Filters */}
      <RetroWindow
        title="Digital Crime Board Controls — Knowledge Graph"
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
              placeholder="Search node name, phone, plate, or evidence..."
              className="w-full win95-inset pl-8 pr-3 py-1.5 text-xs font-mono bg-[#FFFDF5]"
            />
          </div>

          <div className="flex flex-wrap gap-2">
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
            <RetroButton variant="default" size="sm" onClick={() => setEnabledKinds(new Set(ALL_KINDS))}>
              Show All Types
            </RetroButton>
            <RetroButton variant="primary" size="sm" onClick={() => fitView({ padding: 0.2 })}>
              Fit to Screen
            </RetroButton>
          </div>
        </div>

        {/* Node Type Filter Chips */}
        <div className="flex flex-wrap gap-1.5">
          {ALL_KINDS.map((kind) => {
            const active = enabledKinds.has(kind);
            return (
              <button
                key={kind}
                type="button"
                onClick={() => toggleKind(kind)}
                className={`px-2 py-1 font-mono text-[10px] uppercase border transition-colors ${
                  active
                    ? 'bg-[#18254A] text-white border-[#18254A]'
                    : 'bg-[#E2E2DE] text-[#555551] border-[#868682]'
                }`}
              >
                {kind}
              </button>
            );
          })}
        </div>
      </RetroWindow>

      {/* Main Graph + Inspector Grid */}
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
                const payload = graphNodes.find((n) => n.id === node.id) || null;
                setSelectedNode(payload);
                setSelectedEdge(null);
              }}
              onNodeDragStop={(_, node) => {
                updateNodePosition(node.id, node.position);
              }}
              onEdgeClick={(_, edge) => {
                const payload = graphEdges.find((e) => e.id === edge.id) || null;
                setSelectedEdge(payload);
                setSelectedNode(null);
              }}
              fitView
              fitViewOptions={{ padding: 0.2 }}
            >
              <Background color="#C6C6C2" gap={22} size={1} />
              <Controls />
            </ReactFlow>

            {/* Legend Overlay */}
            <div className="absolute bottom-3 left-14 z-10 bg-[#FFFDF5]/95 border border-[#18254A] px-3 py-2 text-[10px] font-mono shadow-sm hidden sm:block">
              <p className="font-bold text-[#18254A] mb-1">GRAPH LEGEND</p>
              <div className="flex flex-wrap gap-3">
                <span className="flex items-center gap-1">
                  <span className="w-3 h-0.5 bg-[#C9382B] inline-block" /> Verified Link
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-0.5 border-b-2 border-dashed border-[#7136B8] inline-block" /> Unverified Lead
                </span>
                <span>○ Circle = Suspect</span>
                <span>⬭ Pill = Phone</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Inspector Window */}
        <div className="xl:col-span-4 space-y-4">
          <RetroWindow
            title={
              selectedNode
                ? `Node Inspector — ${selectedNode.label}`
                : selectedEdge
                ? 'Relationship Inspector'
                : 'Entity & Edge Inspector'
            }
            icon={<Sparkles className="w-4 h-4 text-[#EA55B5]" />}
            titleBarVariant="navy"
            bodyClassName="bg-[#FFFDF5] space-y-3"
          >
            {selectedNode ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 bg-[#18254A] text-white font-mono text-[10px] uppercase">
                    {selectedNode.kind}
                  </span>
                  <span
                    className={`px-2 py-0.5 font-mono text-[10px] uppercase border ${
                      selectedNode.verified
                        ? 'bg-[#E6F4EA] border-[#2A4D3E] text-[#2A4D3E]'
                        : 'bg-[#FCE8E6] border-[#C9382B] text-[#C9382B]'
                    }`}
                  >
                    {selectedNode.verified ? 'Verified' : 'Unverified'}
                  </span>
                </div>

                <div>
                  <h3 className="font-serif font-bold text-lg text-[#18254A]">
                    {selectedNode.label}
                  </h3>
                  {selectedNode.subtitle && (
                    <p className="font-mono text-[11px] text-[#555551]">{selectedNode.subtitle}</p>
                  )}
                </div>

                <p className="text-[#242424] leading-relaxed win95-inset p-2.5 bg-[#F3F0E8]">
                  {selectedNode.details}
                </p>

                <div>
                  <p className="font-mono text-[11px] font-bold text-[#18254A] mb-1">
                    CONNECTED RELATIONSHIPS (
                    {
                      graphEdges.filter(
                        (e) => e.source === selectedNode.id || e.target === selectedNode.id
                      ).length
                    }
                    )
                  </p>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto retro-scroll">
                    {graphEdges
                      .filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
                      .map((e) => (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => {
                            setSelectedEdge(e);
                            setSelectedNode(null);
                          }}
                          className="w-full text-left p-2 border border-[#C6C6C2] bg-[#F3F0E8] hover:border-[#C9382B] font-mono text-[11px]"
                        >
                          <span className="font-bold text-[#C9382B]">{e.label}</span> • Source:{' '}
                          {e.supportingEvidenceId}
                        </button>
                      ))}
                  </div>
                </div>

                {supportingEvidenceItem && (
                  <div className="p-2.5 border border-[#18254A] bg-[#EAE3D2] text-[11px] font-mono">
                    <p className="font-bold text-[#18254A]">Linked Evidence Record:</p>
                    <p>
                      {supportingEvidenceItem.id} — {supportingEvidenceItem.fileName}
                    </p>
                  </div>
                )}
              </div>
            ) : selectedEdge ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 bg-[#C9382B] text-white font-mono text-[10px] uppercase">
                    RELATIONSHIP EDGE
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[#243F88]">
                    {Math.round(selectedEdge.confidence * 100)}% Confidence
                  </span>
                </div>

                <h3 className="font-serif font-bold text-lg text-[#18254A]">
                  {selectedEdge.label}
                </h3>

                <p className="win95-inset p-2.5 bg-[#F3F0E8] text-[#242424]">
                  {selectedEdge.notes}
                </p>

                <div className="p-3 border border-[#18254A] bg-[#EAE3D2] font-mono text-[11px] space-y-1">
                  <p className="font-bold text-[#18254A]">SUPPORTING EVIDENCE</p>
                  <p className="text-[#C9382B] font-bold">{selectedEdge.supportingEvidenceId}</p>
                  {supportingEvidenceItem && (
                    <p className="text-[#242424]">{supportingEvidenceItem.description}</p>
                  )}
                </div>

                <p className="font-mono text-[11px]">
                  Verification:{' '}
                  <strong className={selectedEdge.verified ? 'text-[#2A4D3E]' : 'text-[#C9382B]'}>
                    {selectedEdge.verified ? 'Investigator Verified' : 'Unverified Lead'}
                  </strong>
                </p>
              </div>
            ) : (
              <div className="text-xs space-y-3 text-[#555551] font-mono">
                <p>
                  Click any pinned node to highlight its connected cluster, or click any red string
                  edge to inspect supporting evidence.
                </p>
                <p>
                  Drag nodes freely to reorganize your investigation wall. Upload new evidence to
                  dynamically expand the graph without duplicating verified entities.
                </p>
                <Link to="/investigator/upload" className="inline-block">
                  <RetroButton variant="danger" size="sm">
                    + Upload &amp; Expand Graph
                  </RetroButton>
                </Link>
              </div>
            )}
          </RetroWindow>
        </div>
      </div>
    </div>
  );
};

export const KnowledgeGraphPage: React.FC = () => {
  return (
    <DashboardLayout
      title="Interactive Knowledge Graph"
      subtitle="Digital crime investigation board — red-string relationship mapping with traceable source evidence"
    >
      <ReactFlowProvider>
        <KnowledgeGraphInner />
      </ReactFlowProvider>
    </DashboardLayout>
  );
};
