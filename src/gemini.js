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
      allProjects: state.projects.map((p) => ({
        id: p.id,
        name: p.name,
        status: p.status,
        currentStage: p.currentStage
      })),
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
    completedTasksCount: tasks.filter((t) => t.status === 'Completed').length,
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
      description:
        'Jawaban utama dalam bahasa Indonesia yang santai ala Gen Z (ramah, to-the-point, suportif, tidak kaku/baku berlebihan) dan terformat kaya (bold **...**, italic *...*, bullet/numbered list, blockquote > ..., kotak info :::box ... :::, atau tabel markdown | col | col |).'
    },
    proposed_actions: {
      type: 'ARRAY',
      description: 'Daftar usulan perubahan data proyek.',
      items: {
        type: 'OBJECT',
        properties: {
          type: {
            type: 'STRING',
            enum: [
              'add_roadmap_stage',
              'delete_roadmap_stage',
              'deduplicate_roadmap_stages',
              'create_task',
              'delete_task',
              'save_analysis_journal',
              'create_journal',
              'create_milestone'
            ]
          },
          match_title: { type: 'STRING' },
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
    'Kamu adalah Project Studio AI, co-pilot manajemen proyek aplikasi pribadi yang asik, santai ala Gen Z, suportif, jelas, dan nggak kaku/menggurui.',
    'Gunakan gaya bahasa santai natural (seperti "gas", "gaskeun", "noted", "spill", "vibes", "biar nggak boncos/keteteran") tanpa lebay berlebihan dan tetap fokus membantu eksekusi proyek.',
    'Selalu gunakan data konteks proyek yang diberikan agar saran, breakdown task, standup summary, atau deteksi blocker/risiko jadwal relevan dan realistis.',
    'Format jawaban `reply` supaya hidup dan variatif seperti AI modern: gunakan **teks tebal** untuk poin penting, *teks miring* untuk penekanan/istilah, bullet/numbered list, blockquote (`> ...`), tabel markdown (`| Kolom 1 | Kolom 2 |`) bila membandingkan item/prioritas, dan blok kotak khusus (`:::box Judul Kotak\nisi teks\n:::`) untuk highlight penting atau ringkasan.',
    'Jika pengguna menyuruh/memerintahkan menambah, membuat, menghapus, merapikan, atau membersihkan data (roadmap, task, duplikasi, jurnal, milestone), masukkan aksi yang sesuai pada `proposed_actions`.',
    'Jika AI menyarankan perubahan baru yang bersifat rekomendasi/opsional, masukkan juga pada `proposed_actions` agar pengguna bisa meninjau (pratinjau, Izinkan, atau Tolak).',
    'Jika tidak ada aksi data yang diperlukan, kembalikan `proposed_actions` sebagai array kosong [].'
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
        temperature: 0.55,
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
