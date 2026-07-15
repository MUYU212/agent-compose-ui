<script lang="ts">
  import SearchOutlined from '@ant-design/icons-svg/es/asn/SearchOutlined';
  import PlusOutlined from '@ant-design/icons-svg/es/asn/PlusOutlined';
  import { createEventDispatcher } from 'svelte';

  import AntIcon from '../AntIcon.svelte';
  import type { WorkflowNodeTypeDescriptor } from '../../model/workflows';
  import { nodeCategoryLabel } from '../../model/workflows';

  export let catalog: WorkflowNodeTypeDescriptor[] = [];
  export let collapsed = false;

  const dispatch = createEventDispatcher<{
    add: WorkflowNodeTypeDescriptor;
    close: void;
  }>();

  let query = '';
  $: filteredCatalog = catalog.filter((item) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return `${item.displayName} ${item.type} ${item.description}`.toLowerCase().includes(needle);
  });
  $: categories = [...new Set(filteredCatalog.map((item) => item.category))];

  function beginDrag(event: DragEvent, item: WorkflowNodeTypeDescriptor): void {
    if (!event.dataTransfer) return;
    event.dataTransfer.effectAllowed = 'copy';
    event.dataTransfer.setData('application/agent-compose-workflow-node', item.type);
    event.dataTransfer.setData('text/plain', item.type);
  }
</script>

<aside id="workflow-node-palette" class="node-palette" class:collapsed aria-label="工作流节点目录">
  <header>
    <div>
      <strong>节点库</strong>
      <span>{catalog.length} 种</span>
    </div>
    <button class="palette-close" type="button" title="关闭节点库" aria-label="关闭节点库" on:click={() => dispatch('close')}>×</button>
  </header>

  <label class="palette-search">
    <AntIcon definition={SearchOutlined} />
    <input bind:value={query} placeholder="搜索节点" aria-label="搜索节点" />
  </label>

  <div class="palette-groups">
    {#each categories as category}
      <section>
        <h3>{nodeCategoryLabel(category)}</h3>
        <div class="palette-items">
          {#each filteredCatalog.filter((item) => item.category === category) as item (item.type)}
            <button
              class="palette-item"
              type="button"
              draggable="true"
              title={item.description || item.displayName}
              on:dragstart={(event) => beginDrag(event, item)}
              on:click={() => dispatch('add', item)}
            >
              <span class="type-mark" data-category={item.category}></span>
              <span class="item-copy">
                <strong>{item.displayName}</strong>
                <small>{item.type}</small>
              </span>
              <span class="add-icon"><AntIcon definition={PlusOutlined} /></span>
            </button>
          {/each}
        </div>
      </section>
    {/each}

    {#if !filteredCatalog.length}
      <div class="palette-empty">没有匹配的节点</div>
    {/if}
  </div>
</aside>

<style>
  .node-palette {
    min-width: 0;
    min-height: 0;
    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr);
    border-right: 1px solid var(--line);
    background: rgba(255, 255, 255, 0.98);
  }

  header {
    height: 46px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 12px;
    border-bottom: 1px solid var(--line);
  }

  header > div {
    display: flex;
    align-items: baseline;
    gap: 7px;
  }

  header strong { font-size: 13px; }
  header span { color: var(--muted); font-size: 10px; }

  .palette-close {
    display: none;
    width: 30px;
    height: 30px;
    min-height: 30px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--muted);
    font-size: 20px;
    font-weight: 400;
  }

  .palette-search {
    height: 48px;
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 8px 10px;
    border-bottom: 1px solid var(--line);
    color: var(--muted);
  }

  .palette-search :global(svg) {
    width: 14px;
    height: 14px;
    flex: 0 0 14px;
    fill: currentColor;
  }

  .palette-search input {
    min-width: 0;
    min-height: 30px;
    padding: 5px 7px;
    border-color: transparent;
    background: var(--surface-3);
    font-size: 12px;
  }

  .palette-groups {
    min-height: 0;
    overflow: auto;
    padding: 8px;
  }

  section + section { margin-top: 12px; }
  h3 {
    margin: 0 0 4px;
    padding: 0 5px;
    color: var(--muted);
    font-size: 10px;
    font-weight: 600;
    line-height: 20px;
    text-transform: uppercase;
  }

  .palette-items { display: grid; gap: 2px; }

  .palette-item {
    min-width: 0;
    min-height: 42px;
    display: grid;
    grid-template-columns: 7px minmax(0, 1fr) 20px;
    align-items: center;
    gap: 8px;
    padding: 5px 6px;
    border-color: transparent;
    background: transparent;
    box-shadow: none;
    text-align: left;
  }

  .palette-item:hover {
    border-color: #d5e0ee;
    background: #f5f8fc;
  }

  .type-mark {
    width: 7px;
    height: 24px;
    border-radius: 3px;
    background: #8091a7;
  }

  .type-mark[data-category='trigger'] { background: #d58a23; }
  .type-mark[data-category='agent'] { background: #168a9f; }
  .type-mark[data-category='integration'] { background: #7656c7; }
  .type-mark[data-category='flow'] { background: #2f5fd0; }
  .type-mark[data-category='transform'] { background: #527a42; }

  .item-copy {
    min-width: 0;
    display: grid;
    gap: 1px;
  }

  .item-copy strong,
  .item-copy small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .item-copy strong { font-size: 12px; font-weight: 500; }
  .item-copy small { color: var(--muted); font-family: var(--mono); font-size: 9px; }

  .add-icon {
    width: 20px;
    height: 20px;
    display: grid;
    place-items: center;
    color: #8b99aa;
    opacity: 0;
  }

  .palette-item:hover .add-icon,
  .palette-item:focus-visible .add-icon { opacity: 1; }
  .add-icon :global(svg) { width: 11px; height: 11px; fill: currentColor; }

  .palette-empty {
    padding: 22px 8px;
    color: var(--muted);
    font-size: 12px;
    text-align: center;
  }

  @media (max-width: 1199px) {
    .node-palette {
      position: absolute;
      inset: 0 auto 0 0;
      z-index: 20;
      width: min(280px, calc(100vw - 48px));
      box-shadow: 12px 0 28px rgba(24, 34, 48, 0.14);
    }

    .node-palette.collapsed { display: none; }
    .palette-close { display: grid; place-items: center; }
  }

  @media (max-width: 420px) {
    .node-palette { width: 100%; }
  }
</style>
