import { Struct, Value, type JsonValue as ProtobufJsonValue } from '@bufbuild/protobuf';
import { createClient } from '@connectrpc/connect';

import {
  Workflow as ProtoWorkflow,
  WorkflowArtifact as ProtoWorkflowArtifact,
  WorkflowDraft as ProtoWorkflowDraft,
  WorkflowEdge as ProtoWorkflowEdge,
  WorkflowNode as ProtoWorkflowNode,
  WorkflowNodeAttempt as ProtoWorkflowNodeAttempt,
  WorkflowNodeAttemptStatus as ProtoWorkflowNodeAttemptStatus,
  WorkflowNodeFailurePolicy as ProtoWorkflowNodeFailurePolicy,
  WorkflowNodePosition as ProtoWorkflowNodePosition,
  WorkflowNodeRun as ProtoWorkflowNodeRun,
  WorkflowNodeRunStatus as ProtoWorkflowNodeRunStatus,
  WorkflowNodeTypeDescriptor as ProtoWorkflowNodeTypeDescriptor,
  WorkflowRetryPolicy as ProtoWorkflowRetryPolicy,
  WorkflowRevision as ProtoWorkflowRevision,
  WorkflowRun as ProtoWorkflowRun,
  WorkflowRunConcurrencyPolicy as ProtoWorkflowRunConcurrencyPolicy,
  WorkflowRunEvent as ProtoWorkflowRunEvent,
  WorkflowRunEventType as ProtoWorkflowRunEventType,
  WorkflowRunSettings as ProtoWorkflowRunSettings,
  WorkflowRunStatus as ProtoWorkflowRunStatus,
  WorkflowSpec as ProtoWorkflowSpec,
  WorkflowSummary as ProtoWorkflowSummary,
  WorkflowTrigger as ProtoWorkflowTrigger,
  WorkflowTriggerKind as ProtoWorkflowTriggerKind,
  WorkflowTriggerSpec as ProtoWorkflowTriggerSpec,
  WorkflowValidationIssue as ProtoWorkflowValidationIssue,
  WorkflowValidationSeverity as ProtoWorkflowValidationSeverity,
} from '../generated/agentcompose/v2/agentcompose_pb.js';
import { WorkflowRunService, WorkflowService } from '../generated/agentcompose/v2/agentcompose_connect.js';
import type {
  JsonObject,
  JsonValue,
  WorkflowArtifact,
  WorkflowDetail,
  WorkflowDraft,
  WorkflowEdge,
  WorkflowNode,
  WorkflowNodeAttempt,
  WorkflowNodeAttemptStatus,
  WorkflowNodeFailurePolicy,
  WorkflowNodeRun,
  WorkflowNodeRunStatus,
  WorkflowNodeTypeDescriptor,
  WorkflowRetryPolicy,
  WorkflowRevision,
  WorkflowRun,
  WorkflowRunConcurrencyPolicy,
  WorkflowRunDetail,
  WorkflowRunEvent,
  WorkflowRunEventType,
  WorkflowRunSettings,
  WorkflowRunStatus,
  WorkflowSpec,
  WorkflowSummary,
  WorkflowTrigger,
  WorkflowTriggerKind,
  WorkflowTriggerSpec,
  WorkflowValidationIssue,
  WorkflowValidationSeverity,
} from '../model/workflows';
import { grpcWebTransport } from './client';

const workflowClient = createClient(WorkflowService, grpcWebTransport);
const workflowRunClient = createClient(WorkflowRunService, grpcWebTransport);

export type WorkflowPage = {
  items: WorkflowSummary[];
  totalCount: number;
  hasMore: boolean;
  nextOffset: number;
};

export type ListWorkflowsOptions = {
  query?: string;
  includeDeleted?: boolean;
  enabledOnly?: boolean;
  offset?: number;
  limit?: number;
  signal?: AbortSignal;
};

export type UpdateWorkflowDraftResult = {
  draft: WorkflowDraft;
  issues: WorkflowValidationIssue[];
  unchanged: boolean;
};

export type ValidateWorkflowDraftResult = {
  valid: boolean;
  issues: WorkflowValidationIssue[];
  specHash: string;
  normalizedSpec: WorkflowSpec;
};

export type PublishWorkflowResult = {
  workflow: WorkflowSummary | null;
  revision: WorkflowRevision | null;
  issues: WorkflowValidationIssue[];
  published: boolean;
  unchanged: boolean;
};

