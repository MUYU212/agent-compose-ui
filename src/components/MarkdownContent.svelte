<script lang="ts">
  import DOMPurify from 'dompurify';
  import { marked } from 'marked';

  export let content = '';

  marked.setOptions({
    gfm: true,
    breaks: true,
  });

  function renderMarkdown(value: string): string {
    if (!value.trim()) return '';
    const html = marked.parse(value, { async: false }) as string;
    return DOMPurify.sanitize(html, {
      USE_PROFILES: { html: true },
      ADD_ATTR: ['target', 'rel'],
    });
  }

  $: rendered = renderMarkdown(content);
</script>

<div class="markdown-content">{@html rendered}</div>
