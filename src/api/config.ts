import { capabilityClient, configClient } from './client';
import { apiFetch, apiFetchJson } from './http';

export type CapabilityGatewayConfig = {
  addr: string;
  tokenSet: boolean;
};

export type CapabilityStatus = {
  configured: boolean;
  ok: boolean;
  status: string;
  serviceCount: number;
  error: string;
  runtimeConfigured: boolean;
  proxyListenConfigured: boolean;
  proxyTargetConfigured: boolean;
};

export type LLMProviderScope = 'system' | 'env_default' | 'session_env';
export type LLMProviderType = 'openai' | 'anthropic';
export type LLMWireAPI = 'responses' | 'chat_completions' | 'messages';

export type LLMProviderModelConfig = {
  modelId: string;
  name: string;
  description: string;
  defaultModel: boolean;
  enabled: boolean;
  scope: string;
  wireApi: string;
  weight: number;
};

// Management projection returned by ConfigService. The API key is deliberately
// write-only: callers only receive apiKeySet and never the stored secret.
export type LLMProviderConfig = {
  providerId: string;
  name: string;
  providerType: string;
  defaultWireApi: string;
  baseUrl: string;
  apiKeySet: boolean;
  authHeader: string;
  authScheme: string;
  headersJson: string;
  useGenericResponsesTextParts: boolean;
  weight: number;
  enabled: boolean;
  scope: string;
  editable: boolean;
  activeFacadeTokenCount: number;
  models: LLMProviderModelConfig[];
  createdAt: string;
  updatedAt: string;
};

export type LLMProviderTestResult = {
  ok: boolean;
  message: string;
  latencyMs: number;
  model: string;
};

type RawLLMProviderModelConfig = Partial<LLMProviderModelConfig> & {
  model?: Partial<LLMProviderModelConfig>;
};

type RawLLMProviderConfig = Partial<LLMProviderConfig> & {
  provider?: Partial<LLMProviderConfig>;
  models?: RawLLMProviderModelConfig[];
};

type ListLLMProviderConfigsResponse = {
  providers?: RawLLMProviderConfig[];
  configs?: RawLLMProviderConfig[];
};

type SaveLLMProviderConfigResponse = {
  provider?: RawLLMProviderConfig;
};

type TestLLMProviderConfigResponse = Partial<LLMProviderTestResult> & {
  error?: string;
};

const configServicePath = '/agentcompose.v1.ConfigService';
const connectJsonHeaders = { 'connect-protocol-version': '1' };

function llmModelFromResponse(item: RawLLMProviderModelConfig): LLMProviderModelConfig {
  const model = item.model ?? item;
  return {
    modelId: String(model.modelId ?? item.modelId ?? ''),
    name: String(model.name ?? model.modelId ?? item.modelId ?? ''),
    description: String(model.description ?? ''),
    defaultModel: Boolean(model.defaultModel),
    enabled: Boolean(model.enabled),
    scope: String(model.scope ?? 'system'),
    wireApi: String(item.wireApi ?? ''),
    weight: Number(item.weight ?? 0),
  };
}

function llmProviderFromResponse(item: RawLLMProviderConfig): LLMProviderConfig {
  const provider = item.provider ?? item;
  return {
    providerId: String(provider.providerId ?? ''),
    name: String(provider.name ?? provider.providerId ?? ''),
    providerType: String(provider.providerType ?? 'openai'),
    defaultWireApi: String(provider.defaultWireApi ?? 'responses'),
    baseUrl: String(provider.baseUrl ?? ''),
    apiKeySet: Boolean(item.apiKeySet ?? provider.apiKeySet),
    authHeader: String(provider.authHeader ?? 'Authorization'),
    authScheme: String(provider.authScheme ?? 'Bearer'),
    headersJson: String(provider.headersJson ?? '{}'),
    useGenericResponsesTextParts: Boolean(provider.useGenericResponsesTextParts),
    weight: Number(provider.weight ?? 0),
    enabled: Boolean(provider.enabled),
    scope: String(provider.scope ?? 'system'),
    editable: Boolean(provider.editable),
    activeFacadeTokenCount: Number(item.activeFacadeTokenCount ?? provider.activeFacadeTokenCount ?? 0),
    models: (item.models ?? provider.models ?? []).map(llmModelFromResponse),
    createdAt: String(provider.createdAt ?? ''),
    updatedAt: String(provider.updatedAt ?? ''),
  };
}

