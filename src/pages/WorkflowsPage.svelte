<script lang="ts">
  import ApartmentOutlined from '@ant-design/icons-svg/es/asn/ApartmentOutlined';
  import DeleteOutlined from '@ant-design/icons-svg/es/asn/DeleteOutlined';
  import EditOutlined from '@ant-design/icons-svg/es/asn/EditOutlined';
  import PlusOutlined from '@ant-design/icons-svg/es/asn/PlusOutlined';
  import ReloadOutlined from '@ant-design/icons-svg/es/asn/ReloadOutlined';
  import SearchOutlined from '@ant-design/icons-svg/es/asn/SearchOutlined';
  import { createEventDispatcher, onMount, tick } from 'svelte';

  import AntIcon from '../components/AntIcon.svelte';
  import {
    createWorkflow,
    deleteWorkflow,
    listWorkflows,
    setWorkflowEnabled,
  } from '../api/workflows';
  import { defaultWorkflowSpec, type WorkflowSummary } from '../model/workflows';
  import { stripAppBase } from '../paths';
  import { formatBeijingTime } from '../time';
  import { currentQueryParams, updateQueryParams } from '../url';

  type StatusFilter = 'all' | 'enabled' | 'disabled' | 'draft' | 'published';

  const dispatch = createEventDispatcher<{ dirtyChange: boolean; busyChange: boolean }>();

  let workflows: WorkflowSummary[] = [];
  let totalCount = 0;
  let loading = true;
  let error = '';
  let message = '';
  let query = '';
  let appliedQuery = '';
  let statusFilter: StatusFilter = 'all';
  let editorId = '';
  let showCreateDialog = false;
  let createName = '';
  let createDescription = '';
  let createError = '';
  let actionId = '';
  let deletingId = '';
  let createNameInput: HTMLInputElement | null = null;
  let createDialogElement: HTMLDivElement | null = null;
  let createDialogOpener: HTMLElement | null = null;
  let editorDirty = false;
  let editorBusy = false;
  let pageBusy = false;
  let reportedBusy = false;
  let loadVersion = 0;
  let disposed = false;
  let workflowEditorPromise: Promise<typeof import('../components/workflows/WorkflowEditor.svelte')> | null = null;

  $: visibleWorkflows = workflows.filter((item) => {
    if (statusFilter === 'enabled') return item.enabled;
    if (statusFilter === 'disabled') return !item.enabled;
    if (statusFilter === 'draft') return item.currentRevision === 0 || item.draftSpecHash !== item.currentSpecHash;
    if (statusFilter === 'published') return item.currentRevision > 0;
    return true;
  });
  $: enabledCount = workflows.filter((item) => item.enabled).length;
  $: runningCount = workflows.reduce((total, item) => total + item.runningRunCount, 0);
  $: draftCount = workflows.filter((item) => item.currentRevision === 0 || item.draftSpecHash !== item.currentSpecHash).length;
  $: pageBusy = actionId === 'create' || editorBusy;
  $: if (pageBusy !== reportedBusy) {
    reportedBusy = pageBusy;
    dispatch('busyChange', pageBusy);
  }

  onMount(() => {
    syncFromURL();
    void load();
    const sync = () => syncFromURL();
    const handleDialogKeyboard = (event: KeyboardEvent) => {
      if (!showCreateDialog) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeCreateDialog();
      } else if (event.key === 'Tab') {
        trapDialogFocus(event, createDialogElement);
      }
    };
    window.addEventListener('popstate', sync);
    window.addEventListener('keydown', handleDialogKeyboard);
    return () => {
      disposed = true;
      window.removeEventListener('popstate', sync);
      window.removeEventListener('keydown', handleDialogKeyboard);
    };
  });

  function syncFromURL(): void {
    const currentPath = stripAppBase(window.location.pathname).replace(/\/+$/, '') || '/';
    if (currentPath !== '/workflows') return;
    const params = currentQueryParams();
    const nextEditorId = params.get('workflow') || '';
    if (editorId && nextEditorId !== editorId && editorBusy) {
      window.alert('工作流操作正在进行，请等待完成后再离开。');
      restoreEditorURL();
      return;
    }
    if (editorId && nextEditorId !== editorId && editorDirty) {
      if (!window.confirm('当前草稿尚未保存，确定离开编辑器吗？')) {
        restoreEditorURL();
        return;
      }
      updateEditorDirty(false);
    }
    editorId = nextEditorId;
  }

  function restoreEditorURL(): void {
    const url = new URL(window.location.href);
    url.searchParams.set('workflow', editorId);
    history.pushState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }

  function loadWorkflowEditor(): Promise<typeof import('../components/workflows/WorkflowEditor.svelte')> {
    workflowEditorPromise ||= import('../components/workflows/WorkflowEditor.svelte');
    return workflowEditorPromise;
  }

  async function load(): Promise<void> {
    const version = ++loadVersion;
    loading = true;
    error = '';
    try {
      const items: WorkflowSummary[] = [];
      let offset = 0;
      let nextTotalCount = 0;
      while (true) {
        const page = await listWorkflows({ query: appliedQuery, offset, limit: 200 });
        if (version !== loadVersion) return;
        items.push(...page.items);
        nextTotalCount = page.totalCount;
        if (!page.hasMore || page.nextOffset <= offset) break;
        offset = page.nextOffset;
      }
      workflows = items;
      totalCount = nextTotalCount;
    } catch (err) {
      if (version !== loadVersion) return;
      error = err instanceof Error ? err.message : String(err);
    } finally {
      if (version === loadVersion) loading = false;
    }
  }

  function applySearch(): void {
    appliedQuery = query.trim();
    void load();
  }

  function clearSearch(): void {
    query = '';
    appliedQuery = '';
    void load();
  }

  function openEditor(id: string): void {
    updateEditorDirty(false);
    editorId = id;
    updateQueryParams({ workflow: id });
  }

  function closeEditor(): void {
    updateEditorDirty(false);
    editorId = '';
    updateQueryParams({ workflow: null });
    void load();
  }

  function openCreate(event?: Event): void {
    createDialogOpener = event?.currentTarget instanceof HTMLElement
      ? event.currentTarget
      : document.activeElement instanceof HTMLElement ? document.activeElement : null;
    createName = '';
    createDescription = '';
    createError = '';
    showCreateDialog = true;
    void tick().then(() => createNameInput?.focus());
  }

  function closeCreateDialog(): void {
    if (actionId === 'create') return;
    showCreateDialog = false;
    void tick().then(() => {
      if (createDialogOpener?.isConnected) createDialogOpener.focus();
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

  async function createNewWorkflow(): Promise<void> {
    const name = createName.trim();
    if (!name) {
      createError = '请输入工作流名称';
      return;
    }
    actionId = 'create';
    createError = '';
    try {
      const spec = defaultWorkflowSpec(name);
      spec.description = createDescription.trim();
      const workflow = await createWorkflow(spec, `ui-create-${createRequestId()}`);
      if (disposed) return;
      showCreateDialog = false;
      createDialogOpener = null;
      openEditor(workflow.summary.workflowId);
    } catch (err) {
      if (disposed) return;
      createError = err instanceof Error ? err.message : String(err);
    } finally {
      actionId = '';
    }
  }

  async function toggleEnabled(workflow: WorkflowSummary, event: Event): Promise<void> {
    event.stopPropagation();
    const checkbox = event.currentTarget as HTMLInputElement;
    actionId = workflow.workflowId;
    error = '';
    try {
      const updated = await setWorkflowEnabled(workflow.workflowId, !workflow.enabled);
      workflows = workflows.map((item) => item.workflowId === updated.workflowId
        ? { ...item, enabled: updated.enabled, updatedAt: updated.updatedAt || item.updatedAt }
        : item);
      showMessage(updated.enabled ? '工作流已启用' : '工作流已停用');
    } catch (err) {
      checkbox.checked = workflow.enabled;
      error = err instanceof Error ? err.message : String(err);
    } finally {
      actionId = '';
    }
  }

  async function removeWorkflow(workflow: WorkflowSummary, event: Event): Promise<void> {
    event.stopPropagation();
    if (deletingId !== workflow.workflowId) {
      deletingId = workflow.workflowId;
      window.setTimeout(() => {
        if (deletingId === workflow.workflowId) deletingId = '';
      }, 5000);
      return;
    }
    actionId = workflow.workflowId;
    error = '';
    try {
      await deleteWorkflow(workflow.workflowId, '用户从工作流列表删除');
      workflows = workflows.filter((item) => item.workflowId !== workflow.workflowId);
      totalCount = Math.max(0, totalCount - 1);
      deletingId = '';
      showMessage('工作流已删除');
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    } finally {
      actionId = '';
    }
  }

  function draftLabel(item: WorkflowSummary): string {
    if (item.currentRevision === 0) return '未发布';
    if (item.draftSpecHash && item.draftSpecHash !== item.currentSpecHash) return '有草稿更改';
    return `revision ${item.currentRevision}`;
  }

  function createRequestId(): string {
    return typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function showMessage(text: string): void {
    message = text;
    window.setTimeout(() => {
      if (message === text) message = '';
    }, 3000);
  }

  function updateEditorDirty(value: boolean): void {
    if (editorDirty === value) return;
    editorDirty = value;
    dispatch('dirtyChange', value);
  }

  function updateEditorBusy(value: boolean): void {
    editorBusy = value;
  }
</script>

{#if editorId}
  <div class="workflows-page editor-mode" inert={showCreateDialog}>
    {#await loadWorkflowEditor()}
      <div class="editor-lazy-loading">正在加载编排画布...</div>
    {:then module}
      {@const WorkflowEditorComponent = module.default}
      <WorkflowEditorComponent
        workflowId={editorId}
        on:back={closeEditor}
        on:changed={load}
        on:dirty={(event) => updateEditorDirty(event.detail)}
        on:busy={(event) => updateEditorBusy(event.detail)}
      />
    {:catch loadError}
      <div class="workflow-alert" role="alert">{loadError instanceof Error ? loadError.message : String(loadError)}</div>
    {/await}
  </div>
{:else}
  <div class="workflows-page list-mode" inert={showCreateDialog}>
    <header class="workflow-page-head">
      <div>
        <span class="page-kicker">自动化编排</span>
        <h1>工作流</h1>
        <p>把固定任务、Agent 和外部动作组织成可发布的 DAG。</p>
      </div>
      <button class="primary create-workflow" type="button" on:click={openCreate}>
        <AntIcon definition={PlusOutlined} />
        <span>新建工作流</span>
      </button>
    </header>

    <section class="workflow-metrics" aria-label="工作流概览">
      <div><span>工作流</span><strong>{totalCount}</strong></div>
      <div><span>已启用</span><strong>{enabledCount}</strong></div>
      <div><span>运行中</span><strong>{runningCount}</strong></div>
      <div><span>待发布</span><strong>{draftCount}</strong></div>
    </section>

    <section class="workflow-list-panel">
      <div class="workflow-list-toolbar">
        <form class="workflow-search" on:submit|preventDefault={applySearch}>
          <AntIcon definition={SearchOutlined} />
          <input bind:value={query} placeholder="搜索名称或描述" aria-label="搜索工作流" />
          {#if query}<button type="button" on:click={clearSearch}>清除</button>{/if}
        </form>
        <select bind:value={statusFilter} aria-label="工作流状态">
          <option value="all">全部状态</option>
          <option value="enabled">已启用</option>
          <option value="disabled">已停用</option>
          <option value="draft">有草稿更改</option>
          <option value="published">已发布</option>
        </select>
        <button class="refresh-list" type="button" title="刷新列表" aria-label="刷新列表" disabled={loading} on:click={load}>
          <AntIcon definition={ReloadOutlined} />
        </button>
      </div>

      {#if error}
        <div class="workflow-alert" role="alert">{error}</div>
      {:else if message}
        <div class="workflow-alert success" role="status">{message}</div>
      {/if}

      <div class="workflow-list-head" aria-hidden="true">
        <span>名称</span>
        <span>状态</span>
        <span>结构</span>
        <span>更新时间</span>
        <span>操作</span>
      </div>

      {#if loading}
        <div class="workflow-list-loading">
          {#each Array(5) as _}
            <div></div>
          {/each}
        </div>
      {:else if !visibleWorkflows.length}
        <div class="workflow-empty">
          <span class="empty-mark"><AntIcon definition={ApartmentOutlined} /></span>
          <strong>{appliedQuery || statusFilter !== 'all' ? '没有匹配的工作流' : '还没有工作流'}</strong>
          <p>{appliedQuery || statusFilter !== 'all' ? '调整搜索或状态条件后重试。' : '新建一个工作流，从手动触发节点开始编排。'}</p>
          {#if !appliedQuery && statusFilter === 'all'}
            <button class="primary" type="button" on:click={openCreate}><AntIcon definition={PlusOutlined} />新建工作流</button>
          {/if}
        </div>
      {:else}
        <div class="workflow-list" role="list">
          {#each visibleWorkflows as workflow (workflow.workflowId)}
            <article class="workflow-row" role="listitem">
              <button class="workflow-identity" type="button" on:click={() => openEditor(workflow.workflowId)}>
                <span class="workflow-icon"><AntIcon definition={ApartmentOutlined} /></span>
                <div>
                  <strong>{workflow.name}</strong>
                  <p>{workflow.description || '暂无描述'}</p>
                  <small>{workflow.workflowId}</small>
                </div>
              </button>
              <div class="workflow-state">
                <span class="status-pill" data-status={workflow.runningRunCount > 0 ? 'running' : workflow.enabled ? 'enabled' : 'disabled'}>
                  {workflow.runningRunCount > 0 ? `${workflow.runningRunCount} 运行中` : workflow.enabled ? '已启用' : '已停用'}
                </span>
                <span class="revision-pill" class:draft={workflow.currentRevision === 0 || workflow.draftSpecHash !== workflow.currentSpecHash}>{draftLabel(workflow)}</span>
              </div>
              <div class="workflow-shape">
                <span><b>{workflow.nodeCount}</b>节点</span>
                <span><b>{workflow.triggerCount}</b>触发器</span>
              </div>
              <div class="workflow-updated">
                <span>{formatBeijingTime(workflow.updatedAt)}</span>
                {#if workflow.latestRunId}<small>最近运行 {workflow.latestRunId.slice(0, 8)}</small>{/if}
              </div>
              <div class="workflow-actions">
                <label class="workflow-switch" title={workflow.enabled ? '停用工作流' : '启用工作流'}>
                  <input
                    type="checkbox"
                    checked={workflow.enabled}
                    disabled={actionId === workflow.workflowId || workflow.currentRevision === 0}
                    aria-label={`${workflow.enabled ? '停用' : '启用'}工作流：${workflow.name}`}
                    on:change={(event) => toggleEnabled(workflow, event)}
                  />
                  <span></span>
                </label>
                <button type="button" title="编辑" aria-label="编辑" on:click={() => openEditor(workflow.workflowId)}><AntIcon definition={EditOutlined} /></button>
                <button class:confirm-delete={deletingId === workflow.workflowId} type="button" title={deletingId === workflow.workflowId ? '再次点击确认删除' : '删除'} aria-label={deletingId === workflow.workflowId ? '再次点击确认删除' : '删除'} on:click={(event) => removeWorkflow(workflow, event)}>
                  {#if deletingId === workflow.workflowId}<span>确认</span>{:else}<AntIcon definition={DeleteOutlined} />{/if}
                </button>
              </div>
            </article>
          {/each}
        </div>
      {/if}
    </section>
  </div>
{/if}

{#if showCreateDialog}
  <div class="workflow-dialog-mask" role="presentation" on:click={(event) => { if (event.target === event.currentTarget) closeCreateDialog(); }}>
    <div bind:this={createDialogElement} class="create-dialog" role="dialog" aria-modal="true" aria-labelledby="create-workflow-title" aria-busy={actionId === 'create'}>
      <header>
        <span class="dialog-icon"><AntIcon definition={ApartmentOutlined} /></span>
        <div>
          <span>新建</span>
          <h2 id="create-workflow-title">工作流</h2>
        </div>
      </header>
      <div class="create-dialog-body">
        <label>
          <span>名称</span>
          <input bind:this={createNameInput} bind:value={createName} placeholder="例如：告警分析与通知" />
        </label>
        <label>
          <span>描述</span>
          <textarea bind:value={createDescription} placeholder="说明该工作流要处理的事件"></textarea>
        </label>
        {#if createError}<div class="create-error" role="alert">{createError}</div>{/if}
        <p>创建后会自动放置一个手动触发节点，且保持为未发布草稿。</p>
      </div>
      <footer>
        <button type="button" disabled={actionId === 'create'} on:click={closeCreateDialog}>取消</button>
        <button class="primary" type="button" disabled={actionId === 'create'} on:click={createNewWorkflow}>{actionId === 'create' ? '创建中…' : '创建并编辑'}</button>
      </footer>
    </div>
  </div>
{/if}

<style>
  .workflows-page {
    min-width: 0;
    display: grid;
    gap: 10px;
  }

  .workflows-page.list-mode {
    align-content: start;
  }

  .workflows-page.editor-mode {
    min-height: 0;
    height: 100%;
    display: block;
  }

  .editor-lazy-loading {
    min-height: 620px;
    display: grid;
    place-items: center;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #fff;
    color: var(--muted);
    font-size: 12px;
  }

  .workflow-page-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 18px;
    padding: 14px 16px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #fff;
    box-shadow: var(--shadow-md);
  }

  .workflow-page-head > div { min-width: 0; }
  .page-kicker { color: var(--primary); font-size: 10px; font-weight: 600; line-height: 16px; }
  h1 { margin: 1px 0 3px; font-size: 20px; line-height: 26px; }
  .workflow-page-head p { margin: 0; color: var(--muted); font-size: 11px; line-height: 17px; }
  .create-workflow { min-height: 36px; display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; }
  .create-workflow :global(svg),
  .workflow-empty button :global(svg) { width: 13px; height: 13px; fill: currentColor; }

  .workflow-metrics {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #fff;
    box-shadow: var(--shadow-sm);
  }

  .workflow-metrics > div {
    min-width: 0;
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    padding: 9px 13px;
    border-right: 1px solid var(--line);
  }

  .workflow-metrics > div:last-child { border-right: 0; }
  .workflow-metrics span { color: var(--muted); font-size: 10px; }
  .workflow-metrics strong { font-family: var(--mono); font-size: 15px; }

  .workflow-list-panel {
    min-width: 0;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #fff;
    box-shadow: var(--shadow-md);
  }

  .workflow-list-toolbar {
    display: grid;
    grid-template-columns: minmax(240px, 1fr) 150px 34px;
    gap: 8px;
    padding: 9px;
    border-bottom: 1px solid var(--line);
  }

  .workflow-search {
    min-width: 0;
    display: grid;
    grid-template-columns: 16px minmax(0, 1fr) auto;
    align-items: center;
    gap: 6px;
    padding: 0 8px;
    border: 1px solid var(--line-strong);
    border-radius: 6px;
    background: #fff;
    color: var(--muted);
  }

  .workflow-search :global(svg) { width: 13px; height: 13px; fill: currentColor; }
  .workflow-search input { min-width: 0; min-height: 32px; padding: 5px 0; border: 0; background: transparent; }
  .workflow-search input:focus { outline: 0; }
  .workflow-search button { min-height: 24px; padding: 2px 5px; border: 0; background: transparent; color: var(--primary); font-size: 10px; }
  .workflow-list-toolbar select { min-height: 34px; padding: 5px 8px; font-size: 11px; }
  .refresh-list { width: 34px; height: 34px; min-height: 34px; padding: 0; }
  .refresh-list :global(svg) { width: 13px; height: 13px; fill: currentColor; }

  .workflow-alert {
    padding: 7px 10px;
    border-bottom: 1px solid #f0c5c0;
    background: var(--danger-weak);
    color: var(--danger);
    font-size: 10px;
  }

  .workflow-alert.success { border-color: #b9dfc7; background: var(--success-weak); color: var(--success); }

  .workflow-list-head,
  .workflow-row {
    display: grid;
    grid-template-columns: minmax(280px, 1.5fr) minmax(140px, 0.65fr) minmax(120px, 0.5fr) minmax(150px, 0.65fr) 120px;
    align-items: center;
    gap: 12px;
  }

  .workflow-list-head {
    min-height: 32px;
    padding: 6px 12px;
    border-bottom: 1px solid var(--line);
    background: #f7f9fc;
    color: var(--muted);
    font-size: 9px;
    font-weight: 600;
  }

  .workflow-row {
    min-width: 0;
    min-height: 72px;
    padding: 9px 12px;
    border-bottom: 1px solid var(--line);
    background: #fff;
    cursor: pointer;
    transition: background 0.12s ease, box-shadow 0.12s ease;
  }

  .workflow-row:last-child { border-bottom: 0; }
  .workflow-row:hover { background: #f8fbff; box-shadow: inset 3px 0 0 #8aa5df; }
  .workflow-row:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }

  .workflow-identity {
    min-width: 0;
    display: grid;
    grid-template-columns: 36px minmax(0, 1fr);
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    color: inherit;
    text-align: left;
  }

  .workflow-identity:hover { border-color: transparent; background: transparent; }

  .workflow-icon,
  .empty-mark,
  .dialog-icon {
    width: 36px;
    height: 36px;
    display: grid;
    place-items: center;
    border: 1px solid #d5e1ef;
    border-radius: 7px;
    background: var(--primary-weak);
    color: var(--primary);
  }

  .workflow-icon :global(svg),
  .empty-mark :global(svg),
  .dialog-icon :global(svg) { width: 16px; height: 16px; fill: currentColor; }
  .workflow-identity > div { min-width: 0; display: grid; gap: 1px; }
  .workflow-identity strong,
  .workflow-identity p,
  .workflow-identity small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .workflow-identity strong { font-size: 12px; }
  .workflow-identity p { margin: 0; color: var(--muted); font-size: 10px; }
  .workflow-identity small { color: #94a0af; font-family: var(--mono); font-size: 8px; }

  .workflow-state { display: grid; justify-items: start; gap: 5px; }
  .status-pill,
  .revision-pill {
    min-height: 18px;
    display: inline-flex;
    align-items: center;
    padding: 2px 6px;
    border-radius: 5px;
    background: #eef2f6;
    color: #64748b;
    font-size: 9px;
    font-weight: 600;
    line-height: 13px;
    white-space: nowrap;
  }

  .status-pill[data-status='enabled'] { background: var(--success-weak); color: var(--success); }
  .status-pill[data-status='running'] { background: var(--primary-weak); color: var(--primary); }
  .revision-pill { background: transparent; padding: 0; font-family: var(--mono); font-weight: 400; }
  .revision-pill.draft { color: var(--amber); }

  .workflow-shape { display: flex; flex-wrap: wrap; gap: 8px; color: var(--muted); font-size: 10px; }
  .workflow-shape b { margin-right: 2px; color: var(--text); font-family: var(--mono); }
  .workflow-updated { min-width: 0; display: grid; gap: 2px; }
  .workflow-updated span,
  .workflow-updated small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .workflow-updated span { font-size: 10px; }
  .workflow-updated small { color: var(--muted); font-family: var(--mono); font-size: 8px; }

  .workflow-actions { display: flex; align-items: center; justify-content: flex-end; gap: 5px; }
  .workflow-actions button { width: 30px; height: 30px; min-height: 30px; padding: 0; color: var(--muted); }
  .workflow-actions button :global(svg) { width: 12px; height: 12px; fill: currentColor; }
  .workflow-actions button.confirm-delete { width: 58px; border-color: #e6a9a4; background: var(--danger-weak); color: var(--danger); }

  .workflow-switch { position: relative; width: 30px; height: 18px; display: inline-block; }
  .workflow-switch input { position: absolute; width: 1px; height: 1px; opacity: 0; }
  .workflow-switch span {
    position: absolute;
    inset: 0;
    border-radius: 9px;
    background: #c8d1dc;
    cursor: pointer;
    transition: background 0.12s ease;
  }

  .workflow-switch span::after {
    content: '';
    position: absolute;
    top: 3px;
    left: 3px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 3px rgba(24, 34, 48, 0.22);
    transition: transform 0.12s ease;
  }

  .workflow-switch input:checked + span { background: var(--primary); }
  .workflow-switch input:checked + span::after { transform: translateX(12px); }
  .workflow-switch input:focus-visible + span { outline: 2px solid var(--primary); outline-offset: 2px; }
  .workflow-switch input:disabled + span { cursor: not-allowed; opacity: 0.45; }

  .workflow-list-loading { display: grid; gap: 1px; background: var(--line); }
  .workflow-list-loading div { height: 70px; background: linear-gradient(90deg, #fff, #f5f8fb, #fff); background-size: 200% 100%; animation: list-shimmer 1.4s linear infinite; }

  .workflow-empty {
    min-height: 300px;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 7px;
    padding: 24px;
    text-align: center;
  }

  .workflow-empty strong { margin-top: 4px; font-size: 13px; }
  .workflow-empty p { max-width: 340px; margin: 0; color: var(--muted); font-size: 10px; line-height: 16px; }
  .workflow-empty button { display: inline-flex; align-items: center; gap: 6px; margin-top: 5px; }

  .workflow-dialog-mask {
    position: fixed;
    inset: 0;
    z-index: 90;
    display: grid;
    place-items: center;
    padding: 16px;
    background: rgba(12, 20, 28, 0.48);
  }

  .create-dialog {
    width: min(100%, 470px);
    overflow: hidden;
    border: 1px solid var(--line-strong);
    border-radius: 8px;
    background: #fff;
    box-shadow: 0 24px 70px rgba(12, 20, 28, 0.24);
  }

  .create-dialog > header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px;
    border-bottom: 1px solid var(--line);
  }

  .create-dialog header > div { display: grid; gap: 1px; }
  .create-dialog header span { color: var(--muted); font-size: 9px; }
  .create-dialog h2 { margin: 0; font-size: 15px; }
  .create-dialog-body { display: grid; gap: 12px; padding: 14px; }
  .create-dialog-body label { display: grid; gap: 5px; }
  .create-dialog-body label > span { color: var(--text); font-size: 11px; font-weight: 600; }
  .create-dialog-body textarea { min-height: 92px; }
  .create-dialog-body p { margin: 0; color: var(--muted); font-size: 10px; line-height: 16px; }
  .create-error { padding: 7px 8px; border-radius: 6px; background: var(--danger-weak); color: var(--danger); font-size: 10px; }
  .create-dialog > footer { display: flex; justify-content: flex-end; gap: 7px; padding: 10px 14px; border-top: 1px solid var(--line); }

  @keyframes list-shimmer { to { background-position: -200% 0; } }

  @media (max-width: 1000px) {
    .workflow-list-head { display: none; }
    .workflow-row { grid-template-columns: minmax(0, 1fr) auto; gap: 8px 12px; }
    .workflow-identity { grid-column: 1; grid-row: 1 / span 2; }
    .workflow-state { grid-column: 2; grid-row: 1; justify-items: end; }
    .workflow-shape,
    .workflow-updated { grid-column: 1; }
    .workflow-actions { grid-column: 2; grid-row: 2 / span 2; }
  }

  @media (max-width: 720px) {
    .workflow-page-head { align-items: stretch; flex-direction: column; }
    .create-workflow { justify-content: center; }
    .workflow-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .workflow-metrics > div:nth-child(2) { border-right: 0; }
    .workflow-metrics > div:nth-child(-n + 2) { border-bottom: 1px solid var(--line); }
    .workflow-list-toolbar { grid-template-columns: minmax(0, 1fr) 34px; }
    .workflow-list-toolbar select { grid-column: 1 / -1; grid-row: 2; }
    .workflow-row { grid-template-columns: minmax(0, 1fr); }
    .workflow-identity,
    .workflow-state,
    .workflow-shape,
    .workflow-updated,
    .workflow-actions { grid-column: 1; grid-row: auto; justify-items: start; }
    .workflow-state { display: flex; flex-wrap: wrap; }
    .workflow-actions { justify-content: flex-start; }
  }

  @media (prefers-reduced-motion: reduce) {
    .workflow-list-loading div { animation: none; }
  }
</style>