export type ListWorkflowNodeTypesOptions = {
  query?: string;
  category?: string;
  excludeTriggers?: boolean;
  signal?: AbortSignal;
};

export type WorkflowRunPage = {
  items: WorkflowRun[];
  totalCount: number;
  hasMore: boolean;
  nextOffset: number;
};

export type ListWorkflowRunsOptions = {
  workflowId?: string;
  workflowRevision?: number;
  status?: WorkflowRunStatus;
  triggerId?: string;
  startedFrom?: string;
  startedTo?: string;
  offset?: number;
  limit?: number;
  signal?: AbortSignal;
};

export type StartWorkflowRunResult = {
  run: WorkflowRun;
  started: boolean;
  deduplicated: boolean;
  warnings: string[];
};

export type StopWorkflowRunResult = {
  run: WorkflowRun;
  stopRequested: boolean;
};

export type WorkflowNodeRunDetail = {
  nodeRun: WorkflowNodeRun;
  attempts: WorkflowNodeAttempt[];
};

export async function listWorkflows(options: ListWorkflowsOptions = {}): Promise<WorkflowPage> {
  const response = await workflowClient.listWorkflows({
    query: options.query?.trim() ?? '',
    includeDeleted: options.includeDeleted ?? false,
    enabledOnly: options.enabledOnly ?? false,
    offset: options.offset ?? 0,
    limit: options.limit ?? 100,
  }, { signal: options.signal });
  return {
    items: response.workflows.map(workflowSummaryFromProto),
    totalCount: response.totalCount,
    hasMore: response.hasMore,
    nextOffset: response.nextOffset,
  };
}

export async function getWorkflow(id: string): Promise<WorkflowDetail> {
  const response = await workflowClient.getWorkflow({
    workflowId: id.trim(),
    includeDraft: true,
    includeCurrentRevisionSpec: true,
  });
  if (!response.workflow) throw new Error('工作流不存在');
  return workflowDetailFromProto(response.workflow);
}

export async function createWorkflow(spec: WorkflowSpec, clientRequestId = ''): Promise<WorkflowDetail> {
  const response = await workflowClient.createWorkflow({
    spec: workflowSpecToProto(spec),
    clientRequestId: clientRequestId.trim(),
  });
  if (!response.workflow) throw new Error('工作流创建失败');
  return workflowDetailFromProto(response.workflow);
}

export async function updateWorkflowDraft(
  id: string,
  spec: WorkflowSpec,
  expectedSpecHash: string,
): Promise<UpdateWorkflowDraftResult> {
  const response = await workflowClient.updateWorkflowDraft({
    workflowId: id.trim(),
    spec: workflowSpecToProto(spec),
    expectedSpecHash,
  });
  if (!response.draft) throw new Error('工作流草稿保存失败');
  return {
    draft: workflowDraftFromProto(response.draft),
    issues: response.issues.map(workflowValidationIssueFromProto),
    unchanged: response.unchanged,
  };
}

export async function validateWorkflowDraft(
  id: string,
  spec?: WorkflowSpec,
): Promise<ValidateWorkflowDraftResult> {
  const response = await workflowClient.validateWorkflowDraft({
    workflowId: id.trim(),
    spec: spec ? workflowSpecToProto(spec) : undefined,
  });
  return {
    valid: response.valid,
    issues: response.issues.map(workflowValidationIssueFromProto),
    specHash: response.specHash,
    normalizedSpec: workflowSpecFromProto(response.normalizedSpec),
  };
}

export async function publishWorkflow(
  id: string,
  expectedSpecHash: string,
  enabled?: boolean,
): Promise<PublishWorkflowResult> {
  const response = await workflowClient.publishWorkflow({
    workflowId: id.trim(),
    expectedSpecHash,
    enabled,
  });
  return {
    workflow: response.workflow ? workflowSummaryFromProto(response.workflow) : null,
    revision: response.revision ? workflowRevisionFromProto(response.revision) : null,
    issues: response.issues.map(workflowValidationIssueFromProto),
    published: response.published,
    unchanged: response.unchanged,
  };
}

export async function deleteWorkflow(id: string, reason = ''): Promise<WorkflowSummary> {
  const response = await workflowClient.deleteWorkflow({ workflowId: id.trim(), reason: reason.trim() });
  if (!response.workflow) throw new Error('工作流删除失败');
  return workflowSummaryFromProto(response.workflow);
}

