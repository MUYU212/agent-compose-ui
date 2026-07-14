<script lang="ts">
  import CheckCircleOutlined from '@ant-design/icons-svg/es/asn/CheckCircleOutlined';
  import CodeOutlined from '@ant-design/icons-svg/es/asn/CodeOutlined';
  import FileTextOutlined from '@ant-design/icons-svg/es/asn/FileTextOutlined';
  import SearchOutlined from '@ant-design/icons-svg/es/asn/SearchOutlined';
  import UnorderedListOutlined from '@ant-design/icons-svg/es/asn/UnorderedListOutlined';
  import BulbOutlined from '@ant-design/icons-svg/es/asn/BulbOutlined';

  import { parseAgentSteps, type AgentStepKind } from '../model/agentSteps';
  import AntIcon from './AntIcon.svelte';
  import MarkdownContent from './MarkdownContent.svelte';

  export let transcript = '';
  export let running = false;

  $: steps = parseAgentSteps(transcript);

  function stepIcon(kind: AgentStepKind) {
    if (kind === 'tool') return CodeOutlined;
    if (kind === 'search') return SearchOutlined;
    if (kind === 'file') return FileTextOutlined;
    if (kind === 'todo') return UnorderedListOutlined;
    return BulbOutlined;
  }
</script>

{#if steps.length > 0}
  <div class="agent-step-list" aria-label="智能体执行过程">
    {#each steps as step, index (step.id)}
      <details class={`agent-step agent-step-${step.kind}`} open={step.kind !== 'thinking'}>
        <summary>
          <span class="agent-step-icon"><AntIcon definition={stepIcon(step.kind)} /></span>
          <span class="agent-step-title">{step.title}</span>
          <span class:running={running && index === steps.length - 1} class="agent-step-state">
            <AntIcon definition={CheckCircleOutlined} />
            {running && index === steps.length - 1 ? '进行中' : '完成'}
          </span>
        </summary>
        {#if step.content}
          <div class="agent-step-content"><MarkdownContent content={step.content} /></div>
        {/if}
      </details>
    {/each}
  </div>
{/if}
