export type AgentStepKind = 'thinking' | 'tool' | 'search' | 'file' | 'todo';

export type AgentStep = {
  id: string;
  kind: AgentStepKind;
  title: string;
  content: string;
};

type StepMarker = {
  kind: AgentStepKind;
  title: string;
  initialContent?: string;
};

function markerFor(line: string): StepMarker | null {
  const tool = line.match(/^\[tool:([^\]]+)]\s*$/i);
  if (tool) return { kind: 'tool', title: `调用 ${tool[1]}` };

  const mcp = line.match(/^\[mcp:([^\]]+)]\s*$/i);
  if (mcp) return { kind: 'tool', title: `调用 MCP · ${mcp[1]}` };

  const command = line.match(/^\$\s+(.+)$/);
  if (command) return { kind: 'tool', title: '执行命令', initialContent: `\`\`\`bash\n$ ${command[1]}\n\`\`\`` };

  const search = line.match(/^\[web_search]\s*(.*)$/i);
  if (search) return { kind: 'search', title: '搜索网页', initialContent: search[1] };

  if (/^\[file_change]\s*$/i.test(line)) return { kind: 'file', title: '修改文件' };
  if (/^\[todo]\s*$/i.test(line)) return { kind: 'todo', title: '更新任务清单' };
  return null;
}

function splitThinking(text: string): string[] {
  return text
    .split(/\n\s*\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function toolContentBoundary(lines: string[]): number {
  const first = lines.findIndex((line) => line.trim());
  if (first < 0 || !lines[first].trim().startsWith('{')) return lines.length;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = first; index < lines.length; index += 1) {
    for (const char of lines[index]) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (char === '\\' && inString) {
        escaped = true;
        continue;
      }
      if (char === '"') {
        inString = !inString;
        continue;
      }
      if (!inString && char === '{') depth += 1;
      if (!inString && char === '}') depth -= 1;
    }
    if (depth === 0 && index >= first) return index + 1;
  }
  return lines.length;
}

export function parseAgentSteps(value: string): AgentStep[] {
  const lines = String(value || '').replace(/\r\n/g, '\n').split('\n');
  const steps: AgentStep[] = [];
  let thinkingLines: string[] = [];
  let activeMarker: StepMarker | null = null;
  let markerLines: string[] = [];

  const pushThinking = () => {
    for (const content of splitThinking(thinkingLines.join('\n'))) {
      steps.push({ id: `thinking-${steps.length}`, kind: 'thinking', title: '思考', content });
    }
    thinkingLines = [];
  };

  const pushMarker = () => {
    if (!activeMarker) return;
    const content = [activeMarker.initialContent, markerLines.join('\n').trim()].filter(Boolean).join('\n\n');
    steps.push({
      id: `${activeMarker.kind}-${steps.length}`,
      kind: activeMarker.kind,
      title: activeMarker.title,
      content,
    });
    activeMarker = null;
    markerLines = [];
  };

  for (const line of lines) {
    const marker = markerFor(line.trim());
    if (marker) {
      pushThinking();
      pushMarker();
      activeMarker = marker;
      continue;
    }
    if (activeMarker) markerLines.push(line);
    else thinkingLines.push(line);
  }

  if (activeMarker?.kind === 'tool') {
    const boundary = toolContentBoundary(markerLines);
    if (boundary < markerLines.length) {
      const trailing = markerLines.slice(boundary).join('\n').trim();
      markerLines = markerLines.slice(0, boundary);
      pushMarker();
      thinkingLines = trailing ? [trailing] : [];
    }
  }
  pushMarker();
  pushThinking();
  return steps;
}
