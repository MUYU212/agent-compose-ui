<script lang="ts">
  import ArrowLeftOutlined from '@ant-design/icons-svg/es/asn/ArrowLeftOutlined';
  import ApartmentOutlined from '@ant-design/icons-svg/es/asn/ApartmentOutlined';
  import BranchesOutlined from '@ant-design/icons-svg/es/asn/BranchesOutlined';
  import CheckCircleOutlined from '@ant-design/icons-svg/es/asn/CheckCircleOutlined';
  import CloseOutlined from '@ant-design/icons-svg/es/asn/CloseOutlined';
  import MenuOutlined from '@ant-design/icons-svg/es/asn/MenuOutlined';
  import PlayCircleOutlined from '@ant-design/icons-svg/es/asn/PlayCircleOutlined';
  import RedoOutlined from '@ant-design/icons-svg/es/asn/RedoOutlined';
  import SaveOutlined from '@ant-design/icons-svg/es/asn/SaveOutlined';
  import SettingOutlined from '@ant-design/icons-svg/es/asn/SettingOutlined';
  import UndoOutlined from '@ant-design/icons-svg/es/asn/UndoOutlined';
  import { graphlib, layout as dagreLayout } from '@dagrejs/dagre';
  import { createEventDispatcher, onDestroy, onMount, tick } from 'svelte';

  import AntIcon from '../AntIcon.svelte';
  import WorkflowCanvas from './WorkflowCanvas.svelte';
  import WorkflowInspector from './WorkflowInspector.svelte';
  import WorkflowNodePalette from './WorkflowNodePalette.svelte';
  import { listAgentDefinitions, type AgentDefinition } from '../../api/agents';
  import {
    followWorkflowRunEvents,
    getWorkflow,
    getWorkflowRun,
    listWorkflowNodeTypes,
    listWorkflowRuns,
    publishWorkflow,
    startWorkflowRun,
    stopWorkflowRun,
    updateWorkflowDraft,
    validateWorkflowDraft,
  } from '../../api/workflows';
  import type {
    JsonObject,
    JsonValue,
    WorkflowDetail,
    WorkflowNodeRun,
    WorkflowNodeTypeDescriptor,
    WorkflowRun,
    WorkflowSpec,
    WorkflowTriggerKind,
    WorkflowValidationIssue,
  } from '../../model/workflows';
  import {
    cloneWorkflowSpec,
    createWorkflowNode,
    defaultWorkflowSpec,
    isTriggerType,
    wouldCreateCycle,
  } from '../../model/workflows';

  export let workflowId = '';

  const dispatch = createEventDispatcher<{ back: void; changed: void; dirty: boolean; busy: boolean }>();
  let detail: WorkflowDetail | null = null;
  let spec: WorkflowSpec = defaultWorkflowSpec();
  let catalog: WorkflowNodeTypeDescriptor[] = [];
  let agents: AgentDefinition[] = [];
  let issues: WorkflowValidationIssue[] = [];
  let expectedSpecHash = '';
  let savedSignature = '';
  let loading = true;
  let error = '';
  let notice = '';
  let noticeKind: 'success' | 'warning' | 'error' = 'success';
  let action: '' | 'save' | 'validate' | 'publish' | 'run' | 'stop' = '';
  let selectedNodeId = '';
  let selectedEdgeId = '';
  let paletteOpen = true;
  let inspectorOpen = true;
  let inspectorTab: 'config' | 'run' = 'config';
  let activeRun: WorkflowRun | null = null;
  let nodeRuns: WorkflowNodeRun[] = [];
  let showRunDialog = false;
  let runInputText = '{\n  "message": ""\n}';
  let runTriggerNodeId = '';
  let runInputError = '';
  let runInputElement: HTMLTextAreaElement | null = null;
  let runDialogElement: HTMLDivElement | null = null;
  let runDialogOpener: HTMLElement | null = null;
  let history: WorkflowSpec[] = [];
  let historyIndex = -1;
  let eventAbort: AbortController | null = null;
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;
  let noticeTimer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  let dirtyTrackingReady = false;
  let reportedDirty = false;
  let reportedBusy = false;

  $: dirty = dirtyTrackingReady && signature(spec) !== savedSignature;
  $: nodeStatuses = Object.fromEntries(nodeRuns.map((item) => [item.nodeId, item.status]));
  $: publishedTriggers = (detail?.currentRevision?.spec?.triggers || []).filter((trigger) => (
    trigger.enabled
    && detail?.triggers.find((projection) => (
      projection.workflowRevision === detail?.summary.currentRevision
      && projection.triggerId === trigger.triggerId
    ))?.enabled !== false
  ));
  $: publishedManualTriggers = publishedTriggers.filter((item) => item.kind === 'manual');
  $: if (selectedNodeId && !spec.nodes.some((item) => item.nodeId === selectedNodeId)) selectedNodeId = '';
  $: if (selectedEdgeId && !spec.edges.some((item) => item.edgeId === selectedEdgeId)) selectedEdgeId = '';
  $: if (dirtyTrackingReady && dirty !== reportedDirty) {
    reportedDirty = dirty;
    dispatch('dirty', dirty);
  }
  $: if (Boolean(action) !== reportedBusy) {
    reportedBusy = Boolean(action);
    dispatch('busy', reportedBusy);
  }

  onMount(() => {
    void loadEditor();
    const compactMedia = window.matchMedia('(max-width: 1199px)');
    const syncCompactPanels = () => {
      if (compactMedia.matches && paletteOpen && inspectorOpen) paletteOpen = false;
    };
    syncCompactPanels();
    compactMedia.addEventListener('change', syncCompactPanels);
    const handleKeydown = (event: KeyboardEvent) => {
      if (showRunDialog && event.key === 'Escape') {
        event.preventDefault();
        closeRunDialog();
        return;
      }
      if (showRunDialog && event.key === 'Tab') {
        trapDialogFocus(event, runDialogElement);
        return;
      }
      if (action) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        event.shiftKey ? redo() : undo();
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveDraft();
      } else if (event.key === 'Backspace' || event.key === 'Delete') {
        if (selectedNodeId) {
          event.preventDefault();
          deleteNode(selectedNodeId);
        } else if (selectedEdgeId) {
          event.preventDefault();
          deleteEdge(selectedEdgeId);
        }
      }
    };
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('keydown', handleKeydown);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('keydown', handleKeydown);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      compactMedia.removeEventListener('change', syncCompactPanels);
    };
  });

  onDestroy(() => {
    disposed = true;
    eventAbort?.abort();
    if (refreshTimer) clearTimeout(refreshTimer);
    if (noticeTimer) clearTimeout(noticeTimer);
  });

  async function loadEditor(): Promise<void> {
    loading = true;
    error = '';
    try {
      const [nextDetail, nextCatalog, nextAgents, runsPage] = await Promise.all([
        getWorkflow(workflowId),
        listWorkflowNodeTypes(),
        listAgentDefinitions(),
        listWorkflowRuns({ workflowId, limit: 1 }),
      ]);
      if (disposed) return;
      detail = nextDetail;
      catalog = nextCatalog;
      agents = nextAgents;
      spec = cloneWorkflowSpec(nextDetail.draft?.spec || nextDetail.currentRevision?.spec || defaultWorkflowSpec(nextDetail.summary.name));
      expectedSpecHash = nextDetail.draft?.specHash || '';
      savedSignature = signature(spec);
      dirtyTrackingReady = true;
      history = [cloneWorkflowSpec(spec)];
      historyIndex = 0;
      const firstNode = spec.nodes[0];
      selectedNodeId = firstNode?.nodeId || '';
      runTriggerNodeId = spec.triggers.find((item) => item.kind === 'manual')?.nodeId || spec.triggers[0]?.nodeId || '';
      if (runsPage.items[0]) {
        await refreshRun(runsPage.items[0].runId);
        if (disposed) return;
        if (['queued', 'running', 'canceling'].includes(runsPage.items[0].status)) {
          void followRun(runsPage.items[0].runId);
        }
      }
    } catch (err) {
      if (disposed) return;
      error = err instanceof Error ? err.message : String(err);
    } finally {
      if (!disposed) loading = false;
    }
  }

  function signature(value: WorkflowSpec): string {
    return JSON.stringify(value);
  }

  function commitSpec(next: WorkflowSpec, record = true): void {
    if (action) return;
    const nextSignature = signature(next);
    if (nextSignature === signature(spec)) return;
    spec = cloneWorkflowSpec(next);
    if (!record) return;
    const base = history.slice(0, historyIndex + 1);
    base.push(cloneWorkflowSpec(next));
    history = base.slice(-80);
    historyIndex = history.length - 1;
  }

  function undo(): void {
    if (historyIndex <= 0) return;
    historyIndex -= 1;
    spec = cloneWorkflowSpec(history[historyIndex]);
  }

  function redo(): void {
    if (historyIndex >= history.length - 1) return;
    historyIndex += 1;
    spec = cloneWorkflowSpec(history[historyIndex]);
  }

  function goBack(): void {
    if (action) {
      showNotice('工作流操作正在进行，请等待完成后再返回列表。', 'warning');
      return;
    }
    if (dirty && !window.confirm('当前草稿尚未保存，确定返回列表吗？')) return;
    dispatch('back');
  }

  function selectNode(nodeId: string): void {
    selectedNodeId = nodeId;
    selectedEdgeId = '';
    inspectorOpen = true;
    inspectorTab = 'config';
    if (isCompactEditor()) paletteOpen = false;
  }

  function selectEdge(edgeId: string): void {
    selectedEdgeId = edgeId;
    selectedNodeId = '';
    inspectorOpen = true;
    inspectorTab = 'config';
    if (isCompactEditor()) paletteOpen = false;
  }

  function clearSelection(): void {
    selectedNodeId = '';
    selectedEdgeId = '';
  }

  function addNode(descriptor: WorkflowNodeTypeDescriptor, position?: { x: number; y: number }): void {
    const fallbackPosition = {
      x: 80 + (spec.nodes.length % 4) * 230,
      y: 80 + Math.floor(spec.nodes.length / 4) * 130,
    };
    const node = createWorkflowNode(descriptor, position || fallbackPosition);
    node.config = defaultConfig(node.type);
    const next = cloneWorkflowSpec(spec);
    next.nodes.push(node);
    if (descriptor.isTrigger && isTriggerType(node.type)) {
      next.triggers.push({
        triggerId: createId(node.type),
        nodeId: node.nodeId,
        name: node.name,
        kind: node.type as WorkflowTriggerKind,
        enabled: true,
        config: { ...node.config },
      });
    }
    commitSpec(next);
    selectNode(node.nodeId);
  }

  function defaultConfig(type: string): JsonObject {
    const defaults: Record<string, JsonObject> = {
      cron: { expression: '0 9 * * *', timezone: 'Asia/Shanghai' },
      interval: { interval_ms: 3_600_000 },
      command: { command: 'sh', args: ['-lc', 'echo ready'] },
      shell: { script: 'echo ready' },
      condition: { expression: 'true' },
      json_transform: { expression: 'trigger' },
      log: { level: 'info', message: '' },
      http: { method: 'GET', url: 'https://example.com' },
      capability: { capability_id: '', operation: '' },
      action: { provider: '', action: '' },
      publish_event: { topic: '' },
      event: { topic: '' },
    };
    return defaults[type] ? { ...defaults[type] } : {};
  }

  function connectNodes(connection: { sourceNodeId: string; sourcePort: string; targetNodeId: string; targetPort: string }): void {
    if (connection.sourceNodeId === connection.targetNodeId) {
      showNotice('节点不能连接到自己。', 'warning');
      return;
    }
    if (spec.edges.some((edge) => edge.sourceNodeId === connection.sourceNodeId && edge.targetNodeId === connection.targetNodeId)) {
      showNotice('这两个节点已经连接。', 'warning');
      return;
    }
    if (wouldCreateCycle(spec, connection.sourceNodeId, connection.targetNodeId)) {
      showNotice('V1 工作流不支持循环，该连线会形成环路。', 'error');
      return;
    }
    const next = cloneWorkflowSpec(spec);
    next.edges.push({
      edgeId: createId('edge'),
      sourceNodeId: connection.sourceNodeId,
      sourcePort: connection.sourcePort || 'output',
      targetNodeId: connection.targetNodeId,
      targetPort: connection.targetPort || 'input',
      condition: '',
    });
    commitSpec(next);
  }

  function moveNodes(moves: Array<{ nodeId: string; x: number; y: number }>): void {
    if (!moves.length) return;
    const moveMap = new Map(moves.map((item) => [item.nodeId, item]));
    const next = cloneWorkflowSpec(spec);
    for (const node of next.nodes) {
      const move = moveMap.get(node.nodeId);
      if (move) node.position = { x: move.x, y: move.y };
    }
    commitSpec(next);
  }

  function deleteNode(nodeId: string): void {
    if (!nodeId) return;
    const next = cloneWorkflowSpec(spec);
    next.nodes = next.nodes.filter((item) => item.nodeId !== nodeId);
    next.edges = next.edges.filter((item) => item.sourceNodeId !== nodeId && item.targetNodeId !== nodeId);
    next.triggers = next.triggers.filter((item) => item.nodeId !== nodeId);
    commitSpec(next);
    selectedNodeId = '';
    showNotice('节点已删除，可使用撤销恢复。', 'warning');
  }

  function deleteEdge(edgeId: string): void {
    if (!edgeId) return;
    const next = cloneWorkflowSpec(spec);
    next.edges = next.edges.filter((item) => item.edgeId !== edgeId);
    commitSpec(next);
    selectedEdgeId = '';
  }

  function autoArrange(): void {
    if (!spec.nodes.length) return;
    const graph = new graphlib.Graph().setDefaultEdgeLabel(() => ({}));
    graph.setGraph({ rankdir: 'LR', ranksep: 78, nodesep: 46, marginx: 38, marginy: 38 });
    for (const node of spec.nodes) graph.setNode(node.nodeId, { width: 196, height: 58 });
    for (const edge of spec.edges) graph.setEdge(edge.sourceNodeId, edge.targetNodeId);
    dagreLayout(graph);
    const next = cloneWorkflowSpec(spec);
    for (const node of next.nodes) {
      const placed = graph.node(node.nodeId);
      if (placed) node.position = { x: Math.round(placed.x - 98), y: Math.round(placed.y - 29) };
    }
    commitSpec(next);
    showNotice('已按执行方向重新排列节点。', 'success');
  }

  async function saveDraft(showSuccess = true): Promise<boolean> {
    if (!spec.name.trim()) {
      showNotice('请先填写工作流名称。', 'error');
      inspectorOpen = true;
      inspectorTab = 'config';
      clearSelection();
      return false;
    }
    if (!dirty) {
      if (showSuccess) showNotice('草稿已是最新状态。', 'success');
      return true;
    }
    action = 'save';
    const requestSpec = cloneWorkflowSpec(spec);
    const requestSignature = signature(requestSpec);
    try {
      const result = await updateWorkflowDraft(workflowId, requestSpec, expectedSpecHash);
      if (disposed) return false;
      const editorUnchanged = signature(spec) === requestSignature;
      const savedSpec = cloneWorkflowSpec(result.draft.spec);
      expectedSpecHash = result.draft.specHash;
      savedSignature = signature(savedSpec);
      if (editorUnchanged) {
        spec = savedSpec;
        if (historyIndex >= 0) {
          history = history.map((item, index) => index === historyIndex ? cloneWorkflowSpec(savedSpec) : item);
        }
      }
      issues = result.issues;
      if (detail) {
        detail = {
          ...detail,
          draft: result.draft,
          summary: {
            ...detail.summary,
            name: savedSpec.name,
            description: savedSpec.description,
            draftSpecHash: result.draft.specHash,
            nodeCount: savedSpec.nodes.length,
            triggerCount: savedSpec.triggers.length,
          },
        };
      }
      dispatch('changed');
      const caughtUp = signature(spec) === savedSignature;
      if (showSuccess) {
        showNotice(
          caughtUp ? (result.unchanged ? '草稿无变更。' : '草稿已保存。') : '已保存请求时的版本；后续编辑仍待保存。',
          caughtUp ? 'success' : 'warning',
        );
      }
      return caughtUp;
    } catch (err) {
      showNotice(err instanceof Error ? err.message : String(err), 'error');
      return false;
    } finally {
      action = '';
    }
  }

  async function validateDraft(): Promise<boolean> {
    action = 'validate';
    const candidate = cloneWorkflowSpec(spec);
    const candidateSignature = signature(candidate);
    try {
      const result = await validateWorkflowDraft(workflowId, candidate);
      if (disposed) return false;
      if (signature(spec) !== candidateSignature) {
        showNotice('校验期间草稿已变更，请重新校验最新内容。', 'warning');
        return false;
      }
      issues = result.issues;
      if (result.valid) {
        showNotice(`校验通过：${candidate.nodes.length} 个节点、${candidate.edges.length} 条连线。`, 'success');
      } else {
        showNotice(`发现 ${result.issues.filter((item) => item.severity === 'error').length} 个错误，请根据画布和属性面板修正。`, 'error');
        const firstIssue = result.issues.find((item) => item.nodeId || item.edgeId);
        if (firstIssue?.nodeId) selectNode(firstIssue.nodeId);
        else if (firstIssue?.edgeId) selectEdge(firstIssue.edgeId);
      }
      return result.valid;
    } catch (err) {
      showNotice(err instanceof Error ? err.message : String(err), 'error');
      return false;
    } finally {
      action = '';
    }
  }

  async function publishDraft(): Promise<void> {
    if (!(await saveDraft(false))) return;
    if (!(await validateDraft())) return;
    action = 'publish';
    try {
      const result = await publishWorkflow(workflowId, expectedSpecHash);
      if (disposed) return;
      issues = result.issues;
      if (!result.published && !result.unchanged) {
        const firstIssue = result.issues.find((item) => item.severity === 'error') || result.issues[0];
        showNotice(firstIssue?.message || '工作流未能发布，请重新校验引用和节点配置。', 'error');
        if (firstIssue?.nodeId) selectNode(firstIssue.nodeId);
        else if (firstIssue?.edgeId) selectEdge(firstIssue.edgeId);
        return;
      }
      const nextDetail = await getWorkflow(workflowId);
      if (disposed) return;
      detail = nextDetail;
      expectedSpecHash = nextDetail.draft?.specHash || expectedSpecHash;
      const revision = result.revision?.revision || result.workflow?.currentRevision || nextDetail.summary.currentRevision;
      const enabledSuffix = nextDetail.summary.enabled ? '' : '，当前仍为停用状态';
      showNotice(result.unchanged ? `当前内容已经发布${enabledSuffix}。` : `已发布 revision ${revision}${enabledSuffix}。`, 'success');
      dispatch('changed');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      action = '';
    }
  }

  function openRunDialog(event?: Event): void {
    if (!detail?.summary.currentRevision) {
      showNotice('请先发布工作流，运行只会绑定已发布版本。', 'warning');
      return;
    }
    if (!detail.summary.enabled) {
      showNotice('工作流当前已停用，请先返回列表启用后再运行。', 'warning');
      return;
    }
    if (!publishedTriggers.length) {
      showNotice('当前已发布版本没有已启用的触发节点。', 'error');
      return;
    }
    runDialogOpener = event?.currentTarget instanceof HTMLElement
      ? event.currentTarget
      : document.activeElement instanceof HTMLElement ? document.activeElement : null;
    runTriggerNodeId = publishedManualTriggers[0]?.nodeId || publishedTriggers[0]?.nodeId || '';
    runInputError = '';
    showRunDialog = true;
    void tick().then(() => runInputElement?.focus());
  }

  function closeRunDialog(): void {
    if (action === 'run') return;
    showRunDialog = false;
    restoreRunDialogFocus();
  }

  function restoreRunDialogFocus(): void {
    void tick().then(() => {
      if (!disposed && runDialogOpener?.isConnected) runDialogOpener.focus();
    });
  }

  function trapDialogFocus(event: KeyboardEvent, dialog: HTMLElement | null): void {
    if (!dialog) return;
    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    )).filter((element) => element.getClientRects().length > 0);
    if (!focusable.length) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !dialog.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }

  async function runWorkflow(): Promise<void> {
    let started = false;
    let input: JsonValue;
    try {
      input = JSON.parse(runInputText) as JsonValue;
    } catch (err) {
      runInputError = err instanceof Error ? err.message : '无效的 JSON';
      return;
    }
    action = 'run';
    runInputError = '';
    try {
      const result = await startWorkflowRun(workflowId, input, runTriggerNodeId, `ui-${createId('run')}`);
      if (disposed) return;
      activeRun = result.run;
      nodeRuns = [];
      showRunDialog = false;
      started = true;
      inspectorTab = 'run';
      inspectorOpen = true;
      if (isCompactEditor()) paletteOpen = false;
      showNotice(result.deduplicated ? '已返回同一幂等请求的运行。' : '工作流已开始运行。', 'success');
      void refreshRun(result.run.runId);
      void followRun(result.run.runId);
    } catch (err) {
      if (disposed) return;
      runInputError = err instanceof Error ? err.message : String(err);
    } finally {
      action = '';
      if (started) restoreRunDialogFocus();
    }
  }

  async function stopRun(runId: string): Promise<void> {
    if (!runId) return;
    action = 'stop';
    try {
      const result = await stopWorkflowRun(runId, '用户从工作流编辑器停止');
      activeRun = result.run;
      showNotice('已请求停止工作流。', 'warning');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      action = '';
    }
  }

  async function followRun(runId: string): Promise<void> {
    if (disposed) return;
    eventAbort?.abort();
    if (refreshTimer) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
    const controller = new AbortController();
    eventAbort = controller;
    let afterSequence = 0;
    let retryDelayMs = 500;
    while (!controller.signal.aborted && !disposed) {
      try {
        await followWorkflowRunEvents(runId, (event) => {
          afterSequence = Math.max(afterSequence, event.sequence);
          if (event.nodeId && event.nodeStatus !== 'unspecified') {
            const existing = nodeRuns.find((item) => item.nodeId === event.nodeId);
            if (existing) {
              nodeRuns = nodeRuns.map((item) => item.nodeId === event.nodeId ? { ...item, status: event.nodeStatus } : item);
            }
          }
          scheduleRunRefresh(runId);
        }, controller.signal, afterSequence);
        retryDelayMs = 500;
      } catch {
        if (controller.signal.aborted || disposed) return;
      }

      const latest = await refreshRun(runId);
      if (latest && isTerminalRun(latest)) return;
      if (controller.signal.aborted || disposed) return;
      await waitForRetry(retryDelayMs, controller.signal);
      retryDelayMs = Math.min(retryDelayMs * 2, 10_000);
    }
  }

  function scheduleRunRefresh(runId: string): void {
    if (refreshTimer) return;
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      if (!disposed) void refreshRun(runId);
    }, 250);
  }

  async function refreshRun(runId: string): Promise<WorkflowRun | null> {
    if (disposed) return null;
    try {
      const run = await getWorkflowRun(runId);
      if (disposed || (activeRun && activeRun.runId !== runId)) return null;
      activeRun = run.summary;
      nodeRuns = run.nodeRuns;
      return run.summary;
    } catch {
      return null;
    }
  }

  function isTerminalRun(run: WorkflowRun): boolean {
    return run.status === 'succeeded' || run.status === 'failed' || run.status === 'canceled';
  }

  function waitForRetry(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      if (signal.aborted) {
        resolve();
        return;
      }
      const timer = window.setTimeout(resolve, ms);
      signal.addEventListener('abort', () => {
        window.clearTimeout(timer);
        resolve();
      }, { once: true });
    });
  }

  function showNotice(text: string, kind: 'success' | 'warning' | 'error'): void {
    notice = text;
    noticeKind = kind;
    if (noticeTimer) clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice = ''; }, kind === 'error' ? 7000 : 3500);
  }

  function createId(prefix: string): string {
    const suffix = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 10)
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    return `${prefix}-${suffix}`;
  }

  function isCompactEditor(): boolean {
    return typeof window !== 'undefined' && window.innerWidth < 1200;
  }
