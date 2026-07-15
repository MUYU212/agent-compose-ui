export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];
export type JsonObject = { [key: string]: JsonValue };

export type WorkflowTriggerKind = 'manual' | 'cron' | 'interval' | 'webhook' | 'event';
export type WorkflowRunConcurrencyPolicy = 'serial' | 'parallel';
export type WorkflowNodeFailurePolicy = 'fail_workflow' | 'continue';
export type WorkflowValidationSeverity = 'unspecified' | 'warning' | 'error';
export type WorkflowRunStatus =
  | 'unspecified'
  | 'queued'
  | 'running'
  | 'canceling'
  | 'succeeded'
  | 'failed'
  | 'canceled';
export type WorkflowNodeRunStatus =
  | 'unspecified'
  | 'blocked'
  | 'ready'
  | 'running'
  | 'retry_wait'
  | 'succeeded'
  | 'failed'
  | 'skipped'
  | 'canceled';
export type WorkflowNodeAttemptStatus =
  | 'unspecified'
  | 'pending'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'canceled'
  | 'interrupted'
  | 'unknown';
export type WorkflowRunEventType =
  | 'unspecified'
  | 'run_queued'
  | 'run_started'
  | 'run_cancel_requested'
  | 'run_succeeded'
  | 'run_failed'
  | 'run_canceled'
  | 'node_ready'
  | 'node_started'
  | 'node_retry_scheduled'
  | 'node_succeeded'
  | 'node_failed'
  | 'node_skipped'
  | 'node_canceled'
  | 'attempt_interrupted'
  | 'node_output'
  | 'node_log';

export type WorkflowNodePosition = {
  x: number;
  y: number;
};

export type WorkflowRetryPolicy = {
  maxAttempts: number;
  initialBackoffMs: number;
  maxBackoffMs: number;
  multiplier: number;
};

export type WorkflowNode = {
  nodeId: string;
  name: string;
  type: string;
  version: string;
  config: JsonObject;
  inputBindings: Record<string, string>;
  inputExpression: string;
  timeoutMs: number;
  retry: WorkflowRetryPolicy;
  failurePolicy: WorkflowNodeFailurePolicy;
  sandboxGroup: string;
  position: WorkflowNodePosition;
  labels: Record<string, string>;
};

export type WorkflowEdge = {
  edgeId: string;
  sourceNodeId: string;
  sourcePort: string;
  targetNodeId: string;
  targetPort: string;
  condition: string;
};

export type WorkflowTriggerSpec = {
  triggerId: string;
  nodeId: string;
  name: string;
  kind: WorkflowTriggerKind;
  enabled: boolean;
  config: JsonObject;
};

export type WorkflowRunSettings = {
  concurrencyPolicy: WorkflowRunConcurrencyPolicy;
  maxParallelNodes: number;
  maxEventChainDepth: number;
  defaultNodeTimeoutMs: number;
};

export type WorkflowSpec = {
  name: string;
  description: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  triggers: WorkflowTriggerSpec[];
  settings: WorkflowRunSettings;
  labels: Record<string, string>;
};

export type WorkflowSummary = {
  workflowId: string;
  name: string;
  description: string;
  enabled: boolean;
  currentRevision: number;
  currentSpecHash: string;
  draftSpecHash: string;
  nodeCount: number;
  triggerCount: number;
  runningRunCount: number;
  latestRunId: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string;
};

export type WorkflowDraft = {
  workflowId: string;
  spec: WorkflowSpec;
  specHash: string;
  draftVersion: number;
  createdAt: string;
  updatedAt: string;
};

export type WorkflowRevision = {
  workflowId: string;
  revision: number;
  specHash: string;
  spec: WorkflowSpec | null;
  createdAt: string;
};

export type WorkflowTrigger = {
  workflowId: string;
  workflowRevision: number;
  triggerId: string;
  nodeId: string;
  name: string;
  kind: WorkflowTriggerKind;
  enabled: boolean;
  config: JsonObject;
  nextRunAt: string;
  updatedAt: string;
};

export type WorkflowDetail = {
  summary: WorkflowSummary;
  draft: WorkflowDraft | null;
  currentRevision: WorkflowRevision | null;
  triggers: WorkflowTrigger[];
};