function llmProviderForRequest(provider: LLMProviderConfig): Record<string, unknown> {
  return {
    providerId: provider.providerId,
    name: provider.name,
    providerType: provider.providerType,
    defaultWireApi: provider.defaultWireApi,
    baseUrl: provider.baseUrl,
    authHeader: provider.authHeader,
    authScheme: provider.authScheme,
    headersJson: provider.headersJson,
    useGenericResponsesTextParts: provider.useGenericResponsesTextParts,
    weight: provider.weight,
    enabled: provider.enabled,
    scope: provider.scope,
    editable: provider.editable,
    models: provider.models.map((model) => ({
      modelId: model.modelId,
      name: model.name,
      description: model.description,
      defaultModel: model.defaultModel,
      enabled: model.enabled,
      scope: model.scope,
      wireApi: model.wireApi,
      weight: model.weight,
    })),
  };
}

export async function listLLMProviderConfigs(): Promise<LLMProviderConfig[]> {
  const response = await apiFetchJson<ListLLMProviderConfigsResponse>(
    `${configServicePath}/ListLLMProviderConfigs`,
    { method: 'POST', headers: connectJsonHeaders, body: JSON.stringify({ includeAuto: true }) },
  );
  return (response.providers ?? response.configs ?? [])
    .map(llmProviderFromResponse)
    .filter((provider) => provider.scope !== 'session_env');
}

export async function saveLLMProviderConfig(
  provider: LLMProviderConfig,
  apiKey: string,
  clearApiKey: boolean,
): Promise<LLMProviderConfig> {
  const response = await apiFetchJson<SaveLLMProviderConfigResponse>(
    `${configServicePath}/SaveLLMProviderConfig`,
    {
      method: 'POST',
      headers: connectJsonHeaders,
      body: JSON.stringify({ provider: llmProviderForRequest(provider), apiKey, clearApiKey }),
    },
  );
  if (!response.provider) {
    throw new Error('模型 Provider 保存失败');
  }
  return llmProviderFromResponse(response.provider);
}

export async function deleteLLMProviderConfig(providerId: string): Promise<void> {
  await apiFetchJson<Record<string, never>>(
    `${configServicePath}/DeleteLLMProviderConfig`,
    { method: 'POST', headers: connectJsonHeaders, body: JSON.stringify({ providerId }) },
  );
}

export async function testLLMProviderConfig(
  provider: LLMProviderConfig,
  apiKey: string,
  modelId: string,
): Promise<LLMProviderTestResult> {
  const response = await apiFetchJson<TestLLMProviderConfigResponse>(
    `${configServicePath}/TestLLMProviderConfig`,
    {
      method: 'POST',
      headers: connectJsonHeaders,
      body: JSON.stringify({ provider: llmProviderForRequest(provider), apiKey, modelId }),
    },
  );
  return {
    ok: Boolean(response.ok),
    message: String(response.message ?? response.error ?? (response.ok ? '连接成功' : '连接失败')),
    latencyMs: Number(response.latencyMs ?? 0),
    model: String(response.model ?? ''),
  };
}

export async function getCapabilityGatewayConfig(): Promise<CapabilityGatewayConfig> {
  const response = await configClient.getCapabilityGatewayConfig({});
  return { addr: response.addr, tokenSet: response.tokenSet };
}

// updateCapabilityGatewayConfig saves the OctoBus connection. An empty token
// clears the stored token.
export async function updateCapabilityGatewayConfig(addr: string, token: string): Promise<CapabilityGatewayConfig> {
  const response = await configClient.updateCapabilityGatewayConfig({ addr, token });
  return { addr: response.addr, tokenSet: response.tokenSet };
}