</script>

<section class="workflow-editor-shell" inert={showRunDialog}>
  {#if loading}
    <div class="editor-loading">
      <span></span>
      <p>正在加载工作流…</p>
    </div>
  {:else if error && !detail}
    <div class="editor-error">
      <strong>工作流无法打开</strong>
      <span>{error}</span>
      <button type="button" on:click={goBack}>返回列表</button>
    </div>
  {:else}
    <header class="editor-toolbar">
      <div class="toolbar-leading">
        <button class="icon-tool" type="button" title="返回工作流列表" aria-label="返回工作流列表" on:click={goBack}>
          <AntIcon definition={ArrowLeftOutlined} />
        </button>
        <div class="editor-title">
          <strong>{spec.name || '未命名工作流'}</strong>
          <span>
            {detail?.summary.currentRevision ? `revision ${detail.summary.currentRevision}` : '未发布'}
            · {dirty ? '有未保存更改' : '草稿已保存'}
          </span>
        </div>
      </div>

      <div class="toolbar-center">
        <button class="icon-tool panel-toggle" class:active={paletteOpen} type="button" title="节点库" aria-label="节点库" aria-expanded={paletteOpen} aria-controls="workflow-node-palette" on:click={() => { paletteOpen = !paletteOpen; if (paletteOpen && isCompactEditor()) inspectorOpen = false; }}>
          <AntIcon definition={MenuOutlined} />
        </button>
        <button class="tool-command" type="button" title="自动排列" on:click={autoArrange}>
          <AntIcon definition={BranchesOutlined} /><span>排列</span>
        </button>
        <button class="icon-tool" type="button" title="撤销" aria-label="撤销" disabled={historyIndex <= 0} on:click={undo}>
          <AntIcon definition={UndoOutlined} />
        </button>
        <button class="icon-tool" type="button" title="重做" aria-label="重做" disabled={historyIndex >= history.length - 1} on:click={redo}>
          <AntIcon definition={RedoOutlined} />
        </button>
        <button class="icon-tool panel-toggle" class:active={inspectorOpen} type="button" title="属性面板" aria-label="属性面板" aria-expanded={inspectorOpen} aria-controls="workflow-inspector" on:click={() => { inspectorOpen = !inspectorOpen; if (inspectorOpen && isCompactEditor()) paletteOpen = false; }}>
          <AntIcon definition={SettingOutlined} />
        </button>
      </div>

      <div class="toolbar-actions">
        <button class="tool-command" type="button" title="保存草稿" aria-label="保存草稿" disabled={Boolean(action)} on:click={() => saveDraft()}>
          <AntIcon definition={SaveOutlined} /><span>{action === 'save' ? '保存中' : '保存'}</span>
        </button>
        <button class="tool-command" type="button" title="校验工作流" aria-label="校验工作流" disabled={Boolean(action)} on:click={validateDraft}>
          <AntIcon definition={CheckCircleOutlined} /><span>{action === 'validate' ? '校验中' : '校验'}</span>
        </button>
        <button class="tool-command primary" type="button" title="发布工作流" aria-label="发布工作流" disabled={Boolean(action)} on:click={publishDraft}>
          <AntIcon definition={ApartmentOutlined} /><span>{action === 'publish' ? '发布中' : '发布'}</span>
        </button>
        <button class="tool-command run-button" type="button" title="运行工作流" aria-label="运行工作流" disabled={Boolean(action)} on:click={openRunDialog}>
          <AntIcon definition={PlayCircleOutlined} /><span>运行</span>
        </button>
      </div>
    </header>

    {#if notice}
      <div class="editor-notice" data-kind={noticeKind} role={noticeKind === 'error' ? 'alert' : 'status'}>
        <span>{notice}</span>
        <button type="button" title="关闭" aria-label="关闭" on:click={() => { notice = ''; }}><AntIcon definition={CloseOutlined} /></button>
      </div>
    {:else if activeRun && ['queued', 'running', 'canceling'].includes(activeRun.status) && dirty}
      <div class="editor-notice" data-kind="warning" role="status">
        <span>当前运行绑定 revision {activeRun.workflowRevision}；继续编辑草稿不会改变该运行。</span>
      </div>
    {/if}

    <div
      class="editor-workspace"
      inert={Boolean(action)}
      aria-busy={Boolean(action)}
      class:palette-open={paletteOpen}
      class:inspector-open={inspectorOpen}
      class:has-notice={Boolean(notice) || Boolean(activeRun && ['queued', 'running', 'canceling'].includes(activeRun.status) && dirty)}
    >
      <WorkflowNodePalette
        {catalog}
        collapsed={!paletteOpen}
        on:add={(event) => addNode(event.detail)}
        on:close={() => { paletteOpen = false; }}
      />
      <WorkflowCanvas
        {spec}
        {catalog}
        {issues}
        {selectedNodeId}
        {selectedEdgeId}
        {nodeStatuses}
        on:selectNode={(event) => selectNode(event.detail)}
        on:selectEdge={(event) => selectEdge(event.detail)}
        on:clearSelection={clearSelection}
        on:moveNodes={(event) => moveNodes(event.detail)}
        on:connect={(event) => connectNodes(event.detail)}
        on:deleteNode={(event) => deleteNode(event.detail)}
        on:deleteEdge={(event) => deleteEdge(event.detail)}
        on:dropNode={(event) => {
          const descriptor = catalog.find((item) => item.type === event.detail.type);
          if (descriptor) addNode(descriptor, { x: event.detail.x, y: event.detail.y });
        }}
      />
      <WorkflowInspector
        {spec}
        {catalog}
        {agents}
        {issues}
        {selectedNodeId}
        {selectedEdgeId}
        bind:activeTab={inspectorTab}
        {activeRun}
        {nodeRuns}
        open={inspectorOpen}
        on:change={(event) => commitSpec(event.detail)}
        on:deleteNode={(event) => deleteNode(event.detail)}
        on:deleteEdge={(event) => deleteEdge(event.detail)}
        on:selectNode={(event) => selectNode(event.detail)}
        on:stopRun={(event) => stopRun(event.detail)}
        on:close={() => { inspectorOpen = false; }}
      />
    </div>

    <footer class="editor-runbar">
      <div>
        <span class="run-indicator" data-status={activeRun?.status || 'idle'}></span>
        <strong>{activeRun ? `运行 ${activeRun.runId.slice(0, 10)}` : '未运行'}</strong>
        {#if activeRun}<span>{activeRun.status} · revision {activeRun.workflowRevision}</span>{/if}
      </div>
      <div>
        <span>{spec.nodes.length} 节点</span>
        <span>{spec.edges.length} 连线</span>
        {#if activeRun}<span>{activeRun.completedNodeCount}/{activeRun.totalNodeCount}</span>{/if}
      </div>
    </footer>
  {/if}
</section>

{#if showRunDialog}
  <div class="workflow-modal-mask" role="presentation" on:click={(event) => { if (event.target === event.currentTarget) closeRunDialog(); }}>
    <div bind:this={runDialogElement} class="workflow-run-dialog" role="dialog" aria-modal="true" aria-labelledby="run-dialog-title" aria-busy={action === 'run'}>
      <header>
        <div>
          <span>revision {detail?.summary.currentRevision || '-'}</span>
          <h2 id="run-dialog-title">手动运行 {spec.name}</h2>
        </div>
        <button class="icon-tool" type="button" title="关闭" aria-label="关闭" disabled={action === 'run'} on:click={closeRunDialog}><AntIcon definition={CloseOutlined} /></button>
      </header>
      <div class="run-dialog-body">
        {#if dirty}
          <div class="run-version-note">画布有未发布更改，本次将运行已发布的 revision {detail?.summary.currentRevision}。</div>
        {/if}
        <label>
          <span>触发节点</span>
          <select bind:value={runTriggerNodeId}>
            {#each publishedTriggers as trigger}
              <option value={trigger.nodeId}>{trigger.name} · {trigger.nodeId}</option>
            {/each}
          </select>
        </label>
        <label>
          <span>输入 JSON</span>
          <textarea
            bind:this={runInputElement}
            bind:value={runInputText}
            spellcheck="false"
            aria-invalid={Boolean(runInputError)}
            aria-describedby={runInputError ? 'run-input-error' : undefined}
          ></textarea>
        </label>
        {#if runInputError}<div id="run-input-error" class="run-input-error" role="alert">{runInputError}</div>{/if}
      </div>
      <footer>
        <button type="button" disabled={action === 'run'} on:click={closeRunDialog}>取消</button>
        <button class="primary" type="button" disabled={action === 'run'} on:click={runWorkflow}>
          {action === 'run' ? '启动中…' : '开始运行'}
        </button>
      </footer>
    </div>
  </div>
{/if}

<style>
  .workflow-editor-shell {
    min-width: 0;
    min-height: 620px;
    height: 100%;
    display: grid;
    grid-template-rows: 50px auto minmax(0, 1fr) 34px;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #fff;
    box-shadow: var(--shadow-lg);
  }

  .editor-loading,
  .editor-error {
    grid-row: 1 / -1;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 9px;
    padding: 24px;
    text-align: center;
  }

  .editor-loading span {
    width: 26px;
    height: 26px;
    border: 2px solid #d9e3ef;
    border-top-color: var(--primary);
    border-radius: 50%;
    animation: editor-spin 0.8s linear infinite;
  }

  .editor-loading p,
  .editor-error span { margin: 0; color: var(--muted); font-size: 12px; }
  .editor-error strong { font-size: 15px; }

  .editor-toolbar {
    grid-row: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(220px, 1fr) auto minmax(300px, 1fr);
    align-items: center;
    gap: 10px;
    padding: 7px 9px;
    border-bottom: 1px solid var(--line);
    background: rgba(255, 255, 255, 0.98);
  }

  .toolbar-leading,
  .toolbar-center,
  .toolbar-actions {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .toolbar-actions { justify-content: flex-end; }
  .editor-title { min-width: 0; display: grid; gap: 0; margin-left: 3px; }
  .editor-title strong,
  .editor-title span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .editor-title strong { font-size: 12px; line-height: 17px; }
  .editor-title span { color: var(--muted); font-size: 9px; line-height: 14px; }

  .icon-tool,
  .tool-command {
    min-height: 34px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 6px 9px;
    box-shadow: none;
    font-size: 11px;
  }

  .icon-tool { width: 34px; padding: 0; }
  .icon-tool :global(svg),
  .tool-command :global(svg),
  .editor-notice :global(svg) {
    width: 13px;
    height: 13px;
    fill: currentColor;
  }

  .panel-toggle.active { border-color: #9ab1df; background: var(--primary-weak); color: var(--primary); }
  .tool-command.primary { color: #fff; }
  .run-button { border-color: #9ecbae; color: #16753b; background: #f3fbf5; }
  .run-button:hover { border-color: #5bab77; background: #ebf8ef; }

  .editor-notice {
    grid-row: 2;
    min-width: 0;
    min-height: 28px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 4px 10px;
    border-bottom: 1px solid #f0d5a8;
    background: #fff8e9;
    color: #8c5a10;
    font-size: 10px;
    line-height: 17px;
  }

  .editor-notice[data-kind='success'] { border-color: #b9dfc7; background: #effaf3; color: #176d38; }
  .editor-notice[data-kind='error'] { border-color: #f0c5c0; background: #fff1ef; color: var(--danger); }
  .editor-notice span { min-width: 0; overflow-wrap: anywhere; }
  .editor-notice button { width: 24px; height: 24px; min-height: 24px; padding: 0; border: 0; background: transparent; color: currentColor; }

  .editor-workspace {
    grid-row: 3;
    position: relative;
    min-width: 0;
    min-height: 0;
    display: grid;
    --palette-width: 220px;
    --inspector-width: 340px;
    grid-template-columns: var(--palette-width) minmax(0, 1fr) var(--inspector-width);
    overflow: hidden;
  }

  .editor-workspace:not(.palette-open) { --palette-width: 0px; }
  .editor-workspace:not(.inspector-open) { --inspector-width: 0px; }
  .editor-workspace :global(.node-palette) { grid-column: 1; }
  .editor-workspace :global(.workflow-canvas) { grid-column: 2; }
  .editor-workspace :global(.workflow-inspector) { grid-column: 3; }
  .editor-workspace:not(.palette-open) :global(.node-palette) { display: none; }
  .editor-workspace:not(.inspector-open) :global(.workflow-inspector) { display: none; }

  .editor-runbar {
    grid-row: 4;
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 5px 10px;
    border-top: 1px solid var(--line);
    background: #fff;
    color: var(--muted);
    font-size: 9px;
  }

  .editor-runbar > div { min-width: 0; display: flex; align-items: center; gap: 8px; }
  .editor-runbar strong { overflow: hidden; color: var(--text); font-family: var(--mono); font-size: 9px; text-overflow: ellipsis; white-space: nowrap; }
  .run-indicator { width: 7px; height: 7px; flex: 0 0 7px; border-radius: 50%; background: #a1adbc; }
  .run-indicator[data-status='running'] { background: var(--primary); animation: run-pulse 1.6s ease-in-out infinite; }
  .run-indicator[data-status='succeeded'] { background: var(--success-solid); }
  .run-indicator[data-status='failed'] { background: var(--danger-solid); }
  .run-indicator[data-status='canceling'] { background: #d97706; }

  .workflow-modal-mask {
    position: fixed;
    inset: 0;
    z-index: 90;
    display: grid;
    place-items: center;
    padding: 16px;
    background: rgba(12, 20, 28, 0.48);
  }

  .workflow-run-dialog {
    width: min(100%, 560px);
    max-height: min(760px, calc(100dvh - 32px));
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    overflow: hidden;
    border: 1px solid var(--line-strong);
    border-radius: 8px;
    background: #fff;
    box-shadow: 0 24px 70px rgba(12, 20, 28, 0.24);
  }

  .workflow-run-dialog > header,
  .workflow-run-dialog > footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--line);
  }

  .workflow-run-dialog > footer { justify-content: flex-end; border-top: 1px solid var(--line); border-bottom: 0; }
  .workflow-run-dialog header span { color: var(--muted); font-family: var(--mono); font-size: 9px; }
  .workflow-run-dialog h2 { margin: 2px 0 0; font-size: 15px; }
  .run-dialog-body { min-height: 0; display: grid; gap: 12px; overflow: auto; padding: 14px; }
  .run-dialog-body label { display: grid; gap: 6px; }
  .run-dialog-body label > span { font-size: 11px; font-weight: 600; }
  .run-dialog-body textarea { min-height: 240px; font-size: 12px; }
  .run-version-note { padding: 8px 9px; border: 1px solid #f0d5a8; border-radius: 6px; background: #fff8e9; color: #8c5a10; font-size: 10px; }
  .run-input-error { color: var(--danger); font-size: 10px; }

  @keyframes editor-spin { to { transform: rotate(360deg); } }
  @keyframes run-pulse { 50% { opacity: 0.35; } }

  @media (max-width: 1199px) {
    .editor-workspace { grid-template-columns: minmax(0, 1fr); }
    .editor-workspace :global(.workflow-canvas) { grid-column: 1; }
  }

  @media (max-width: 900px) {
    .workflow-editor-shell {
      min-height: 0;
      grid-template-rows: 88px auto minmax(0, 1fr) 34px;
      border-radius: 0;
    }
    .editor-toolbar { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'leading actions' 'center center'; min-height: 88px; }
    .toolbar-leading { grid-area: leading; }
    .toolbar-center { grid-area: center; justify-content: center; }
    .toolbar-actions { grid-area: actions; }
    .tool-command span { display: none; }
    .tool-command { width: 36px; padding: 0; }
    .editor-workspace { min-height: 540px; }
  }

  @media (max-width: 520px) {
    .editor-title span { display: none; }
    .editor-toolbar { gap: 4px; padding-inline: 6px; }
    .toolbar-center { justify-content: flex-start; overflow-x: auto; }
    .toolbar-actions { gap: 3px; }
    .icon-tool,
    .tool-command { width: 38px; min-height: 38px; }
    .editor-runbar > div:last-child span:nth-child(-n + 2) { display: none; }
  }

  @media (prefers-reduced-motion: reduce) {
    .editor-loading span,
    .run-indicator[data-status='running'] { animation: none; }
  }
</style>
