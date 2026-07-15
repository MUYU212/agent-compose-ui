<script module lang="ts">
  export type WorkflowNodeCardData = Record<string, unknown> & {
    name: string;
    nodeType: string;
    category: string;
    description: string;
    hasSideEffects: boolean;
    requiresSandbox: boolean;
    issueCount: number;
    issueSeverity: 'warning' | 'error' | '';
    runStatus: string;
  };
</script>

<script lang="ts">
  import ApiOutlined from '@ant-design/icons-svg/es/asn/ApiOutlined';
  import BranchesOutlined from '@ant-design/icons-svg/es/asn/BranchesOutlined';
  import ClockCircleOutlined from '@ant-design/icons-svg/es/asn/ClockCircleOutlined';
  import CodeOutlined from '@ant-design/icons-svg/es/asn/CodeOutlined';
  import DatabaseOutlined from '@ant-design/icons-svg/es/asn/DatabaseOutlined';
  import NotificationOutlined from '@ant-design/icons-svg/es/asn/NotificationOutlined';
  import PlayCircleOutlined from '@ant-design/icons-svg/es/asn/PlayCircleOutlined';
  import RobotOutlined from '@ant-design/icons-svg/es/asn/RobotOutlined';
  import ThunderboltOutlined from '@ant-design/icons-svg/es/asn/ThunderboltOutlined';
  import type { IconDefinition } from '@ant-design/icons-svg/es/types';
  import { Handle, Position, type Node, type NodeProps } from '@xyflow/svelte';

  import AntIcon from '../AntIcon.svelte';

  type WorkflowFlowNode = Node<WorkflowNodeCardData, 'workflow'>;
  const { data, selected = false }: NodeProps<WorkflowFlowNode> = $props();

  function iconForType(type: string): IconDefinition {
    if (type === 'manual') return PlayCircleOutlined;
    if (type === 'cron' || type === 'interval') return ClockCircleOutlined;
    if (type === 'agent' || type === 'llm') return RobotOutlined;
    if (type === 'condition' || type === 'json_transform') return BranchesOutlined;
    if (type === 'http' || type === 'webhook' || type === 'event') return ApiOutlined;
    if (type === 'capability' || type === 'action') return ThunderboltOutlined;
    if (type === 'publish_event') return NotificationOutlined;
    if (type === 'command' || type === 'shell') return CodeOutlined;
    return DatabaseOutlined;
  }

  function statusLabel(status: string): string {
    if (status === 'running') return '执行中';
    if (status === 'succeeded') return '已成功';
    if (status === 'failed') return '失败';
    if (status === 'skipped') return '已跳过';
    if (status === 'retry_wait') return '等待重试';
    if (status === 'ready') return '就绪';
    if (status === 'canceled') return '已取消';
    return '';
  }
</script>

<div
  class="workflow-node-card"
  class:selected
  class:issue-error={data.issueSeverity === 'error'}
  class:issue-warning={data.issueSeverity === 'warning'}
  class:running={data.runStatus === 'running'}
  class:succeeded={data.runStatus === 'succeeded'}
  class:failed={data.runStatus === 'failed'}
