<script lang="ts">
  import { createEventDispatcher } from 'svelte';

  import type { AgentDefinition } from '../../api/agents';
  import type { JsonObject } from '../../model/workflows';

  export let fieldName = '';
  export let schema: JsonObject = {};
  export let value: unknown = undefined;
  export let required = false;
  export let agents: AgentDefinition[] = [];

  const dispatch = createEventDispatcher<{ change: unknown }>();
  let jsonText = '';
  let jsonError = '';
  let focused = false;

  $: fieldType = String(schema.type || (['body', 'payload'].includes(fieldName) ? 'object' : inferType(value)));
  $: description = String(schema.description || '');
  $: enumValues = Array.isArray(schema.enum) ? schema.enum.map(String) : [];
  $: multiline = ['prompt', 'script', 'expression', 'message'].includes(fieldName);
  $: if (!focused && (fieldType === 'object' || (fieldType === 'array' && !isStringArraySchema(schema)))) {
    jsonText = value === undefined ? '' : JSON.stringify(value, null, 2);
  }

  function inferType(input: unknown): string {
    if (Array.isArray(input)) return 'array';
    if (input !== null && typeof input === 'object') return 'object';
    if (typeof input === 'number') return 'number';
    if (typeof input === 'boolean') return 'boolean';
    return 'string';
  }

  function isStringArraySchema(input: JsonObject): boolean {
    const items = input.items;
    return Boolean(items && typeof items === 'object' && !Array.isArray(items) && (items as JsonObject).type === 'string');
  }

  function updateText(event: Event): void {
    dispatch('change', (event.currentTarget as HTMLInputElement | HTMLTextAreaElement).value);
  }

  function updateNumber(event: Event): void {
    const raw = (event.currentTarget as HTMLInputElement).value;
    dispatch('change', raw === '' ? undefined : Number(raw));
  }

  function updateBoolean(event: Event): void {
    dispatch('change', (event.currentTarget as HTMLInputElement).checked);
  }

  function updateStringArray(event: Event): void {
    const items = (event.currentTarget as HTMLTextAreaElement).value
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean);
    dispatch('change', items);
  }

  function commitJSON(): void {
    focused = false;
    const raw = jsonText.trim();
    if (!raw) {
      jsonError = '';
      dispatch('change', fieldType === 'array' ? [] : {});
      return;
    }
    try {
      const parsed = JSON.parse(raw);
      if (fieldType === 'object' && (parsed === null || Array.isArray(parsed) || typeof parsed !== 'object')) {
        throw new Error('请输入 JSON 对象');
      }
      if (fieldType === 'array' && !Array.isArray(parsed)) {
        throw new Error('请输入 JSON 数组');
      }
      jsonError = '';
      dispatch('change', parsed);
    } catch (error) {
      jsonError = error instanceof Error ? error.message : '无效的 JSON';
    }
  }
</script>

<label class="schema-field" class:has-error={Boolean(jsonError)}>
  <span class="field-label">
    <b>{fieldName}</b>
    {#if required}<em>必填</em>{/if}
  </span>

  {#if fieldName === 'agent_definition_id'}
    <select value={String(value ?? '')} on:change={updateText}>
      <option value="">选择智能体</option>
      {#each agents.filter((agent) => agent.enabled && !agent.deletedAt) as agent}
        <option value={agent.id}>{agent.name} · {agent.provider}</option>
      {/each}
    </select>
  {:else if enumValues.length}
    <select value={String(value ?? '')} on:change={updateText}>
      <option value="">请选择</option>
      {#each enumValues as option}
        <option value={option}>{option}</option>
      {/each}
    </select>
  {:else if fieldType === 'boolean'}
    <span class="boolean-control">
      <input type="checkbox" checked={Boolean(value)} on:change={updateBoolean} />
      <span>{value ? '已开启' : '已关闭'}</span>
    </span>
  {:else if fieldType === 'integer' || fieldType === 'number'}
    <input type="number" value={value === undefined ? '' : Number(value)} min={schema.minimum !== undefined ? Number(schema.minimum) : undefined} on:input={updateNumber} />
  {:else if fieldType === 'array' && isStringArraySchema(schema)}
    <textarea
      class="compact-textarea"
      value={Array.isArray(value) ? value.join('\n') : ''}
      placeholder="每行一项"
      on:input={updateStringArray}
    ></textarea>
  {:else if fieldType === 'object' || fieldType === 'array'}
    <textarea
      class="json-textarea"
      bind:value={jsonText}
      spellcheck="false"
      on:focus={() => { focused = true; }}
      on:blur={commitJSON}
    ></textarea>
  {:else if multiline}
    <textarea value={String(value ?? '')} spellcheck="false" on:input={updateText}></textarea>
  {:else}
    <input type="text" value={String(value ?? '')} on:input={updateText} />
  {/if}

  {#if jsonError}
    <small class="field-error">{jsonError}</small>
  {:else if description}
    <small>{description}</small>
  {/if}
</label>

<style>
  .schema-field {
    min-width: 0;
    display: grid;
    gap: 5px;
  }

  .field-label {
    display: flex;
    align-items: baseline;
    gap: 6px;
    color: var(--text);
    font-size: 11px;
  }

  .field-label b {
    overflow-wrap: anywhere;
    font-family: var(--mono);
    font-weight: 600;
  }

  .field-label em {
    color: var(--danger);
    font-size: 9px;
    font-style: normal;
    font-weight: 500;
  }

  input,
  select,
  textarea {
    min-height: 32px;
    padding: 6px 8px;
    font-size: 12px;
  }

  textarea {
    min-height: 78px;
    resize: vertical;
  }

  .compact-textarea { min-height: 58px; }
  .json-textarea { min-height: 108px; }

  small {
    color: var(--muted);
    font-size: 10px;
    line-height: 15px;
  }

  .boolean-control {
    min-height: 32px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border: 1px solid var(--line-strong);
    border-radius: 6px;
    background: #fff;
    color: var(--muted);
    font-size: 11px;
  }

  .boolean-control input { min-height: 0; }
  .has-error textarea { border-color: var(--danger); }
  .field-error { color: var(--danger); }
</style>
