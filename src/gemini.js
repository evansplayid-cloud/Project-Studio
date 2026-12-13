import { calculateProjectProgress, getResolvedApiKey, getResolvedModel } from './store.js';

export function buildProjectContext(state, projectId = null) {
  const targetProject = projectId
    ? state.projects.find((p) => p.id === projectId) || null
    : state.projects[0] || null;

  if (!targetProject) {
    return {
      hasProject: false,
      summary: 'Belum ada proyek yang dibuat di workspace ini.',
      projectsCount: state.projects.length,
      pendingTasksCount: state.tasks.filter((t) => t.status !== 'Completed').length
    };
  }

  const stages = state.stages
    .filter((s) => s.projectId === targetProject.id)
    .sort((a, b) => a.order - b.order);
  const tasks = state.tasks.filter((t) => t.projectId === targetProject.id);
  const milestones = state.milestones.filter((m) => m.projectId === targetProject.id);
  const journals = state.journals
    .filter((j) => j.projectId === targetProject.id)
    .slice(0, 5);
  const progress = calculateProjectProgress(state, targetProject.id);

  return {
    hasProject: true,
    project: {
      id: targetProject.id,
      name: targetProject.name,
      category: targetProject.category || 'Aplikasi',
      description: targetProject.description || '',
      status: targetProject.status || 'Active',
      currentStage: targetProject.currentStage || 'Belum ditentukan',
      startDate: targetProject.startDate || '-',
      targetRelease: targetProject.targetRelease || '-',
      progressPercent: progress
    },
    stages: stages.map((s) => ({ title: s.title, status: s.status })),
    openTasks: tasks
      .filter((t) => t.status !== 'Completed')
      .map((t) => ({
        title: t.title,
        status: t.status,
        priority: t.priority,
        deadline: t.deadline || null,
        description: t.description || ''
      })),
    milestones: milestones.map((m) => ({
      title: m.title,
      targetDate: m.targetDate || null,
      completed: Boolean(m.completed)
    })),
    recentJournals: journals.map((j) => ({
      title: j.title,
      category: j.category,
      summary: j.summary,
      doneItems: j.doneItems || [],
      blockers: j.blockers || ''
    }))
  };
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    reply: {
      type: 'STRING',
      description: 'Penjelasan utama, analisis, saran, atau rencana dalam bahasa Indonesia yang jelas dan terstruktur.'
    },
    proposed_actions: {
      type: 'ARRAY',
      description: 'Daftar usulan perubahan data proyek yang memerlukan persetujuan pengguna sebelum diterapkan.',
      items: {
        type: 'OBJECT',
        properties: {
          type: {
            type: 'STRING',
            enum: ['add_roadmap_stage', 'create_task', 'save_analysis_journal', 'create_journal', 'create_milestone']
          },
          title: { type: 'STRING' },
          description: { type: 'STRING' },
          priority: { type: 'STRING', enum: ['Low', 'Medium', 'High', 'Critical'] },
          category: { type: 'STRING' },
          done_items: { type: 'ARRAY', items: { type: 'STRING' } },
          blockers: { type: 'STRING' },
          target_date: { type: 'STRING' }
        },
        required: ['type', 'title']
      }
    }
  },
  required: ['reply', 'proposed_actions']
};

export async function askProjectStudioAI({ state, projectId, mode, userPrompt }) {
  const apiKey = getResolvedApiKey(state.owner);
  if (!apiKey) {
    throw new Error(
      'API Key Gemini belum ditemukan. Tambahkan VITE_GEMINI_API_KEY di Environment Variables Netlify (lalu redeploy) atau isi di halaman Pengaturan.'
    );
  }

  const model = getResolvedModel(state.owner);
  const context = buildProjectContext(state, projectId);

  const systemInstruction = [
    'Anda adalah Project Studio AI, asisten manajemen pengembangan aplikasi pribadi berbahasa Indonesia.',
    'Selalu gunakan data konteks proyek yang diberikan untuk menjawab secara spesifik, realistis, dan terukur.',
    'Anda beroperasi dalam mode tunggal serbaguna yang mencakup perencanaan (planning), pembuatan roadmap, saran/optimasi, analisis proyek, pembuatan tugas/task, jurnal, milestone, serta tanya jawab umum secara otomatis sesuai konteks permintaan pengguna.',
    'Jika pengguna meminta roadmap, tugas, analisis, jurnal, atau milestone, sertakan usulan terstruktur pada proposed_actions agar pengguna bisa meninjau dan menyetujuinya.',
    'Jika tidak ada perubahan data yang diperlukan, kembalikan proposed_actions sebagai array kosong [].'
  ].join(' ');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      },
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `KONTEKS PROYEK (JSON):
${JSON.stringify(context, null, 2)}

PERMINTAAN PENGGUNA:
${userPrompt}`
            }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA
      }
    })
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Permintaan Gemini API gagal (HTTP ${response.status}). ${errText.slice(0, 180)}`);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!rawText) {
    throw new Error('Respons Gemini API kosong.');
  }

  try {
    const parsed = JSON.parse(rawText);
    return {
      reply: parsed.reply || '',
      proposedActions: Array.isArray(parsed.proposed_actions) ? parsed.proposed_actions : []
    };
  } catch {
    return {
      reply: rawText,
      proposedActions: []
    };
  }
}
