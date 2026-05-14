import { Logger } from '../utils/logger.js';

const CONVERSATION_STORAGE_KEY = 'eburon_conversation_history';
const TASK_HISTORY_STORAGE_KEY = 'eburon_task_history';
const ARTIFACT_PREFIX = 'beatrice_document_artifact_';

function safeJson(value, fallback) {
  try { return JSON.parse(value || ''); } catch { return fallback; }
}

function listDocuments() {
  const docs = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(ARTIFACT_PREFIX)) continue;
      const artifact = safeJson(localStorage.getItem(key), null);
      if (!artifact || artifact.artifactType !== 'document_artifact') continue;
      docs.push({
        id: artifact.id,
        title: artifact.title,
        documentType: artifact.documentType,
        createdAt: artifact.createdAt,
        counterpartyName: artifact.counterpartyName,
      });
    }
  } catch (error) {
    Logger.warn('Could not read generated document history', error);
  }
  return docs.sort((a, b) => String(b.createdAt || b.id || '').localeCompare(String(a.createdAt || a.id || ''))).slice(0, 20);
}

export class HistoryTool {
  getDeclaration() {
    return {
      name: 'beatrice_history',
      description: 'Show recent generated documents, recent function-tool processes, and recent conversation history stored locally in the browser.',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['overview'], description: 'History view to show' }
        },
        required: ['action']
      }
    };
  }

  async execute(args = {}) {
    const conversations = safeJson(localStorage.getItem(CONVERSATION_STORAGE_KEY), []).slice(-12);
    const tasks = safeJson(localStorage.getItem(TASK_HISTORY_STORAGE_KEY), []).slice(-20);
    return {
      artifactType: 'history_panel',
      action: args.action || 'overview',
      documents: listDocuments(),
      tasks,
      conversations,
      message: 'History ready'
    };
  }
}