export async function setWorkflowEnabled(id: string, enabled: boolean): Promise<WorkflowSummary> {
  const response = await workflowClient.setWorkflowEnabled({ workflowId: id.trim(), enabled });
  if (!response.workflow) throw new Error('工作流状态更新失败');
  return workflowSummaryFromProto(response.workflow);
}

export async function listWorkflowNodeTypes(
  options: ListWorkflowNodeTypesOptions = {},
): Promise<WorkflowNodeTypeDescriptor[]> {
  const response = await workflowClient.listWorkflowNodeTypes({
    query: options.query?.trim() ?? '',
    category: options.category?.trim() ?? '',
    excludeTriggers: options.excludeTriggers ?? false,
  }, { signal: options.signal });
  return response.nodeTypes.map(workflowNodeTypeDescriptorFromProto);
}

export async function startWorkflowRun(
  id: string,
  input: JsonValue,
  triggerNodeId = '',
  clientRequestId = '',
): Promise<StartWorkflowRunResult> {
  const response = await workflowRunClient.startWorkflowRun({
    workflowId: id.trim(),
    triggerNodeId: triggerNodeId.trim(),
    input: jsonValueToProto(input),
    clientRequestId: clientRequestId.trim(),
  });
  if (!response.run) throw new Error('工作流运行启动失败');
  return {
    run: workflowRunFromProto(response.run),
    started: response.started,
    deduplicated: response.deduplicated,
    warnings: [...response.warnings],
  };
}

export async function getWorkflowRun(runId: string): Promise<WorkflowRunDetail> {
  const response = await workflowRunClient.getWorkflowRun({
    runId: runId.trim(),
    includeNodeRuns: true,
  });
  if (!response.run?.summary) throw new Error('工作流运行不存在');
  return {
    summary: workflowRunFromProto(response.run.summary),
    nodeRuns: response.run.nodeRuns.map(workflowNodeRunFromProto),
  };
}

export async function listWorkflowRuns(options: ListWorkflowRunsOptions = {}): Promise<WorkflowRunPage> {
  const response = await workflowRunClient.listWorkflowRuns({
    workflowId: options.workflowId?.trim() ?? '',
    workflowRevision: numberToUint64(options.workflowRevision ?? 0, 'workflowRevision'),
    status: workflowRunStatusToProto(options.status ?? 'unspecified'),
    triggerId: options.triggerId?.trim() ?? '',
    startedFrom: options.startedFrom ?? '',
    startedTo: options.startedTo ?? '',
    offset: options.offset ?? 0,
    limit: options.limit ?? 100,
  }, { signal: options.signal });
  return {
    items: response.runs.map(workflowRunFromProto),
    totalCount: response.totalCount,
    hasMore: response.hasMore,
    nextOffset: response.nextOffset,
  };
}

export async function getWorkflowNodeRun(runId: string, nodeId: string): Promise<WorkflowNodeRunDetail> {
  const response = await workflowRunClient.getWorkflowNodeRun({ runId: runId.trim(), nodeId: nodeId.trim() });
  if (!response.nodeRun) throw new Error('工作流节点运行不存在');
  return {
    nodeRun: workflowNodeRunFromProto(response.nodeRun),
    attempts: response.attempts.map(workflowNodeAttemptFromProto),
  };
}

export async function stopWorkflowRun(runId: string, reason = ''): Promise<StopWorkflowRunResult> {
  const response = await workflowRunClient.stopWorkflowRun({ runId: runId.trim(), reason: reason.trim() });
  if (!response.run) throw new Error('工作流运行停止失败');
  return {
    run: workflowRunFromProto(response.run),
    stopRequested: response.stopRequested,
  };
}

export async function followWorkflowRunEvents(
  runId: string,
  onEvent: (event: WorkflowRunEvent) => void | Promise<void>,
  signal?: AbortSignal,
  afterSequence = 0,
): Promise<void> {
  const events = workflowRunClient.followWorkflowRunEvents({
    runId: runId.trim(),
    afterSequence: numberToUint64(afterSequence, 'afterSequence'),
    follow: true,
  }, { signal });
  for await (const event of events) {
    await onEvent(workflowRunEventFromProto(event));
  }
}

function workflowDetailFromProto(item: ProtoWorkflow): WorkflowDetail {
  if (!item.summary) throw new Error('工作流响应缺少摘要');
  return {
    summary: workflowSummaryFromProto(item.summary),
    draft: item.draft ? workflowDraftFromProto(item.draft) : null,
    currentRevision: item.currentRevision ? workflowRevisionFromProto(item.currentRevision) : null,
    triggers: item.triggers.map(workflowTriggerFromProto),
  };
}

