<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import {
    Background,
    BackgroundVariant,
    ConnectionLineType,
    Controls,
    MarkerType,
    MiniMap,
    SvelteFlow,
    type Connection,
    type Edge,
    type Node,
    type Viewport,
  } from '@xyflow/svelte';
  import '@xyflow/svelte/dist/style.css';

  import WorkflowNodeCard, { type WorkflowNodeCardData } from './WorkflowNodeCard.svelte';
  import type {
    WorkflowEdge,
    WorkflowNodeTypeDescriptor,
    WorkflowSpec,
    WorkflowValidationIssue,
  } from '../../model/workflows';

  export let spec: WorkflowSpec;
  export let catalog: WorkflowNodeTypeDescriptor[] = [];
  export let issues: WorkflowValidationIssue[] = [];
  export let selectedNodeId = '';
  export let selectedEdgeId = '';
  export let nodeStatuses: Record<string, string> = {};

  type FlowNode = Node<WorkflowNodeCardData, 'workflow'>;
  type FlowEdge = Edge<{ condition: string }, 'smoothstep'>;

  const dispatch = createEventDispatcher<{
    selectNode: string;
    selectEdge: string;
    clearSelection: void;
    moveNodes: Array<{ nodeId: string; x: number; y: number }>;
    connect: { sourceNodeId: string; sourcePort: string; targetNodeId: string; targetPort: string };
    deleteNode: string;
    deleteEdge: string;
    dropNode: { type: string; x: number; y: number };
  }>();

  const customNodeTypes = { workflow: WorkflowNodeCard };
  let flowNodes: FlowNode[] = [];
  let flowEdges: FlowEdge[] = [];
  let canvasRoot: HTMLDivElement | null = null;
  let viewport: Viewport = { x: 0, y: 0, zoom: 1 };

  $: flowNodes = spec.nodes.map((node) => {
    const descriptor = catalog.find((item) => item.type === node.type && item.version === node.version)
      || catalog.find((item) => item.type === node.type);
    const nodeIssues = issues.filter((item) => item.nodeId === node.nodeId);
    return {
      id: node.nodeId,
      type: 'workflow',
      position: { x: node.position.x, y: node.position.y },
      selected: selectedNodeId === node.nodeId,
      data: {
        name: node.name || descriptor?.displayName || node.type,
        nodeType: node.type,
        category: descriptor?.category || (descriptor?.isTrigger ? 'trigger' : 'utility'),
        description: descriptor?.description || '',
        hasSideEffects: descriptor?.hasSideEffects || false,
        requiresSandbox: descriptor?.requiresSandbox || false,
        issueCount: nodeIssues.length,
        issueSeverity: nodeIssues.some((item) => item.severity === 'error')
          ? 'error'
          : nodeIssues.length ? 'warning' : '',
        runStatus: nodeStatuses[node.nodeId] || '',
      },
    } satisfies FlowNode;
  });

  $: flowEdges = spec.edges.map((edge) => ({
    id: edge.edgeId,
    type: 'smoothstep',
    source: edge.sourceNodeId,
    target: edge.targetNodeId,
    sourceHandle: edge.sourcePort || 'output',
    targetHandle: edge.targetPort || 'input',
    selected: selectedEdgeId === edge.edgeId,
    animated: nodeStatuses[edge.sourceNodeId] === 'running',
    label: edge.condition ? 'CEL' : undefined,
    data: { condition: edge.condition },
    markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: selectedEdgeId === edge.edgeId ? '#2f5fd0' : '#73849a' },
    style: `stroke:${edgeColor(edge)};stroke-width:${selectedEdgeId === edge.edgeId ? 2 : 1.45}`,
    labelStyle: 'font-size:9px;font-weight:600;fill:#2f5fd0',
  } satisfies FlowEdge));

  function edgeColor(edge: WorkflowEdge): string {
    if (selectedEdgeId === edge.edgeId) return '#2f5fd0';
    if (nodeStatuses[edge.sourceNodeId] === 'succeeded') return '#40a267';
    if (nodeStatuses[edge.sourceNodeId] === 'failed') return '#b42318';
    if (edge.condition) return '#5374bd';
    return '#73849a';
  }

  function handleConnect(connection: Connection): void {
    if (!connection.source || !connection.target) return;
    dispatch('connect', {
      sourceNodeId: connection.source,
      sourcePort: connection.sourceHandle || 'output',
      targetNodeId: connection.target,
      targetPort: connection.targetHandle || 'input',
    });
  }

  function handleDragStop(event: { nodes: FlowNode[] }): void {
    dispatch('moveNodes', event.nodes.map((node) => ({
      nodeId: node.id,
      x: Math.round(node.position.x),
      y: Math.round(node.position.y),
    })));
  }

  function allowDrop(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('application/agent-compose-workflow-node')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }

  function handleDrop(event: DragEvent): void {
    const type = event.dataTransfer?.getData('application/agent-compose-workflow-node') || '';
    if (!type || !canvasRoot) return;
    event.preventDefault();
    const bounds = canvasRoot.getBoundingClientRect();
    dispatch('dropNode', {
      type,
      x: Math.round((event.clientX - bounds.left - viewport.x) / viewport.zoom),
      y: Math.round((event.clientY - bounds.top - viewport.y) / viewport.zoom),
    });
  }