export type WorkflowValidationIssue = {
  severity: WorkflowValidationSeverity;
  code: string;
  path: string;
  message: string;
  nodeId: string;
  edgeId: string;
  triggerId: string;
};

export type WorkflowNodeTypeDescriptor = {
  type: string;
  version: string;
  displayName: string;
  description: string;
  category: string;
  configSchema: JsonObject;
  inputSchema: JsonObject;
  outputSchema: JsonObject;
  hasSideEffects: boolean;
  isTrigger: boolean;
  supportsRetries: boolean;
  requiresSandbox: boolean;
};

export type WorkflowArtifact = {
  artifactId: string;
  name: string;
  mediaType: string;
  path: string;
  sizeBytes: number;
  sha256: string;
  truncated: boolean;
};

export type WorkflowRun = {
  runId: string;
  workflowId: string;
  workflowName: string;
  workflowRevision: number;
  specHash: string;
  triggerId: string;
  triggerNodeId: string;
  status: WorkflowRunStatus;
  input: JsonValue;
  output: JsonValue;
  clientRequestId: string;
  correlationId: string;
  parentEventId: string;
  parentRunId: string;
  eventChainDepth: number;
  totalNodeCount: number;
  completedNodeCount: number;
  failedNodeCount: number;
  error: string;
  cancelReason: string;
  createdAt: string;
  startedAt: string;
  completedAt: string;
  updatedAt: string;
  durationMs: number;
  cancelRequestedAt: string;
};

export type WorkflowNodeRun = {
  runId: string;
  workflowId: string;
  workflowRevision: number;
  nodeId: string;
  nodeName: string;
  nodeType: string;
  status: WorkflowNodeRunStatus;
  input: JsonValue;
  output: JsonValue;
  rawOutput: string;
  error: string;
  currentAttempt: number;
  maxAttempts: number;
  sandboxId: string;
  leaseOwner: string;
  leaseExpiresAt: string;
  artifacts: WorkflowArtifact[];
  createdAt: string;
  readyAt: string;
  startedAt: string;
  completedAt: string;
  updatedAt: string;
  durationMs: number;
};

export type WorkflowNodeAttempt = {
  attemptId: string;
  runId: string;
  nodeId: string;
  attempt: number;
  executionId: string;
  idempotencyKey: string;
  status: WorkflowNodeAttemptStatus;
  input: JsonValue;
  output: JsonValue;
  rawOutput: string;
  error: string;
  outputTruncated: boolean;
  artifacts: WorkflowArtifact[];
  createdAt: string;
  startedAt: string;
  completedAt: string;
  durationMs: number;
};

export type WorkflowRunDetail = {
  summary: WorkflowRun;
  nodeRuns: WorkflowNodeRun[];
};

export type WorkflowRunEvent = {
  eventId: string;
  runId: string;
  sequence: number;
  type: WorkflowRunEventType;
  nodeId: string;
  attemptId: string;
  runStatus: WorkflowRunStatus;
  nodeStatus: WorkflowNodeRunStatus;
  data: JsonValue;
  createdAt: string;
};

const triggerTypes = new Set<WorkflowTriggerKind>(['manual', 'cron', 'interval', 'webhook', 'event']);

const nodeTypeLabels: Record<string, string> = {
  manual: '手动触发',
  cron: '定时触发',
  interval: '间隔触发',
  webhook: 'Webhook',
  event: '事件触发',
  command: '命令',
  shell: 'Shell 脚本',
  agent: 'Agent',
  llm: 'LLM',
  http: 'HTTP 请求',
  capability: '能力调用',
  action: 'Action',
  condition: '条件判断',
  json_transform: 'JSON 转换',
  log: '日志',
  publish_event: '发布事件',
};

const nodeCategoryLabels: Record<string, string> = {
  trigger: '触发器',
  agent: '智能体',
  integration: '集成',
  flow: '流程控制',
  transform: '数据转换',
  utility: '工具',
};

let fallbackIdSequence = 0;