function workflowSummaryFromProto(item: ProtoWorkflowSummary): WorkflowSummary {
  return {
    workflowId: item.workflowId,
    name: item.name,
    description: item.description,
    enabled: item.enabled,
    currentRevision: numberFromLong(item.currentRevision, 'currentRevision'),
    currentSpecHash: item.currentSpecHash,
    draftSpecHash: item.draftSpecHash,
    nodeCount: item.nodeCount,
    triggerCount: item.triggerCount,
    runningRunCount: item.runningRunCount,
    latestRunId: item.latestRunId,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    deletedAt: item.deletedAt,
  };
}

function workflowDraftFromProto(item: ProtoWorkflowDraft): WorkflowDraft {
  return {
    workflowId: item.workflowId,
    spec: workflowSpecFromProto(item.spec),
    specHash: item.specHash,
    draftVersion: numberFromLong(item.draftVersion, 'draftVersion'),
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function workflowRevisionFromProto(item: ProtoWorkflowRevision): WorkflowRevision {
  return {
    workflowId: item.workflowId,
    revision: numberFromLong(item.revision, 'revision'),
    specHash: item.specHash,
    spec: item.spec ? workflowSpecFromProto(item.spec) : null,
    createdAt: item.createdAt,
  };
}

function workflowSpecFromProto(item?: ProtoWorkflowSpec): WorkflowSpec {
  return {
    name: item?.name ?? '',
    description: item?.description ?? '',
    nodes: item?.nodes.map(workflowNodeFromProto) ?? [],
    edges: item?.edges.map(workflowEdgeFromProto) ?? [],
    triggers: item?.triggers.map(workflowTriggerSpecFromProto) ?? [],
    settings: workflowRunSettingsFromProto(item?.settings),
    labels: { ...(item?.labels ?? {}) },
  };
}

function workflowSpecToProto(item: WorkflowSpec): ProtoWorkflowSpec {
  return new ProtoWorkflowSpec({
    name: item.name,
    description: item.description,
    nodes: item.nodes.map(workflowNodeToProto),
    edges: item.edges.map(workflowEdgeToProto),
    triggers: item.triggers.map(workflowTriggerSpecToProto),
    settings: workflowRunSettingsToProto(item.settings),
    labels: { ...item.labels },
  });
}

function workflowNodeFromProto(item: ProtoWorkflowNode): WorkflowNode {
  return {
    nodeId: item.nodeId,
    name: item.name,
    type: item.type,
    version: item.version,
    config: structFromProto(item.config),
    inputBindings: { ...item.inputBindings },
    inputExpression: item.inputExpression,
    timeoutMs: numberFromLong(item.timeoutMs, 'timeoutMs'),
    retry: workflowRetryPolicyFromProto(item.retry),
    failurePolicy: workflowNodeFailurePolicyFromProto(item.failurePolicy),
    sandboxGroup: item.sandboxGroup,
    position: { x: item.position?.x ?? 0, y: item.position?.y ?? 0 },
    labels: { ...item.labels },
  };
}

function workflowNodeToProto(item: WorkflowNode): ProtoWorkflowNode {
  return new ProtoWorkflowNode({
    nodeId: item.nodeId,
    name: item.name,
    type: item.type,
    version: item.version,
    config: structToProto(item.config),
    inputBindings: { ...item.inputBindings },
    inputExpression: item.inputExpression,
    timeoutMs: numberToUint64(item.timeoutMs, 'timeoutMs'),
    retry: workflowRetryPolicyToProto(item.retry),
    failurePolicy: workflowNodeFailurePolicyToProto(item.failurePolicy),
    sandboxGroup: item.sandboxGroup,
    position: new ProtoWorkflowNodePosition({ ...item.position }),
    labels: { ...item.labels },
  });
}

function workflowEdgeFromProto(item: ProtoWorkflowEdge): WorkflowEdge {
  return {
    edgeId: item.edgeId,
    sourceNodeId: item.sourceNodeId,
    sourcePort: item.sourcePort,
    targetNodeId: item.targetNodeId,
    targetPort: item.targetPort,
    condition: item.condition,
  };
}

function workflowEdgeToProto(item: WorkflowEdge): ProtoWorkflowEdge {
  return new ProtoWorkflowEdge({ ...item });
}

function workflowTriggerSpecFromProto(item: ProtoWorkflowTriggerSpec): WorkflowTriggerSpec {
  return {
    triggerId: item.triggerId,
    nodeId: item.nodeId,
    name: item.name,
    kind: workflowTriggerKindFromProto(item.kind),
    enabled: item.enabled,
    config: structFromProto(item.config),
  };
}

function workflowTriggerSpecToProto(item: WorkflowTriggerSpec): ProtoWorkflowTriggerSpec {
  return new ProtoWorkflowTriggerSpec({
    triggerId: item.triggerId,
    nodeId: item.nodeId,
    name: item.name,
    kind: workflowTriggerKindToProto(item.kind),
    enabled: item.enabled,
    config: structToProto(item.config),
  });
}

function workflowRunSettingsFromProto(item?: ProtoWorkflowRunSettings): WorkflowRunSettings {
  return {
    concurrencyPolicy: workflowRunConcurrencyPolicyFromProto(item?.concurrencyPolicy),
    maxParallelNodes: item?.maxParallelNodes ?? 0,
    maxEventChainDepth: item?.maxEventChainDepth ?? 0,
    defaultNodeTimeoutMs: numberFromLong(item?.defaultNodeTimeoutMs ?? 0n, 'defaultNodeTimeoutMs'),
  };
}

function workflowRunSettingsToProto(item: WorkflowRunSettings): ProtoWorkflowRunSettings {
  return new ProtoWorkflowRunSettings({
    concurrencyPolicy: workflowRunConcurrencyPolicyToProto(item.concurrencyPolicy),
    maxParallelNodes: item.maxParallelNodes,
    maxEventChainDepth: item.maxEventChainDepth,
    defaultNodeTimeoutMs: numberToUint64(item.defaultNodeTimeoutMs, 'defaultNodeTimeoutMs'),
  });
}

function workflowRetryPolicyFromProto(item?: ProtoWorkflowRetryPolicy): WorkflowRetryPolicy {
  return {
    maxAttempts: item?.maxAttempts ?? 0,
    initialBackoffMs: numberFromLong(item?.initialBackoffMs ?? 0n, 'initialBackoffMs'),
    maxBackoffMs: numberFromLong(item?.maxBackoffMs ?? 0n, 'maxBackoffMs'),
    multiplier: item?.multiplier ?? 0,
  };
}

function workflowRetryPolicyToProto(item: WorkflowRetryPolicy): ProtoWorkflowRetryPolicy {
  return new ProtoWorkflowRetryPolicy({
    maxAttempts: item.maxAttempts,
    initialBackoffMs: numberToUint64(item.initialBackoffMs, 'initialBackoffMs'),
    maxBackoffMs: numberToUint64(item.maxBackoffMs, 'maxBackoffMs'),
    multiplier: item.multiplier,
  });
}

function workflowTriggerFromProto(item: ProtoWorkflowTrigger): WorkflowTrigger {
  return {
    workflowId: item.workflowId,
    workflowRevision: numberFromLong(item.workflowRevision, 'workflowRevision'),
    triggerId: item.triggerId,
    nodeId: item.nodeId,
    name: item.name,
    kind: workflowTriggerKindFromProto(item.kind),
    enabled: item.enabled,
    config: structFromProto(item.config),
    nextRunAt: item.nextRunAt,
    updatedAt: item.updatedAt,
  };
}

function workflowValidationIssueFromProto(item: ProtoWorkflowValidationIssue): WorkflowValidationIssue {
  return {
    severity: workflowValidationSeverityFromProto(item.severity),
    code: item.code,
    path: item.path,
    message: item.message,
    nodeId: item.nodeId,
    edgeId: item.edgeId,
    triggerId: item.triggerId,
  };
}

function workflowNodeTypeDescriptorFromProto(item: ProtoWorkflowNodeTypeDescriptor): WorkflowNodeTypeDescriptor {
  return {
    type: item.type,
    version: item.version,
    displayName: item.displayName,
    description: item.description,
    category: item.category,
    configSchema: structFromProto(item.configSchema),
    inputSchema: structFromProto(item.inputSchema),
    outputSchema: structFromProto(item.outputSchema),
    hasSideEffects: item.hasSideEffects,
    isTrigger: item.isTrigger,
    supportsRetries: item.supportsRetries,
    requiresSandbox: item.requiresSandbox,
  };
}

function workflowRunFromProto(item: ProtoWorkflowRun): WorkflowRun {
  return {
    runId: item.runId,
    workflowId: item.workflowId,
    workflowName: item.workflowName,
    workflowRevision: numberFromLong(item.workflowRevision, 'workflowRevision'),
    specHash: item.specHash,
    triggerId: item.triggerId,
    triggerNodeId: item.triggerNodeId,
    status: workflowRunStatusFromProto(item.status),
    input: valueFromProto(item.input),
    output: valueFromProto(item.output),
    clientRequestId: item.clientRequestId,
    correlationId: item.correlationId,
    parentEventId: item.parentEventId,
    parentRunId: item.parentRunId,
    eventChainDepth: item.eventChainDepth,
    totalNodeCount: item.totalNodeCount,
    completedNodeCount: item.completedNodeCount,
    failedNodeCount: item.failedNodeCount,
    error: item.error,
    cancelReason: item.cancelReason,
    createdAt: item.createdAt,
    startedAt: item.startedAt,
    completedAt: item.completedAt,
    updatedAt: item.updatedAt,
    durationMs: numberFromLong(item.durationMs, 'durationMs'),
    cancelRequestedAt: item.cancelRequestedAt,
  };
}

function workflowNodeRunFromProto(item: ProtoWorkflowNodeRun): WorkflowNodeRun {
  return {
    runId: item.runId,
    workflowId: item.workflowId,
    workflowRevision: numberFromLong(item.workflowRevision, 'workflowRevision'),
    nodeId: item.nodeId,
    nodeName: item.nodeName,
    nodeType: item.nodeType,
    status: workflowNodeRunStatusFromProto(item.status),
    input: valueFromProto(item.input),
    output: valueFromProto(item.output),
    rawOutput: item.rawOutput,
    error: item.error,
    currentAttempt: item.currentAttempt,
    maxAttempts: item.maxAttempts,
    sandboxId: item.sandboxId,
    leaseOwner: item.leaseOwner,
    leaseExpiresAt: item.leaseExpiresAt,
    artifacts: item.artifacts.map(workflowArtifactFromProto),
    createdAt: item.createdAt,
    readyAt: item.readyAt,
    startedAt: item.startedAt,
    completedAt: item.completedAt,
    updatedAt: item.updatedAt,
    durationMs: numberFromLong(item.durationMs, 'durationMs'),
  };
}

function workflowNodeAttemptFromProto(item: ProtoWorkflowNodeAttempt): WorkflowNodeAttempt {
  return {
    attemptId: item.attemptId,
    runId: item.runId,
    nodeId: item.nodeId,
    attempt: item.attempt,
    executionId: item.executionId,
    idempotencyKey: item.idempotencyKey,
    status: workflowNodeAttemptStatusFromProto(item.status),
    input: valueFromProto(item.input),
    output: valueFromProto(item.output),
    rawOutput: item.rawOutput,
    error: item.error,
    outputTruncated: item.outputTruncated,
    artifacts: item.artifacts.map(workflowArtifactFromProto),
    createdAt: item.createdAt,
    startedAt: item.startedAt,
    completedAt: item.completedAt,
    durationMs: numberFromLong(item.durationMs, 'durationMs'),
  };
}

function workflowArtifactFromProto(item: ProtoWorkflowArtifact): WorkflowArtifact {
  return {
    artifactId: item.artifactId,
    name: item.name,
    mediaType: item.mediaType,
    path: item.path,
    sizeBytes: numberFromLong(item.sizeBytes, 'sizeBytes'),
    sha256: item.sha256,
    truncated: item.truncated,
  };
}

function workflowRunEventFromProto(item: ProtoWorkflowRunEvent): WorkflowRunEvent {
  return {
    eventId: item.eventId,
    runId: item.runId,
    sequence: numberFromLong(item.sequence, 'sequence'),
    type: workflowRunEventTypeFromProto(item.type),
    nodeId: item.nodeId,
    attemptId: item.attemptId,
    runStatus: workflowRunStatusFromProto(item.runStatus),
    nodeStatus: workflowNodeRunStatusFromProto(item.nodeStatus),
    data: valueFromProto(item.data),
    createdAt: item.createdAt,
  };
}

function structToProto(value: JsonObject): Struct {
  return Struct.fromJson(normalizeJsonValue(value) as ProtobufJsonValue);
}

function structFromProto(value?: Struct): JsonObject {
  if (!value) return {};
  const normalized = normalizeJsonValue(value.toJson());
  if (normalized === null || Array.isArray(normalized) || typeof normalized !== 'object') {
    throw new TypeError('protobuf Struct did not contain a JSON object');
  }
  return normalized;
}

function jsonValueToProto(value: JsonValue): Value {
  return Value.fromJson(normalizeJsonValue(value) as ProtobufJsonValue);
}

function valueFromProto(value?: Value): JsonValue {
  return value ? normalizeJsonValue(value.toJson()) : null;
}

function normalizeJsonValue(value: unknown, path = '$', seen = new WeakSet<object>()): JsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError(`${path} must contain a finite number`);
    return value;
  }
  if (typeof value === 'bigint') return numberFromLong(value, path);
  if (typeof value !== 'object') throw new TypeError(`${path} contains a non-JSON value`);
  if (seen.has(value)) throw new TypeError(`${path} contains a circular reference`);

  seen.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item, index) => normalizeJsonValue(item, `${path}[${index}]`, seen));
    }
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError(`${path} must contain a plain JSON object`);
    }
    const result: JsonObject = {};
    for (const [key, item] of Object.entries(value)) {
      result[key] = normalizeJsonValue(item, `${path}.${key}`, seen);
    }
    return result;
  } finally {
    seen.delete(value);
  }
}