>
  {#if data.nodeType !== 'manual' && data.category !== 'trigger'}
    <Handle id="input" type="target" position={Position.Left} class="workflow-handle input-handle" />
  {/if}

  <div class="node-accent" data-category={data.category}></div>
  <div class="node-icon" data-category={data.category}>
    <AntIcon definition={iconForType(data.nodeType)} />
  </div>
  <div class="node-copy">
    <strong title={data.name}>{data.name}</strong>
    <span>{data.nodeType}</span>
  </div>
  <div class="node-flags" aria-label="节点状态">
    {#if data.runStatus}
      <span class="run-state" data-status={data.runStatus}>{statusLabel(data.runStatus)}</span>
    {:else if data.issueCount > 0}
      <span class="issue-count" title={`${data.issueCount} 个校验问题`}>{data.issueCount}</span>
    {:else if data.hasSideEffects}
      <span class="side-effect" title="可能产生外部副作用">·</span>
    {/if}
  </div>

  {#if data.nodeType !== 'action' && data.nodeType !== 'publish_event'}
    <Handle id="output" type="source" position={Position.Right} class="workflow-handle output-handle" />
  {:else}
    <Handle id="output" type="source" position={Position.Right} class="workflow-handle output-handle" />
  {/if}
</div>

<style>
  .workflow-node-card {
    position: relative;
    width: 196px;
    min-height: 58px;
    display: grid;
    grid-template-columns: 30px minmax(0, 1fr) auto;
    align-items: center;
    gap: 9px;
    padding: 10px 10px 10px 12px;
    border: 1px solid #cbd6e4;
    border-radius: 7px;
    background: rgba(255, 255, 255, 0.98);
    color: var(--text);
    box-shadow: 0 3px 10px rgba(24, 34, 48, 0.08);
    transition: border-color 0.12s ease, box-shadow 0.12s ease;
  }

  .workflow-node-card:hover,
  .workflow-node-card.selected {
    border-color: var(--primary);
    box-shadow: 0 0 0 2px rgba(47, 95, 208, 0.12), 0 5px 14px rgba(24, 34, 48, 0.11);
  }

  .workflow-node-card.issue-warning {
    border-color: #d99b38;
  }

  .workflow-node-card.issue-error,
  .workflow-node-card.failed {
    border-color: var(--danger);
  }

  .workflow-node-card.succeeded {
    border-color: #40a267;
  }

  .workflow-node-card.running {
    border-color: var(--primary);
    box-shadow: 0 0 0 2px rgba(47, 95, 208, 0.12), 0 5px 16px rgba(47, 95, 208, 0.14);
  }

  .node-accent {
    position: absolute;
    inset: 0 auto 0 0;
    width: 3px;
    border-radius: 7px 0 0 7px;
    background: #8091a7;
  }

  .node-accent[data-category='trigger'] { background: #d58a23; }
  .node-accent[data-category='agent'] { background: #168a9f; }
  .node-accent[data-category='integration'] { background: #7656c7; }
  .node-accent[data-category='flow'] { background: #2f5fd0; }
  .node-accent[data-category='transform'] { background: #527a42; }

  .node-icon {
    width: 30px;
    height: 30px;
    display: grid;
    place-items: center;
    border-radius: 6px;
    background: #eef3f8;
    color: #5a6c82;
  }

  .node-icon[data-category='trigger'] { background: #fff4df; color: #b66a09; }
  .node-icon[data-category='agent'] { background: #e8f8fb; color: #087f92; }
  .node-icon[data-category='integration'] { background: #f1edff; color: #6546b5; }
  .node-icon[data-category='flow'] { background: #eef4ff; color: #2f5fd0; }
  .node-icon[data-category='transform'] { background: #edf6e9; color: #456e37; }

  .node-icon :global(svg) {
    width: 15px;
    height: 15px;
    fill: currentColor;
  }

  .node-copy {
    min-width: 0;
    display: grid;
    gap: 2px;
  }

  .node-copy strong,
  .node-copy span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .node-copy strong {
    font-size: 12px;
    font-weight: 600;
    line-height: 17px;
  }

  .node-copy span {
    color: var(--muted);
    font-family: var(--mono);
    font-size: 10px;
    line-height: 14px;
  }

  .node-flags {
    min-width: 10px;
    display: flex;
    justify-content: flex-end;
  }

  .issue-count,
  .run-state {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    min-height: 18px;
    padding: 1px 5px;
    border-radius: 5px;
    background: var(--amber-weak);
    color: var(--amber);
    font-size: 9px;
    font-weight: 600;
    line-height: 14px;
    white-space: nowrap;
  }

  .run-state[data-status='running'] { background: var(--primary-weak); color: var(--primary); }
  .run-state[data-status='succeeded'] { background: var(--success-weak); color: var(--success); }
  .run-state[data-status='failed'] { background: var(--danger-weak); color: var(--danger); }
  .run-state[data-status='skipped'],
  .run-state[data-status='canceled'] { background: #eef2f6; color: #64748b; }

  .side-effect {
    color: #7656c7;
    font-size: 24px;
    line-height: 12px;
  }

  :global(.workflow-handle) {
    width: 9px !important;
    height: 9px !important;
    border: 2px solid #fff !important;
    background: var(--primary) !important;
    box-shadow: 0 0 0 1px #6e8fd8;
  }

  :global(.workflow-handle.input-handle) { left: -5px !important; }
  :global(.workflow-handle.output-handle) { right: -5px !important; }
</style>