export async function getCapabilityStatus(): Promise<CapabilityStatus> {
  const response = await capabilityClient.getCapabilityStatus({});
  return {
    configured: response.configured,
    ok: response.ok,
    status: response.status,
    serviceCount: response.serviceCount,
    error: response.error,
    runtimeConfigured: response.runtimeConfigured,
    proxyListenConfigured: response.proxyListenConfigured,
    proxyTargetConfigured: response.proxyTargetConfigured,
  };
}

export type CapabilitySet = {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
};

export async function listCapabilitySets(): Promise<CapabilitySet[]> {
  const response = await capabilityClient.listCapabilitySets({});
  return response.capsets.map((item) => ({
    id: item.id,
    name: item.name,
    description: item.description,
    enabled: item.enabled,
  }));
}

export type CapabilityMethodInfo = {
  methodFullName: string;
  serviceId: string;
  instanceId: string;
  backendInstanceStatus: string;
};

export async function getCapabilityCatalog(capsetId: string): Promise<CapabilityMethodInfo[]> {
  const response = await capabilityClient.getCapabilityCatalog({ capsetId });
  return response.methods.map((method) => ({
    methodFullName: method.methodFullName,
    serviceId: method.serviceId,
    instanceId: method.instanceId,
    backendInstanceStatus: method.backendInstanceStatus,
  }));
}

export type EnvItem = {
  name: string;
  value: string;
  secret: boolean;
  valueKnown: boolean;
};

export type WorkspaceFileEntry = {
  path: string;
  dir: boolean;
  size: number;
  updatedAt: string;
};

export type WorkspacePreset = {
  id: string;
  name: string;
  type: string;
  configJson: string;
  comment: string;
  createdAt: string;
  updatedAt: string;
};

export type WorkspacePresetInput = {
  name: string;
  type: string;
  configJson: string;
  comment: string;
};

export type WebhookSource = {
  id: string;
  name: string;
  enabled: boolean;
  provider: string;
  topicPrefix: string;
  hasToken: boolean;
  signatureType: string;
  hasSignatureSecret: boolean;
  bodyLimitBytes: number;
  createdAt: string;
  updatedAt: string;
};

export type WebhookSourceInput = {
  name: string;
  enabled: boolean;
  provider: string;
  topicPrefix: string;
  token: string;
  clearToken: boolean;
  signatureType: string;
  signatureSecret: string;
  clearSignature: boolean;
  bodyLimitBytes: number;
};

type WebhookSourceResponseItem = {
  id: string;
  name: string;
  enabled: boolean;
  provider: string;
  topic_prefix: string;
  has_token: boolean;
  signature_type?: string;
  has_signature_secret?: boolean;
  body_limit_bytes: number;
  created_at: string;
  updated_at: string;
};

type WebhookSourceListResponse = {
  items?: WebhookSourceResponseItem[];
};

type WebhookSourceResponse = {
  source?: WebhookSourceResponseItem;
};

export async function listEnvItems(): Promise<EnvItem[]> {
  const response = await configClient.getGlobalEnvConfig({});
  return response.envItems.map((item) => ({
    name: item.name,
    value: item.secret && item.value ? '' : item.value,
    secret: item.secret,
    valueKnown: !item.secret || !item.value,
  }));
}

export async function updateEnvItems(envItems: EnvItem[]): Promise<void> {
  await configClient.updateGlobalEnvConfig({
    envItems: envItems
      .filter((item) => item.name.trim())
      .map((item) => ({
        name: item.name.trim(),
        value: item.value,
        secret: item.secret,
      })),
  });
}

export async function listWorkspacePresets(): Promise<WorkspacePreset[]> {
  const response = await configClient.listWorkspaceConfigs({});
  return response.workspaces.map((item) => ({
    id: item.id,
    name: item.name,
    type: item.type,
    configJson: item.configJson,
    comment: item.comment,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  }));
}