</script>

<div
  class="workflow-canvas"
  bind:this={canvasRoot}
  role="application"
  aria-label="工作流编排画布"
  on:dragover={allowDrop}
  on:drop={handleDrop}
>
  <SvelteFlow
    bind:nodes={flowNodes}
    bind:edges={flowEdges}
    bind:viewport
    nodeTypes={customNodeTypes}
    fitView
    fitViewOptions={{ padding: 0.24, minZoom: 0.45, maxZoom: 1.25 }}
    minZoom={0.25}
    maxZoom={1.8}
    snapGrid={[16, 16]}
    connectionLineType={ConnectionLineType.SmoothStep}
    connectionLineStyle="stroke:#2f5fd0;stroke-width:1.6"
    defaultEdgeOptions={{ type: 'smoothstep' }}
    deleteKey={[]}
    onconnect={handleConnect}
    onnodeclick={({ node }) => dispatch('selectNode', node.id)}
    onedgeclick={({ edge }) => dispatch('selectEdge', edge.id)}
    onpaneclick={() => dispatch('clearSelection')}
    onnodedragstop={handleDragStop}
    proOptions={{ hideAttribution: true }}
  >
    <Background variant={BackgroundVariant.Dots} gap={18} size={1.1} patternColor="#cbd7e5" />
    <Controls position="bottom-left" showLock={false} />
    <MiniMap
      position="bottom-right"
      pannable
      zoomable
      nodeColor={(node) => node.data?.runStatus === 'succeeded' ? '#40a267' : node.data?.runStatus === 'failed' ? '#b42318' : '#6c8dcf'}
      nodeStrokeColor="#ffffff"
      maskColor="rgba(239, 244, 249, 0.72)"
    />
  </SvelteFlow>

  {#if !spec.nodes.length}
    <div class="canvas-empty">
      <strong>画布还是空的</strong>
      <span>从左侧选择节点，或拖到画布中。</span>
    </div>
  {/if}
</div>

<style>
  .workflow-canvas {
    position: relative;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    background: #f7f9fc;
  }

  .workflow-canvas:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: -2px;
  }

  .workflow-canvas :global(.svelte-flow__pane) { cursor: grab; }
  .workflow-canvas :global(.svelte-flow__pane.dragging) { cursor: grabbing; }
  .workflow-canvas :global(.svelte-flow__controls) {
    overflow: hidden;
    border: 1px solid var(--line-strong);
    border-radius: 6px;
    box-shadow: var(--shadow-md);
  }

  .workflow-canvas :global(.svelte-flow__controls-button) {
    width: 30px;
    height: 30px;
    border: 0;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
    background: #fff;
    color: var(--text);
  }

  .workflow-canvas :global(.svelte-flow__minimap) {
    width: 146px;
    height: 92px;
    overflow: hidden;
    border: 1px solid var(--line-strong);
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.92);
    box-shadow: var(--shadow-md);
  }

  .workflow-canvas :global(.svelte-flow__edge-path) {
    stroke-linecap: round;
  }

  .workflow-canvas :global(.svelte-flow__edge.animated path) {
    animation-duration: 1.2s;
  }

  .canvas-empty {
    position: absolute;
    inset: 50% auto auto 50%;
    z-index: 5;
    display: grid;
    gap: 5px;
    text-align: center;
    pointer-events: none;
    transform: translate(-50%, -50%);
  }

  .canvas-empty strong { font-size: 14px; }
  .canvas-empty span { color: var(--muted); font-size: 12px; }

  @media (max-width: 720px) {
    .workflow-canvas :global(.svelte-flow__minimap) { display: none; }
    .workflow-canvas :global(.svelte-flow__controls-button) { width: 38px; height: 38px; }
  }
</style>