function numberFromLong(value: bigint, field: string): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result)) {
    throw new RangeError(`${field} exceeds JavaScript's safe integer range`);
  }
  return result;
}

function numberToUint64(value: number, field: string): bigint {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${field} must be a non-negative safe integer`);
  }
  return BigInt(value);
}

function workflowTriggerKindFromProto(value: ProtoWorkflowTriggerKind): WorkflowTriggerKind {
  if (value === ProtoWorkflowTriggerKind.CRON) return 'cron';
  if (value === ProtoWorkflowTriggerKind.INTERVAL) return 'interval';
  if (value === ProtoWorkflowTriggerKind.WEBHOOK) return 'webhook';
  if (value === ProtoWorkflowTriggerKind.EVENT) return 'event';
  return 'manual';
}

function workflowTriggerKindToProto(value: WorkflowTriggerKind): ProtoWorkflowTriggerKind {
  if (value === 'cron') return ProtoWorkflowTriggerKind.CRON;
  if (value === 'interval') return ProtoWorkflowTriggerKind.INTERVAL;
  if (value === 'webhook') return ProtoWorkflowTriggerKind.WEBHOOK;
  if (value === 'event') return ProtoWorkflowTriggerKind.EVENT;
  return ProtoWorkflowTriggerKind.MANUAL;
}

function workflowRunConcurrencyPolicyFromProto(
  value = ProtoWorkflowRunConcurrencyPolicy.UNSPECIFIED,
): WorkflowRunConcurrencyPolicy {
  return value === ProtoWorkflowRunConcurrencyPolicy.PARALLEL ? 'parallel' : 'serial';
}

function workflowRunConcurrencyPolicyToProto(
  value: WorkflowRunConcurrencyPolicy,
): ProtoWorkflowRunConcurrencyPolicy {
  return value === 'parallel'
    ? ProtoWorkflowRunConcurrencyPolicy.PARALLEL
    : ProtoWorkflowRunConcurrencyPolicy.SERIAL;
}

function workflowNodeFailurePolicyFromProto(value: ProtoWorkflowNodeFailurePolicy): WorkflowNodeFailurePolicy {
  return value === ProtoWorkflowNodeFailurePolicy.CONTINUE ? 'continue' : 'fail_workflow';
}

function workflowNodeFailurePolicyToProto(value: WorkflowNodeFailurePolicy): ProtoWorkflowNodeFailurePolicy {
  return value === 'continue'
    ? ProtoWorkflowNodeFailurePolicy.CONTINUE
    : ProtoWorkflowNodeFailurePolicy.FAIL_WORKFLOW;
}

function workflowValidationSeverityFromProto(value: ProtoWorkflowValidationSeverity): WorkflowValidationSeverity {
  if (value === ProtoWorkflowValidationSeverity.WARNING) return 'warning';
  if (value === ProtoWorkflowValidationSeverity.ERROR) return 'error';
  return 'unspecified';
}

function workflowRunStatusFromProto(value: ProtoWorkflowRunStatus): WorkflowRunStatus {
  if (value === ProtoWorkflowRunStatus.QUEUED) return 'queued';
  if (value === ProtoWorkflowRunStatus.RUNNING) return 'running';
  if (value === ProtoWorkflowRunStatus.CANCELING) return 'canceling';
  if (value === ProtoWorkflowRunStatus.SUCCEEDED) return 'succeeded';
  if (value === ProtoWorkflowRunStatus.FAILED) return 'failed';
  if (value === ProtoWorkflowRunStatus.CANCELED) return 'canceled';
  return 'unspecified';
}

function workflowRunStatusToProto(value: WorkflowRunStatus): ProtoWorkflowRunStatus {
  if (value === 'queued') return ProtoWorkflowRunStatus.QUEUED;
  if (value === 'running') return ProtoWorkflowRunStatus.RUNNING;
  if (value === 'canceling') return ProtoWorkflowRunStatus.CANCELING;
  if (value === 'succeeded') return ProtoWorkflowRunStatus.SUCCEEDED;
  if (value === 'failed') return ProtoWorkflowRunStatus.FAILED;
  if (value === 'canceled') return ProtoWorkflowRunStatus.CANCELED;
  return ProtoWorkflowRunStatus.UNSPECIFIED;
}

function workflowNodeRunStatusFromProto(value: ProtoWorkflowNodeRunStatus): WorkflowNodeRunStatus {
  if (value === ProtoWorkflowNodeRunStatus.BLOCKED) return 'blocked';
  if (value === ProtoWorkflowNodeRunStatus.READY) return 'ready';
  if (value === ProtoWorkflowNodeRunStatus.RUNNING) return 'running';
  if (value === ProtoWorkflowNodeRunStatus.RETRY_WAIT) return 'retry_wait';
  if (value === ProtoWorkflowNodeRunStatus.SUCCEEDED) return 'succeeded';
  if (value === ProtoWorkflowNodeRunStatus.FAILED) return 'failed';
  if (value === ProtoWorkflowNodeRunStatus.SKIPPED) return 'skipped';
  if (value === ProtoWorkflowNodeRunStatus.CANCELED) return 'canceled';
  return 'unspecified';
}

function workflowNodeAttemptStatusFromProto(value: ProtoWorkflowNodeAttemptStatus): WorkflowNodeAttemptStatus {
  if (value === ProtoWorkflowNodeAttemptStatus.PENDING) return 'pending';
  if (value === ProtoWorkflowNodeAttemptStatus.RUNNING) return 'running';
  if (value === ProtoWorkflowNodeAttemptStatus.SUCCEEDED) return 'succeeded';
  if (value === ProtoWorkflowNodeAttemptStatus.FAILED) return 'failed';
  if (value === ProtoWorkflowNodeAttemptStatus.CANCELED) return 'canceled';
  if (value === ProtoWorkflowNodeAttemptStatus.INTERRUPTED) return 'interrupted';
  if (value === ProtoWorkflowNodeAttemptStatus.UNKNOWN) return 'unknown';
  return 'unspecified';
}

function workflowRunEventTypeFromProto(value: ProtoWorkflowRunEventType): WorkflowRunEventType {
  if (value === ProtoWorkflowRunEventType.RUN_QUEUED) return 'run_queued';
  if (value === ProtoWorkflowRunEventType.RUN_STARTED) return 'run_started';
  if (value === ProtoWorkflowRunEventType.RUN_CANCEL_REQUESTED) return 'run_cancel_requested';
  if (value === ProtoWorkflowRunEventType.RUN_SUCCEEDED) return 'run_succeeded';
  if (value === ProtoWorkflowRunEventType.RUN_FAILED) return 'run_failed';
  if (value === ProtoWorkflowRunEventType.RUN_CANCELED) return 'run_canceled';
  if (value === ProtoWorkflowRunEventType.NODE_READY) return 'node_ready';
  if (value === ProtoWorkflowRunEventType.NODE_STARTED) return 'node_started';
  if (value === ProtoWorkflowRunEventType.NODE_RETRY_SCHEDULED) return 'node_retry_scheduled';
  if (value === ProtoWorkflowRunEventType.NODE_SUCCEEDED) return 'node_succeeded';
  if (value === ProtoWorkflowRunEventType.NODE_FAILED) return 'node_failed';
  if (value === ProtoWorkflowRunEventType.NODE_SKIPPED) return 'node_skipped';
  if (value === ProtoWorkflowRunEventType.NODE_CANCELED) return 'node_canceled';
  if (value === ProtoWorkflowRunEventType.ATTEMPT_INTERRUPTED) return 'attempt_interrupted';
  if (value === ProtoWorkflowRunEventType.NODE_OUTPUT) return 'node_output';
  if (value === ProtoWorkflowRunEventType.NODE_LOG) return 'node_log';
  return 'unspecified';
}
