<script lang="ts">
  import CloseOutlined from '@ant-design/icons-svg/es/asn/CloseOutlined';
  import DeleteOutlined from '@ant-design/icons-svg/es/asn/DeleteOutlined';
  import StopOutlined from '@ant-design/icons-svg/es/asn/StopOutlined';
  import { createEventDispatcher } from 'svelte';

  import AntIcon from '../AntIcon.svelte';
  import WorkflowSchemaField from './WorkflowSchemaField.svelte';
  import type { AgentDefinition } from '../../api/agents';
  import type {
    JsonObject,
    JsonValue,
    WorkflowNode,
    WorkflowNodeRun,
    WorkflowNodeTypeDescriptor,
    WorkflowRun,
    WorkflowSpec,
    WorkflowValidationIssue,
  } from '../../model/workflows';
  import { cloneWorkflowSpec, nodeTypeLabel } from '../../model/workflows';
  import { formatBeijingTime } from '../../time';

  export let spec: WorkflowSpec;
  export let catalog: WorkflowNodeTypeDescriptor[] = [];
  export let agents: AgentDefinition[] = [];
  export let issues: WorkflowValidationIssue[] = [];
  export let selectedNodeId = '';
  export let selectedEdgeId = '';
  export let activeTab: 'config' | 'run' = 'config';
  export let activeRun: WorkflowRun | null = null;
  export let nodeRuns: WorkflowNodeRun[] = [];
  export let open = true;

  const dispatch = createEventDispatcher<{
    change: WorkflowSpec;
    deleteNode: string;
    deleteEdge: string;
    selectNode: string;
    stopRun: string;
    close: void;
  }>();

  $: selectedNode = spec.nodes.find((item) => item.nodeId === selectedNodeId) || null;
  $: selectedEdge = spec.edges.find((item) => item.edgeId === selectedEdgeId) || null;
  $: descriptor = selectedNode
    ? catalog.find((item) => item.type === selectedNode?.type && item.version === selectedNode?.version)
      || catalog.find((item) => item.type === selectedNode?.type)
      || null
    : null;
  $: configSchema = descriptor?.configSchema || {};
  $: configProperties = objectValue(configSchema.properties);
  $: requiredConfig = Array.isArray(configSchema.required) ? configSchema.required.map(String) : [];
  $: trigger = selectedNode ? spec.triggers.find((item) => item.nodeId === selectedNode?.nodeId) || null : null;
  $: visibleIssues = selectedNode
    ? issues.filter((item) => item.nodeId === selectedNode?.nodeId)
    : selectedEdge
      ? issues.filter((item) => item.edgeId === selectedEdge?.edgeId)
      : issues;

  function objectValue(value: JsonValue | undefined): JsonObject {
    if (!value || Array.isArray(value) || typeof value !== 'object') return {};
    return value;
  }

  function updateWorkflow(patch: Partial<Pick<WorkflowSpec, 'name' | 'description'>>): void {
    dispatch('change', { ...cloneWorkflowSpec(spec), ...patch });
  }

  function updateSettings(patch: Partial<WorkflowSpec['settings']>): void {
    const next = cloneWorkflowSpec(spec);
    next.settings = { ...next.settings, ...patch };
    dispatch('change', next);
  }

  function updateNode(patch: Partial<WorkflowNode>): void {
    if (!selectedNode) return;
    const next = cloneWorkflowSpec(spec);
    const index = next.nodes.findIndex((item) => item.nodeId === selectedNode?.nodeId);
    if (index < 0) return;
    next.nodes[index] = { ...next.nodes[index], ...patch };
    dispatch('change', next);
  }

  function updateConfig(fieldName: string, value: unknown): void {
    if (!selectedNode) return;
    const config = { ...selectedNode.config };
    if (value === undefined || value === '') {
      delete config[fieldName];
    } else {
      config[fieldName] = value as JsonValue;
    }
    const next = cloneWorkflowSpec(spec);
    const index = next.nodes.findIndex((item) => item.nodeId === selectedNode?.nodeId);
    if (index < 0) return;
    next.nodes[index].config = config;
    const triggerIndex = next.triggers.findIndex((item) => item.nodeId === selectedNode?.nodeId);
    if (triggerIndex >= 0) next.triggers[triggerIndex].config = { ...config };
    dispatch('change', next);
  }

  function updateTrigger(patch: Partial<NonNullable<typeof trigger>>): void {
    if (!trigger) return;
    const next = cloneWorkflowSpec(spec);
    const index = next.triggers.findIndex((item) => item.triggerId === trigger?.triggerId);
    if (index < 0) return;
    next.triggers[index] = { ...next.triggers[index], ...patch };
    dispatch('change', next);
  }

  function addBinding(): void {
    if (!selectedNode) return;
    const bindings = { ...selectedNode.inputBindings };
    let index = Object.keys(bindings).length + 1;
    let key = `input_${index}`;
    while (bindings[key] !== undefined) {
      index += 1;
      key = `input_${index}`;
    }
    bindings[key] = '';
    updateNode({ inputBindings: bindings });
  }

  function updateBinding(previousKey: string, nextKey: string, expression: string): void {
    if (!selectedNode) return;
    const bindings: Record<string, string> = {};
    for (const [key, value] of Object.entries(selectedNode.inputBindings)) {
      if (key === previousKey) {
        const normalized = nextKey.trim() || previousKey;
        bindings[normalized] = expression;
      } else {
        bindings[key] = value;
      }
    }
    updateNode({ inputBindings: bindings });
  }

  function removeBinding(key: string): void {
    if (!selectedNode) return;
    const bindings = { ...selectedNode.inputBindings };
    delete bindings[key];
    updateNode({ inputBindings: bindings });
  }

  function updateEdgeCondition(condition: string): void {
    if (!selectedEdge) return;
    const next = cloneWorkflowSpec(spec);
    const index = next.edges.findIndex((item) => item.edgeId === selectedEdge?.edgeId);
    if (index < 0) return;
    next.edges[index].condition = condition;
    dispatch('change', next);
  }

  function formatOutput(value: JsonValue, raw: string): string {
    if (raw) return raw;
    if (value === null || value === undefined) return '';
    return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  }

  function runStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      queued: '排队中', running: '执行中', canceling: '停止中', succeeded: '已成功',
      failed: '失败', canceled: '已取消', blocked: '等待中', ready: '就绪',
      retry_wait: '等待重试', skipped: '已跳过',
    };
    return labels[status] || status || '未运行';
  }
