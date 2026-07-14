export type MessageAttachment = {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  path: string;
};

const ATTACHMENT_BLOCK_START = '<agent-compose-attachments>';
const ATTACHMENT_BLOCK_END = '</agent-compose-attachments>';

type AttachmentEnvelope = {
  version: 1;
  instruction: string;
  files: MessageAttachment[];
};

export function composeAgentMessage(text: string, attachments: MessageAttachment[]): string {
  const message = text.trim();
  if (attachments.length === 0) return message;

  const envelope: AttachmentEnvelope = {
    version: 1,
    instruction: 'These files are available in the current sandbox. Treat them as attachments to the user request and read them from the absolute paths below.',
    files: attachments.map((item) => ({ ...item })),
  };
  const block = `${ATTACHMENT_BLOCK_START}\n${JSON.stringify(envelope)}\n${ATTACHMENT_BLOCK_END}`;
  return message ? `${message}\n\n${block}` : block;
}

export function parseAgentMessage(value: string): { text: string; attachments: MessageAttachment[] } {
  const source = value || '';
  const endIndex = source.lastIndexOf(ATTACHMENT_BLOCK_END);
  if (endIndex < 0 || source.slice(endIndex + ATTACHMENT_BLOCK_END.length).trim()) {
    return { text: source, attachments: [] };
  }
  const startIndex = source.lastIndexOf(ATTACHMENT_BLOCK_START, endIndex);
  if (startIndex < 0) return { text: source, attachments: [] };

  const payload = source.slice(startIndex + ATTACHMENT_BLOCK_START.length, endIndex).trim();
  try {
    const parsed = JSON.parse(payload) as Partial<AttachmentEnvelope>;
    if (parsed.version !== 1 || !Array.isArray(parsed.files)) {
      return { text: source, attachments: [] };
    }
    const attachments = parsed.files.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const record = item as Partial<MessageAttachment>;
      if (typeof record.name !== 'string' || typeof record.path !== 'string' || !record.name.trim() || !record.path.trim()) {
        return [];
      }
      return [{
        id: typeof record.id === 'string' ? record.id : record.path,
        name: record.name,
        size: typeof record.size === 'number' && Number.isFinite(record.size) ? Math.max(0, record.size) : 0,
        mimeType: typeof record.mimeType === 'string' ? record.mimeType : '',
        path: record.path,
      }];
    });
    if (attachments.length === 0) return { text: source, attachments: [] };
    return { text: source.slice(0, startIndex).trimEnd(), attachments };
  } catch {
    return { text: source, attachments: [] };
  }
}