export function cloneWorkflowSpec(spec: WorkflowSpec): WorkflowSpec {
  return {
    ...spec,
    nodes: spec.nodes.map((node) => ({
      ...node,
      config: cloneJsonObject(node.config),
      inputBindings: { ...node.inputBindings },
      retry: { ...node.retry },
      position: { ...node.position },
      labels: { ...node.labels },
    })),
    edges: spec.edges.map((edge) => ({ ...edge })),
    triggers: spec.triggers.map((trigger) => ({
      ...trigger,
      config: cloneJsonObject(trigger.config),
    })),
    settings: { ...spec.settings },
    labels: { ...spec.labels },
  };
}

export function defaultWorkflowSpec(name = '未命名工作流'): WorkflowSpec {
  const trigger = createWorkflowNode('manual', { x: 80, y: 160 }, '手动触发');
  return {
    name,
    description: '',
    nodes: [trigger],
    edges: [],
    triggers: [{
      triggerId: createLocalId('manual'),
      nodeId: trigger.nodeId,
      name: '手动触发',
      kind: 'manual',
      enabled: true,
      config: {},
    }],
    settings: {
      concurrencyPolicy: 'serial',
      maxParallelNodes: 4,
      maxEventChainDepth: 16,
      defaultNodeTimeoutMs: 300_000,
    },
    labels: {},
  };
}

export function createWorkflowNode(
  typeOrDescriptor: string | WorkflowNodeTypeDescriptor,
  position: WorkflowNodePosition = { x: 0, y: 0 },
  name = '',
): WorkflowNode {
  const descriptor = typeof typeOrDescriptor === 'string' ? null : typeOrDescriptor;
  const type = typeof typeOrDescriptor === 'string' ? typeOrDescriptor : typeOrDescriptor.type;
  return {
    nodeId: createLocalId(type || 'node'),
    name: name.trim() || descriptor?.displayName || nodeTypeLabel(type),
    type,
    version: descriptor?.version || 'v1',
    config: {},
    inputBindings: {},
    inputExpression: '',
    timeoutMs: 0,
    retry: {
      maxAttempts: 1,
      initialBackoffMs: 1_000,
      maxBackoffMs: 30_000,
      multiplier: 2,
    },
    failurePolicy: 'fail_workflow',
    sandboxGroup: '',
    position: { ...position },
    labels: {},
  };
}

export function nodeCategoryLabel(category: string): string {
  return nodeCategoryLabels[category] ?? category;
}

export function nodeTypeLabel(type: string): string {
  return nodeTypeLabels[type] ?? (type || '未命名节点');
}

export function isTriggerType(type: string): type is WorkflowTriggerKind {
  return triggerTypes.has(type as WorkflowTriggerKind);
}

export function wouldCreateCycle(spec: WorkflowSpec, sourceNodeId: string, targetNodeId: string): boolean {
  if (!sourceNodeId || !targetNodeId || sourceNodeId === targetNodeId) return true;

  const outgoing = new Map<string, string[]>();
  for (const edge of spec.edges) {
    const targets = outgoing.get(edge.sourceNodeId) ?? [];
    targets.push(edge.targetNodeId);
    outgoing.set(edge.sourceNodeId, targets);
  }
  const proposedTargets = outgoing.get(sourceNodeId) ?? [];
  proposedTargets.push(targetNodeId);
  outgoing.set(sourceNodeId, proposedTargets);

  const pending = [targetNodeId];
  const visited = new Set<string>();
  while (pending.length > 0) {
    const nodeId = pending.pop()!;
    if (nodeId === sourceNodeId) return true;
    if (visited.has(nodeId)) continue;
    visited.add(nodeId);
    pending.push(...(outgoing.get(nodeId) ?? []));
  }
  return false;
}

function createLocalId(prefix: string): string {
  const normalizedPrefix = prefix.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'node';
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${normalizedPrefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  fallbackIdSequence += 1;
  return `${normalizedPrefix}-${Date.now().toString(36)}-${fallbackIdSequence.toString(36)}`;
}

function cloneJsonObject(value: JsonObject): JsonObject {
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneJsonValue(item)]));
}

function cloneJsonValue(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(cloneJsonValue);
  if (value !== null && typeof value === 'object') return cloneJsonObject(value);
  return value;
}