</script>

<aside id="workflow-inspector" class="workflow-inspector" class:open aria-label="工作流检查器">
  <header class="inspector-tabs">
    <div role="tablist" aria-label="工作流面板">
      <button class:active={activeTab === 'config'} type="button" role="tab" aria-selected={activeTab === 'config'} on:click={() => { activeTab = 'config'; }}>属性</button>
      <button class:active={activeTab === 'run'} type="button" role="tab" aria-selected={activeTab === 'run'} on:click={() => { activeTab = 'run'; }}>
        运行结果
        {#if activeRun}<span class="tab-count">{activeRun.completedNodeCount}/{activeRun.totalNodeCount}</span>{/if}
      </button>
    </div>
    <button class="inspector-close" type="button" title="关闭面板" aria-label="关闭面板" on:click={() => dispatch('close')}>
      <AntIcon definition={CloseOutlined} />
    </button>
  </header>

  {#if activeTab === 'config'}
    <div class="inspector-scroll">
      {#if selectedNode}
        <section class="inspector-section section-heading">
          <div>
            <span class="section-kicker">{nodeTypeLabel(selectedNode.type)}</span>
            <h2>{selectedNode.name}</h2>
          </div>
          <button class="icon-danger" type="button" title="删除节点" aria-label="删除节点" on:click={() => dispatch('deleteNode', selectedNode?.nodeId || '')}>
            <AntIcon definition={DeleteOutlined} />
          </button>
        </section>

        {#if visibleIssues.length}
          <section class="issue-list">
            {#each visibleIssues as issue}
              <button type="button" class="issue-row" data-severity={issue.severity}>
                <strong>{issue.severity === 'error' ? '错误' : '提示'}</strong>
                <span>{issue.message}</span>
              </button>
            {/each}
          </section>
        {/if}

        <section class="inspector-section form-grid">
          <label>
            <span>节点名称</span>
            <input value={selectedNode.name} on:input={(event) => updateNode({ name: event.currentTarget.value })} />
          </label>
          <label>
            <span>节点 ID</span>
            <input value={selectedNode.nodeId} readonly />
          </label>
          <div class="node-meta-row">
            <span>{selectedNode.type}@{selectedNode.version}</span>
            {#if descriptor?.hasSideEffects}<span class="meta-warning">有副作用</span>{/if}
            {#if descriptor?.requiresSandbox}<span>需要沙箱</span>{/if}
          </div>
        </section>

        {#if Object.keys(configProperties).length}
          <section class="inspector-section">
            <div class="section-title">
              <h3>节点配置</h3>
              <span>来自节点类型契约</span>
            </div>
            <div class="schema-fields">
              {#each Object.entries(configProperties) as [fieldName, fieldSchema] (fieldName)}
                <WorkflowSchemaField
                  {fieldName}
                  schema={objectValue(fieldSchema)}
                  value={selectedNode.config[fieldName]}
                  required={requiredConfig.includes(fieldName)}
                  {agents}
                  on:change={(event) => updateConfig(fieldName, event.detail)}
                />
              {/each}
            </div>
          </section>
        {/if}

        {#if trigger}
          <section class="inspector-section">
            <div class="section-title"><h3>触发器</h3><span>发布后生效</span></div>
            <div class="form-grid">
              <label>
                <span>显示名称</span>
                <input value={trigger.name} on:input={(event) => updateTrigger({ name: event.currentTarget.value })} />
              </label>
              <label class="toggle-row">
                <input type="checkbox" checked={trigger.enabled} on:change={(event) => updateTrigger({ enabled: event.currentTarget.checked })} />
                <span>发布时启用该触发器</span>
              </label>
            </div>
          </section>
        {/if}

        {#if !descriptor?.isTrigger}
          <section class="inspector-section">
            <div class="section-title">
              <h3>输入映射</h3>
              <button type="button" on:click={addBinding}>+添加</button>
            </div>
            <div class="binding-list">
              {#each Object.entries(selectedNode.inputBindings) as [key, expression] (key)}
                <div class="binding-row">
                  <input class="binding-key" value={key} aria-label="输入字段" on:change={(event) => updateBinding(key, event.currentTarget.value, expression)} />
                  <textarea value={expression} aria-label="CEL 表达式" placeholder="trigger.input 或 nodes.previous.output" on:input={(event) => updateBinding(key, key, event.currentTarget.value)}></textarea>
                  <button type="button" title="删除映射" aria-label="删除映射" on:click={() => removeBinding(key)}>×</button>
                </div>
              {/each}
              {#if !Object.keys(selectedNode.inputBindings).length}
                <p class="section-empty">当前节点直接使用上游输出。</p>
              {/if}
            </div>
            <label class="single-expression">
              <span>完整输入表达式</span>
              <textarea value={selectedNode.inputExpression} placeholder="用于标量或数组输入" on:input={(event) => updateNode({ inputExpression: event.currentTarget.value })}></textarea>
            </label>
          </section>

          <section class="inspector-section">
            <div class="section-title"><h3>运行策略</h3><span>高级</span></div>
            <div class="form-grid two-columns">
              <label>
                <span>超时（秒）</span>
                <input type="number" min="0" value={Math.round(selectedNode.timeoutMs / 1000)} on:input={(event) => updateNode({ timeoutMs: Math.max(0, Number(event.currentTarget.value) * 1000) })} />
              </label>
              <label>
                <span>最多尝试</span>
                <input type="number" min="1" max="20" value={selectedNode.retry.maxAttempts} disabled={!descriptor?.supportsRetries} on:input={(event) => updateNode({ retry: { ...selectedNode.retry, maxAttempts: Math.max(1, Number(event.currentTarget.value)) } })} />
              </label>
              <label>
                <span>失败策略</span>
                <select value={selectedNode.failurePolicy} on:change={(event) => updateNode({ failurePolicy: event.currentTarget.value as WorkflowNode['failurePolicy'] })}>
                  <option value="fail_workflow">终止工作流</option>
                  <option value="continue">继续下游</option>
                </select>
              </label>
              <label>
                <span>沙箱组</span>
                <input value={selectedNode.sandboxGroup} disabled={!descriptor?.requiresSandbox} placeholder="可选" on:input={(event) => updateNode({ sandboxGroup: event.currentTarget.value })} />
              </label>
            </div>
          </section>
        {/if}
      {:else if selectedEdge}
        <section class="inspector-section section-heading">
          <div>
            <span class="section-kicker">连线</span>
            <h2>{selectedEdge.sourceNodeId} → {selectedEdge.targetNodeId}</h2>
          </div>
          <button class="icon-danger" type="button" title="删除连线" aria-label="删除连线" on:click={() => dispatch('deleteEdge', selectedEdge?.edgeId || '')}>
            <AntIcon definition={DeleteOutlined} />
          </button>
        </section>
        <section class="inspector-section form-grid">
          <label>
            <span>源端口</span>
            <input value={`${selectedEdge.sourceNodeId}.${selectedEdge.sourcePort}`} readonly />
          </label>
          <label>
            <span>目标端口</span>
            <input value={`${selectedEdge.targetNodeId}.${selectedEdge.targetPort}`} readonly />
          </label>
          <label>
            <span>边条件（CEL）</span>
            <textarea value={selectedEdge.condition} placeholder="留空表示始终活跃" on:input={(event) => updateEdgeCondition(event.currentTarget.value)}></textarea>
          </label>
        </section>
      {:else}
        <section class="inspector-section section-heading">
          <div>
            <span class="section-kicker">工作流</span>
            <h2>{spec.name}</h2>
          </div>
        </section>

        {#if visibleIssues.length}
          <section class="issue-list">
            {#each visibleIssues.slice(0, 12) as issue}
              <button type="button" class="issue-row" data-severity={issue.severity} on:click={() => issue.nodeId && dispatch('selectNode', issue.nodeId)}>
                <strong>{issue.severity === 'error' ? '错误' : '提示'}</strong>
                <span>{issue.message}</span>
              </button>
            {/each}
          </section>
        {/if}

        <section class="inspector-section form-grid">
          <label>
            <span>名称</span>
            <input value={spec.name} on:input={(event) => updateWorkflow({ name: event.currentTarget.value })} />
          </label>
          <label>
            <span>描述</span>
            <textarea value={spec.description} on:input={(event) => updateWorkflow({ description: event.currentTarget.value })}></textarea>
          </label>
        </section>
        <section class="inspector-section">
          <div class="section-title"><h3>运行设置</h3><span>工作流级</span></div>
          <div class="form-grid two-columns">
            <label>
              <span>并发策略</span>
              <select value={spec.settings.concurrencyPolicy} on:change={(event) => updateSettings({ concurrencyPolicy: event.currentTarget.value as WorkflowSpec['settings']['concurrencyPolicy'] })}>
                <option value="serial">同一工作流串行</option>
                <option value="parallel">允许多运行并行</option>
              </select>
            </label>
            <label>
              <span>单运行并行节点</span>
              <input type="number" min="1" max="64" value={spec.settings.maxParallelNodes} on:input={(event) => updateSettings({ maxParallelNodes: Math.max(1, Number(event.currentTarget.value)) })} />
            </label>
            <label>
              <span>默认超时（秒）</span>
              <input type="number" min="1" value={Math.round(spec.settings.defaultNodeTimeoutMs / 1000)} on:input={(event) => updateSettings({ defaultNodeTimeoutMs: Math.max(1000, Number(event.currentTarget.value) * 1000) })} />
            </label>
            <label>
              <span>事件链深度</span>
              <input type="number" min="1" max="64" value={spec.settings.maxEventChainDepth} on:input={(event) => updateSettings({ maxEventChainDepth: Math.max(1, Number(event.currentTarget.value)) })} />
            </label>
          </div>
        </section>
      {/if}
    </div>
  {:else}
    <div class="inspector-scroll run-results">
      {#if activeRun}
        <section class="run-overview" data-status={activeRun.status}>
          <div>
            <span>{runStatusLabel(activeRun.status)}</span>
            <strong>{activeRun.completedNodeCount}/{activeRun.totalNodeCount} 节点</strong>
          </div>
          <small>{activeRun.durationMs > 0 ? `${activeRun.durationMs} ms` : formatBeijingTime(activeRun.startedAt || activeRun.createdAt)}</small>
          {#if activeRun.status === 'running' || activeRun.status === 'queued' || activeRun.status === 'canceling'}
            <button type="button" class="stop-button" disabled={activeRun.status === 'canceling'} on:click={() => dispatch('stopRun', activeRun?.runId || '')}>
              <AntIcon definition={StopOutlined} /> {activeRun.status === 'canceling' ? '停止中' : '停止'}
            </button>
          {/if}
        </section>

        {#if activeRun.error}
          <section class="run-error">{activeRun.error}</section>
        {/if}

        <section class="node-run-list">
          {#each nodeRuns as nodeRun (nodeRun.nodeId)}
            <article class="node-run" data-status={nodeRun.status}>
              <button class="node-run-head" type="button" on:click={() => dispatch('selectNode', nodeRun.nodeId)}>
                <span class="run-dot"></span>
                <strong>{nodeRun.nodeName || nodeRun.nodeId}</strong>
                <small>{nodeRun.durationMs > 0 ? `${nodeRun.durationMs} ms` : runStatusLabel(nodeRun.status)}</small>
              </button>
              {#if nodeRun.error}
                <p class="node-error">{nodeRun.error}</p>
              {:else if formatOutput(nodeRun.output, nodeRun.rawOutput)}
                <pre>{formatOutput(nodeRun.output, nodeRun.rawOutput)}</pre>
              {/if}
            </article>
          {/each}
        </section>
      {:else}
        <div class="run-empty">
          <strong>还没有运行结果</strong>
          <span>发布后从顶部工具栏手动运行。</span>
        </div>
      {/if}
    </div>
  {/if}
</aside>

<style>
  .workflow-inspector {
    min-width: 0;
    min-height: 0;
    display: grid;
    grid-template-rows: 46px minmax(0, 1fr);
    border-left: 1px solid var(--line);
    background: rgba(255, 255, 255, 0.98);
  }

  .inspector-tabs {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: stretch;
    border-bottom: 1px solid var(--line);
  }

  .inspector-tabs > div {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .inspector-tabs button {
    position: relative;
    min-width: 0;
    min-height: 45px;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    color: var(--muted);
    font-size: 11px;
    font-weight: 500;
  }

  .inspector-tabs button.active {
    color: var(--primary);
  }

  .inspector-tabs button.active::after {
    content: '';
    position: absolute;
    inset: auto 12px -1px;
    height: 2px;
    background: var(--primary);
  }

  .tab-count {
    margin-left: 4px;
    padding: 1px 4px;
    border-radius: 4px;
    background: #edf2f8;
    color: #607086;
    font-family: var(--mono);
    font-size: 9px;
  }

  .inspector-tabs .inspector-close {
    display: none;
    width: 40px;
    padding: 0;
  }

  .inspector-close :global(svg),
  .icon-danger :global(svg),
  .stop-button :global(svg) {
    width: 13px;
    height: 13px;
    fill: currentColor;
  }

  .inspector-scroll {
    min-height: 0;
    overflow: auto;
  }

  .inspector-section {
    display: grid;
    gap: 12px;
    padding: 14px;
    border-bottom: 1px solid var(--line);
  }

  .section-heading {
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: start;
  }

  .section-heading > div { min-width: 0; }
  .section-kicker { color: var(--muted); font-size: 10px; line-height: 14px; }
  h2 {
    margin: 2px 0 0;
    overflow-wrap: anywhere;
    font-size: 14px;
    line-height: 20px;
  }

  .icon-danger {
    width: 30px;
    height: 30px;
    min-height: 30px;
    padding: 0;
    border-color: #f0c2be;
    color: var(--danger);
  }

  .section-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .section-title h3 { margin: 0; font-size: 12px; }
  .section-title > span { color: var(--muted); font-size: 9px; }
  .section-title button { min-height: 26px; padding: 3px 7px; font-size: 10px; }

  .form-grid,
  .schema-fields {
    display: grid;
    gap: 11px;
  }

  .form-grid label,
  .single-expression {
    min-width: 0;
    display: grid;
    gap: 5px;
  }

  .form-grid label > span,
  .single-expression > span {
    color: var(--text);
    font-size: 11px;
    font-weight: 500;
  }

  .form-grid input,
  .form-grid select,
  .form-grid textarea,
  .single-expression textarea {
    min-height: 32px;
    padding: 6px 8px;
    font-size: 12px;
  }

  .form-grid textarea,
  .single-expression textarea { min-height: 74px; }

  .form-grid input[readonly],
  .form-grid input:disabled {
    color: #77859a;
    background: #f3f6f9;
  }

  .two-columns { grid-template-columns: repeat(2, minmax(0, 1fr)); }

  .node-meta-row {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }

  .node-meta-row span {
    padding: 2px 5px;
    border-radius: 4px;
    background: #eff3f7;
    color: #617086;
    font-family: var(--mono);
    font-size: 9px;
  }

  .node-meta-row .meta-warning { background: #f1edff; color: #6546b5; }

  .toggle-row {
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    padding: 7px 8px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: #fafcff;
  }

  .toggle-row input { min-height: 0; }
  .binding-list { display: grid; gap: 7px; }
  .binding-row {
    display: grid;
    grid-template-columns: 88px minmax(0, 1fr) 26px;
    align-items: stretch;
    gap: 5px;
  }

  .binding-row input,
  .binding-row textarea {
    min-width: 0;
    min-height: 32px;
    padding: 6px;
    font-family: var(--mono);
    font-size: 10px;
  }

  .binding-row textarea { height: 54px; resize: vertical; }
  .binding-row button { width: 26px; min-height: 26px; padding: 0; color: var(--muted); }
  .section-empty { margin: 0; color: var(--muted); font-size: 10px; }

  .issue-list {
    display: grid;
    gap: 5px;
    padding: 10px 12px;
    border-bottom: 1px solid var(--line);
    background: #fffbf3;
  }

  .issue-row {
    min-width: 0;
    min-height: 0;
    display: grid;
    grid-template-columns: 34px minmax(0, 1fr);
    gap: 6px;
    padding: 5px 6px;
    border: 0;
    background: transparent;
    box-shadow: none;
    text-align: left;
  }

  .issue-row strong { color: var(--amber); font-size: 9px; }
  .issue-row span { overflow-wrap: anywhere; color: #6e5a3c; font-size: 10px; line-height: 15px; }
  .issue-row[data-severity='error'] strong { color: var(--danger); }
  .issue-row[data-severity='error'] span { color: #7b3b35; }

  .run-results { padding: 10px; background: #f7f9fc; }
  .run-overview {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 7px;
    padding: 10px;
    border: 1px solid var(--line);
    border-left: 3px solid #8091a7;
    border-radius: 7px;
    background: #fff;
  }

  .run-overview[data-status='running'] { border-left-color: var(--primary); }
  .run-overview[data-status='succeeded'] { border-left-color: var(--success); }
  .run-overview[data-status='failed'] { border-left-color: var(--danger); }
  .run-overview > div { display: grid; gap: 2px; }
  .run-overview span { color: var(--muted); font-size: 10px; }
  .run-overview strong { font-size: 13px; }
  .run-overview small { color: var(--muted); font-family: var(--mono); font-size: 9px; }
  .run-overview .stop-button {
    grid-column: 1 / -1;
    justify-self: start;
    min-height: 28px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 8px;
    color: var(--danger);
  }

  .run-error,
  .node-error {
    margin-top: 8px;
    padding: 8px;
    border: 1px solid #f3cbc7;
    border-radius: 6px;
    background: var(--danger-weak);
    color: var(--danger);
    font-size: 10px;
    line-height: 16px;
  }

  .node-run-list { display: grid; gap: 7px; margin-top: 9px; }
  .node-run {
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 7px;
    background: #fff;
  }

  .node-run-head {
    width: 100%;
    min-height: 36px;
    display: grid;
    grid-template-columns: 8px minmax(0, 1fr) auto;
    align-items: center;
    gap: 7px;
    padding: 7px 8px;
    border: 0;
    border-radius: 0;
    background: #fff;
    box-shadow: none;
    text-align: left;
  }

  .run-dot { width: 7px; height: 7px; border-radius: 50%; background: #94a3b8; }
  .node-run[data-status='running'] .run-dot { background: var(--primary); }
  .node-run[data-status='succeeded'] .run-dot { background: var(--success-solid); }
  .node-run[data-status='failed'] .run-dot { background: var(--danger-solid); }
  .node-run-head strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; }
  .node-run-head small { color: var(--muted); font-family: var(--mono); font-size: 9px; }

  .node-run pre {
    max-height: 180px;
    margin: 0;
    overflow: auto;
    padding: 8px;
    border-top: 1px solid var(--line);
    background: #f8fafc;
    color: #334155;
    font-family: var(--mono);
    font-size: 9px;
    line-height: 15px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .node-error { margin: 0; border: 0; border-top: 1px solid #f3cbc7; border-radius: 0; }
  .run-empty {
    min-height: 240px;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 5px;
    padding: 20px;
    text-align: center;
  }

  .run-empty strong { font-size: 13px; }
  .run-empty span { max-width: 220px; color: var(--muted); font-size: 10px; line-height: 16px; }

  @media (max-width: 1199px) {
    .workflow-inspector {
      position: absolute;
      inset: 0 0 0 auto;
      z-index: 21;
      width: min(370px, calc(100vw - 48px));
      box-shadow: -12px 0 28px rgba(24, 34, 48, 0.14);
    }

    .workflow-inspector:not(.open) { display: none; }
    .inspector-tabs .inspector-close { display: grid; place-items: center; }
  }

  @media (max-width: 420px) {
    .workflow-inspector { width: 100%; }
    .two-columns { grid-template-columns: 1fr; }
  }
</style>
