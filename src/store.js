const STORAGE_KEY = 'project_studio_workspace_v4_1';

export const PRIORITY_WEIGHTS = {
  Low: 1,
  Medium: 2,
  High: 3,
  Critical: 4
};

export const DEFAULT_STAGES_TEMPLATE = [
  'Ide dan Perencanaan',
  'Analisis Kebutuhan',
  'UI/UX Design',
  'Frontend Development',
  'Backend Development',
  'Database Integration',
  'Testing & Bug Fixing',
  'Optimization',
  'Release Preparation',
  'Launching'
];

export const AVAILABLE_GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash'
];

export function createEmptyState() {
  return {
    owner: {
      name: 'Project Owner',
      role: 'Solo Builder',
      workspaceName: 'Project Studio',
      theme: 'dark',
      accentColor: '#38BDF8',
      geminiApiKey: '',
      geminiModel: 'gemini-3.8-flash'
    },
    lastOpenedProjectId: null,
    projects: [],
    stages: [],
    tasks: [],
    milestones: [],
    journals: [],
    documents: [],
    activities: [],
    snapshots: [],
    aiHistory: []
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('project_studio_workspace_v4');
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw);
    const base = createEmptyState();
    const loadedModel = (parsed.owner?.geminiModel || '').trim();
    const normalizedModel =
      !loadedModel || loadedModel === 'gemini-2.5-pro' || loadedModel === 'gemini-2.5-flash'
        ? 'gemini-3.8-flash'
        : loadedModel;

    return {
      ...base,
      ...parsed,
      owner: {
        ...base.owner,
        ...(parsed.owner || {}),
        geminiModel: normalizedModel
      },
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      stages: Array.isArray(parsed.stages) ? parsed.stages : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      milestones: Array.isArray(parsed.milestones) ? parsed.milestones : [],
      journals: Array.isArray(parsed.journals) ? parsed.journals : [],
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      activities: Array.isArray(parsed.activities) ? parsed.activities : [],
      snapshots: Array.isArray(parsed.snapshots) ? parsed.snapshots : [],
      aiHistory: Array.isArray(parsed.aiHistory) ? parsed.aiHistory : []
    };
  } catch {
    return createEmptyState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Gagal menyimpan state ke localStorage:', err);
  }
}

export function calculateProjectProgress(state, projectId) {
  const projectTasks = (state.tasks || []).filter((t) => t.projectId === projectId);
  if (!projectTasks.length) return 0;

  let totalWeight = 0;
  let completedWeight = 0;

  for (const task of projectTasks) {
    const weight = PRIORITY_WEIGHTS[task.priority] || 2;
    totalWeight += weight;
    if (task.status === 'Completed') {
      completedWeight += weight;
    } else if (task.status === 'In Progress') {
      completedWeight += weight * 0.4;
    }
  }

  if (!totalWeight) return 0;
  return Math.round((completedWeight / totalWeight) * 100);
}

export function recordActivity(state, { projectId = null, action, detail }) {
  const entry = {
    id: 'act_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    projectId,
    action,
    detail,
    timestamp: new Date().toISOString()
  };
  state.activities = [entry, ...(state.activities || [])].slice(0, 200);
}

export function getResolvedApiKey(owner) {
  let envKey = '';
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_GEMINI_API_KEY) {
      envKey = String(import.meta.env.VITE_GEMINI_API_KEY).trim();
    }
  } catch {
    // ignore
  }
  if (!envKey && typeof window !== 'undefined' && window.__PROJECT_STUDIO_ENV__?.VITE_GEMINI_API_KEY) {
    envKey = String(window.__PROJECT_STUDIO_ENV__.VITE_GEMINI_API_KEY).trim();
  }
  const manualKey = (owner?.geminiApiKey || '').trim();
  return manualKey || envKey || '';
}

export function getResolvedModel(owner) {
  let envModel = '';
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_GEMINI_MODEL) {
      envModel = String(import.meta.env.VITE_GEMINI_MODEL).trim();
    }
  } catch {
    // ignore
  }
  const candidate = (owner?.geminiModel || '').trim() || envModel || 'gemini-3.8-flash';
  if (candidate === 'gemini-2.5-pro' || candidate === 'gemini-2.5-flash') {
    return 'gemini-3.8-flash';
  }
  return candidate;
}