export async function createWorkspacePreset(input: WorkspacePresetInput): Promise<WorkspacePreset> {
  const response = await configClient.createWorkspaceConfig({
    name: input.name.trim(),
    type: input.type,
    configJson: input.configJson,
    comment: input.comment.trim(),
  });
  if (!response.workspace) {
    throw new Error('Workspace 配置保存失败');
  }
  return workspaceFromResponse(response.workspace);
}

export async function updateWorkspacePreset(id: string, input: WorkspacePresetInput): Promise<WorkspacePreset> {
  const response = await configClient.updateWorkspaceConfig({
    workspaceId: id,
    name: input.name.trim(),
    type: input.type,
    configJson: input.configJson,
    comment: input.comment.trim(),
  });
  if (!response.workspace) {
    throw new Error('Workspace 配置保存失败');
  }
  return workspaceFromResponse(response.workspace);
}

export async function deleteWorkspacePreset(id: string): Promise<void> {
  await configClient.deleteWorkspaceConfig({ workspaceId: id });
}

type WorkspaceFilesResponse = {
  files?: Array<{ path: string; dir: boolean; size: number; updated_at: string }>;
};

function workspaceFilesFromResponse(response: WorkspaceFilesResponse): WorkspaceFileEntry[] {
  return (response.files ?? []).map((item) => ({
    path: item.path,
    dir: item.dir,
    size: item.size,
    updatedAt: item.updated_at,
  }));
}

export async function listWorkspaceFiles(workspaceId: string): Promise<WorkspaceFileEntry[]> {
  const response = await apiFetchJson<WorkspaceFilesResponse>(
    `/api/agent-compose/workspaces/${encodeURIComponent(workspaceId)}/files`,
  );
  return workspaceFilesFromResponse(response);
}

export async function uploadWorkspaceArchive(workspaceId: string, file: File): Promise<WorkspaceFileEntry[]> {
  const formData = new FormData();
  formData.set('upload_type', 'archive');
  formData.set('file', file);
  const response = await apiFetchJson<WorkspaceFilesResponse>(
    `/api/agent-compose/workspaces/${encodeURIComponent(workspaceId)}/upload`,
    { method: 'POST', body: formData },
  );
  return workspaceFilesFromResponse(response);
}

export async function listWebhookSources(): Promise<WebhookSource[]> {
  const response = await apiFetchJson<WebhookSourceListResponse>('/api/webhook-sources');
  return (response.items ?? []).map(webhookSourceFromResponse);
}

export async function saveWebhookSource(id: string, input: WebhookSourceInput): Promise<WebhookSource> {
  const response = await apiFetchJson<WebhookSourceResponse>(
    `/api/webhook-sources/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify({
        name: input.name.trim(),
        enabled: input.enabled,
        provider: input.provider.trim(),
        topic_prefix: input.topicPrefix.trim(),
        token: input.token,
        clear_token: input.clearToken,
        signature_type: input.signatureType.trim(),
        signature_secret: input.signatureSecret,
        clear_signature: input.clearSignature,
        body_limit_bytes: input.bodyLimitBytes,
      }),
    },
  );
  if (!response.source) {
    throw new Error('Webhook 来源保存失败');
  }
  return webhookSourceFromResponse(response.source);
}

export async function deleteWebhookSource(id: string): Promise<void> {
  await apiFetch(`/api/webhook-sources/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

function workspaceFromResponse(item: NonNullable<Awaited<ReturnType<typeof configClient.createWorkspaceConfig>>['workspace']>): WorkspacePreset {
  return {
    id: item.id,
    name: item.name,
    type: item.type,
    configJson: item.configJson,
    comment: item.comment,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function webhookSourceFromResponse(item: WebhookSourceResponseItem): WebhookSource {
  return {
    id: item.id,
    name: item.name,
    enabled: item.enabled,
    provider: item.provider,
    topicPrefix: item.topic_prefix,
    hasToken: item.has_token,
    signatureType: item.signature_type ?? '',
    hasSignatureSecret: item.has_signature_secret ?? false,
    bodyLimitBytes: item.body_limit_bytes,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
  };
}
