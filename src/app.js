import { createIcons, icons } from 'lucide';
import {
  DEFAULT_STAGES_TEMPLATE,
  calculateProjectProgress,
  createEmptyState,
  getResolvedApiKey,
  getResolvedModel,
  loadState,
  recordActivity,
  saveState
} from './store.js';
import { askProjectStudioAI } from './gemini.js';

let state = loadState();
let activeRoute = 'overview';
let selectedProjectId = state.lastOpenedProjectId || null;
let activeProjectTab = 'overview';
let aiDrawerOpen = false;
let aiMode = UNIFIED_AI_MODE;
let aiLoading = false;
let aiError = '';
let mobileMenuOpen = false;

const UNIFIED_AI_MODE = 'Project Studio AI';

function icon(name, cls = 'w-4 h-4') {
  return `<i data-lucide="${name}" class="${cls}"></i>`;
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDate(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function updateThemeClass() {
  if (state.owner.theme === 'light') {
    document.body.classList.add('light-theme');
  } else {
    document.body.classList.remove('light-theme');
  }
}

function commit() {
  saveState(state);
  updateThemeClass();
  render();
}

function applyProposedAction(action, projectId) {
  const targetProj = state.projects.find((p) => p.id === projectId) || state.projects[0];
  if (!targetProj) {
    alert('Buat atau pilih proyek terlebih dahulu sebelum menerapkan aksi AI.');
    return;
  }

  if (action.type === 'add_roadmap_stage') {
    const existing = state.stages.filter((s) => s.projectId === targetProj.id);
    const nextOrder = existing.length + 1;
    state.stages.push({
      id: 'stg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      projectId: targetProj.id,
      title: action.title || `Tahap ${nextOrder}`,
      status: 'Not Started',
      order: nextOrder
    });
    recordActivity(state, {
      projectId: targetProj.id,
      action: 'AI Menambah Tahap Roadmap',
      detail: action.title
    });
  } else if (action.type === 'create_task') {
    state.tasks.push({
      id: 'tsk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      projectId: targetProj.id,
      title: action.title || 'Tugas Baru dari AI',
      description: action.description || '',
      priority: ['Low', 'Medium', 'High', 'Critical'].includes(action.priority) ? action.priority : 'Medium',
      status: 'Not Started',
      deadline: action.target_date || '',
      createdAt: new Date().toISOString()
    });
    recordActivity(state, {
      projectId: targetProj.id,
      action: 'AI Membuat Tugas',
      detail: action.title
    });
  } else if (action.type === 'create_milestone') {
    state.milestones.push({
      id: 'ms_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      projectId: targetProj.id,
      title: action.title || 'Milestone Baru',
      targetDate: action.target_date || '',
      completed: false
    });
    recordActivity(state, {
      projectId: targetProj.id,
      action: 'AI Membuat Milestone',
      detail: action.title
    });
  } else if (action.type === 'create_journal' || action.type === 'save_analysis_journal') {
    state.journals.unshift({
      id: 'jrn_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      projectId: targetProj.id,
      title: action.title || (action.type === 'save_analysis_journal' ? 'Hasil Analisis AI' : 'Catatan Jurnal AI'),
      category: action.category || (action.type === 'save_analysis_journal' ? 'AI Analysis' : 'Development'),
      summary: action.description || '',
      doneItems: Array.isArray(action.done_items) ? action.done_items : [],
      blockers: action.blockers || '',
      createdAt: new Date().toISOString()
    });
    recordActivity(state, {
      projectId: targetProj.id,
      action: action.type === 'save_analysis_journal' ? 'AI Menyimpan Analisis' : 'AI Membuat Jurnal',
      detail: action.title
    });
  }

  commit();
}

function renderSidebar() {
  const navItems = [
    { id: 'overview', label: 'Overview', icon: 'layout-dashboard' },
    { id: 'projects', label: 'My Projects', icon: 'folder-kanban' },
    { id: 'tasks', label: 'Tasks & Activities', icon: 'check-square' },
    { id: 'roadmap', label: 'Roadmap', icon: 'git-branch' },
    { id: 'activity', label: 'Activity History', icon: 'history' },
    { id: 'documents', label: 'Documents', icon: 'file-text' },
    { id: 'analytics', label: 'Analytics', icon: 'bar-chart-2' },
    { id: 'settings', label: 'Pengaturan', icon: 'settings' }
  ];

  const hasKey = Boolean(getResolvedApiKey(state.owner));

  return `
    <aside class="${mobileMenuOpen ? 'fixed inset-y-0 left-0 z-40 flex' : 'hidden'} lg:flex lg:static lg:inset-auto w-64 shrink-0 flex-col ps-surface border-r">
      <div class="p-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-8 h-8 rounded-lg ps-accent-bg text-slate-950 flex items-center justify-center shrink-0">
            ${icon('layers', 'w-4 h-4')}
          </div>
          <div class="min-w-0">
            <div class="font-semibold text-sm truncate">${escapeHtml(state.owner.workspaceName || 'Project Studio')}</div>
            <div class="text-[11px] text-[var(--text-secondary)] flex items-center gap-1.5">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block"></span>
              <span>Ruang Kerja Pribadi</span>
            </div>
          </div>
        </div>
        <button id="closeMobileMenuBtn" class="lg:hidden p-1.5 rounded-md hover:bg-slate-800/40" aria-label="Tutup menu">
          ${icon('x', 'w-4 h-4')}
        </button>
      </div>

      <div class="p-3 flex-1 overflow-y-auto space-y-1">
        <div class="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">Workspace</div>
        ${navItems
          .map(
            (item) => `
          <button
            data-route="${item.id}"
            class="nav-route-btn w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition ${
              activeRoute === item.id
                ? 'ps-accent-bg text-slate-950 font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
            }"
          >
            ${icon(item.icon, 'w-4 h-4 shrink-0')}
            <span class="truncate">${item.label}</span>
          </button>
        `
          )
          .join('')}
      </div>

      <div class="p-3 border-t border-[var(--border-subtle)] space-y-2">
        <button id="openAiDrawerBtn" class="w-full flex items-center justify-between px-3 py-2 rounded-lg ps-surface-elevated hover:border-sky-400/50 text-xs font-medium">
          <span class="flex items-center gap-2">
            ${icon('sparkles', 'w-4 h-4 ps-accent-text')}
            <span>Project Studio AI</span>
          </span>
          <span class="px-1.5 py-0.5 rounded text-[10px] font-mono-code ${
            hasKey ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-300'
          }">${hasKey ? 'SIAP' : 'TANPA KEY'}</span>
        </button>

        <div class="px-2.5 py-1.5 rounded-lg bg-slate-500/5 flex items-center justify-between text-xs">
          <span class="truncate text-[var(--text-secondary)]">${escapeHtml(state.owner.name || 'Project Owner')}</span>
          <span class="text-[11px] font-mono-code text-[var(--text-secondary)]">${escapeHtml(getResolvedModel(state.owner))}</span>
        </div>
      </div>
    </aside>
  `;
}

function renderOverview() {
  const totalProjects = state.projects.length;
  const activeProjects = state.projects.filter((p) => p.status === 'Active').length;
  const completedProjects = state.projects.filter((p) => p.status === 'Completed').length;
  const pendingTasks = state.tasks.filter((t) => t.status !== 'Completed').length;

  const avgProgress = totalProjects
    ? Math.round(
        state.projects.reduce((acc, p) => acc + calculateProjectProgress(state, p.id), 0) / totalProjects
      )
    : 0;

  const lastProj =
    state.projects.find((p) => p.id === state.lastOpenedProjectId) || state.projects[0] || null;

  const upcomingMilestones = state.milestones.filter((m) => !m.completed).slice(0, 5);
  const recentActivities = state.activities.slice(0, 6);

  return `
    <div class="space-y-6">
      <div class="grid grid-cols-2 xl:grid-cols-5 gap-3.5">
        <div class="ps-surface rounded-xl p-4">
          <div class="text-xs text-[var(--text-secondary)]">Total Proyek</div>
          <div class="text-2xl font-semibold mt-1 font-mono-code">${totalProjects}</div>
        </div>
        <div class="ps-surface rounded-xl p-4">
          <div class="text-xs text-[var(--text-secondary)]">Proyek Aktif</div>
          <div class="text-2xl font-semibold mt-1 font-mono-code ps-accent-text">${activeProjects}</div>
        </div>
        <div class="ps-surface rounded-xl p-4">
          <div class="text-xs text-[var(--text-secondary)]">Proyek Selesai</div>
          <div class="text-2xl font-semibold mt-1 font-mono-code text-emerald-400">${completedProjects}</div>
        </div>
        <div class="ps-surface rounded-xl p-4">
          <div class="text-xs text-[var(--text-secondary)]">Tugas Tertunda</div>
          <div class="text-2xl font-semibold mt-1 font-mono-code text-amber-300">${pendingTasks}</div>
        </div>
        <div class="ps-surface rounded-xl p-4 col-span-2 xl:col-span-1">
          <div class="text-xs text-[var(--text-secondary)]">Progres Keseluruhan</div>
          <div class="text-2xl font-semibold mt-1 font-mono-code">${avgProgress}%</div>
        </div>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div class="ps-surface rounded-xl p-5 xl:col-span-2 space-y-4">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2 text-sm font-semibold">
              ${icon('play-circle', 'w-4 h-4 ps-accent-text')}
              <span>Lanjutkan Pengerjaan</span>
            </div>
            ${
              lastProj
                ? `<button data-open-project="${lastProj.id}" class="open-project-btn text-xs ps-accent-text hover:underline flex items-center gap-1">
                    <span>Buka Ruang Kerja</span>
                    ${icon('arrow-right', 'w-3.5 h-3.5')}
                   </button>`
                : ''
            }
          </div>

          ${
            lastProj
              ? `
            <div class="ps-surface-elevated rounded-xl p-4 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 class="font-semibold text-base">${escapeHtml(lastProj.name)}</h3>
                  <p class="text-xs text-[var(--text-secondary)] mt-0.5">${escapeHtml(lastProj.description || 'Belum ada deskripsi proyek.')}</p>
                </div>
                <span class="px-2.5 py-1 rounded-md text-xs font-mono-code bg-sky-500/15 ps-accent-text">
                  ${escapeHtml(lastProj.currentStage || 'Perencanaan')}
                </span>
              </div>
              <div class="space-y-1.5">
                <div class="flex justify-between text-xs text-[var(--text-secondary)]">
                  <span>Progres berbobot tugas</span>
                  <span class="font-mono-code">${calculateProjectProgress(state, lastProj.id)}%</span>
                </div>
                <div class="w-full h-2 rounded-full bg-slate-700/40 overflow-hidden">
                  <div class="h-full ps-accent-bg transition-all" style="width: ${calculateProjectProgress(state, lastProj.id)}%"></div>
                </div>
              </div>
            </div>
          `
              : `
            <div class="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center space-y-3">
              <div class="text-sm font-medium">Belum ada proyek aktif</div>
              <p class="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
                Mulai buat proyek pertama Anda untuk melacak tahapan pengembangan, tugas berbobot, jurnal, dan konsultasi Project Studio AI.
              </p>
              <button id="emptyCreateProjectBtn" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg ps-accent-bg text-slate-950 text-xs font-semibold">
                ${icon('plus', 'w-3.5 h-3.5')}
                <span>Buat Proyek Pertama</span>
              </button>
            </div>
          `
          }

          <div class="space-y-2.5 pt-2">
            <div class="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">Aktivitas Terbaru</div>
            ${
              recentActivities.length
                ? recentActivities
                    .map(
                      (a) => `
                  <div class="flex items-start justify-between gap-3 py-2 border-b border-[var(--border-subtle)] last:border-b-0 text-xs">
                    <div class="min-w-0">
                      <span class="font-medium">${escapeHtml(a.action)}</span>
                      ${a.detail ? `<span class="text-[var(--text-secondary)]"> — ${escapeHtml(a.detail)}</span>` : ''}
                    </div>
                    <span class="text-[11px] font-mono-code text-[var(--text-secondary)] shrink-0">${formatDate(a.timestamp)}</span>
                  </div>
                `
                    )
                    .join('')
                : `<p class="text-xs text-[var(--text-secondary)] py-2">Belum ada riwayat aktivitas tercatat.</p>`
            }
          </div>
        </div>

        <div class="ps-surface rounded-xl p-5 space-y-4">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2 text-sm font-semibold">
              ${icon('flag', 'w-4 h-4 ps-accent-text')}
              <span>Milestone Terdekat</span>
            </div>
            <span class="text-xs font-mono-code text-[var(--text-secondary)]">${upcomingMilestones.length}</span>
          </div>

          ${
            upcomingMilestones.length
              ? `<div class="space-y-2.5">
                  ${upcomingMilestones
                    .map((m) => {
                      const proj = state.projects.find((p) => p.id === m.projectId);
                      return `
                        <div class="ps-surface-elevated rounded-lg p-3 space-y-1">
                          <div class="text-xs font-medium">${escapeHtml(m.title)}</div>
                          <div class="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                            <span>${escapeHtml(proj ? proj.name : 'Proyek')}</span>
                            <span class="font-mono-code">${m.targetDate ? formatDate(m.targetDate) : 'Tanpa target'}</span>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
              : `<p class="text-xs text-[var(--text-secondary)] py-6 text-center">Belum ada milestone mendatang.</p>`
          }
        </div>
      </div>
    </div>
  `;
}

function renderProjectsList() {
  return `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-base font-semibold">Daftar Proyek (${state.projects.length})</h2>
          <p class="text-xs text-[var(--text-secondary)]">Kelola seluruh proyek pengembangan aplikasi Anda.</p>
        </div>
        <button id="openNewProjectModalBtn" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg ps-accent-bg text-slate-950 text-xs font-semibold">
          ${icon('plus', 'w-4 h-4')}
          <span>Proyek Baru</span>
        </button>
      </div>

      ${
        state.projects.length
          ? `<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              ${state.projects
                .map((p) => {
                  const prog = calculateProjectProgress(state, p.id);
                  return `
                    <div class="ps-surface rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-sky-400/40 transition">
                      <div class="space-y-2">
                        <div class="flex items-start justify-between gap-2">
                          <div class="flex items-center gap-2.5 min-w-0">
                            <div class="w-9 h-9 rounded-lg ps-surface-elevated flex items-center justify-center shrink-0 ps-accent-text font-mono-code text-xs font-semibold">
                              ${escapeHtml((p.name || 'PR').slice(0, 2).toUpperCase())}
                            </div>
                            <div class="min-w-0">
                              <h3 class="font-semibold text-sm truncate">${escapeHtml(p.name)}</h3>
                              <div class="text-[11px] text-[var(--text-secondary)]">${escapeHtml(p.category || 'Aplikasi')}</div>
                            </div>
                          </div>
                          <span class="px-2 py-0.5 rounded text-[11px] font-mono-code ${
                            p.status === 'Completed'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-sky-500/15 ps-accent-text'
                          }">${escapeHtml(p.status || 'Active')}</span>
                        </div>
                        <p class="text-xs text-[var(--text-secondary)] line-clamp-2">${escapeHtml(p.description || 'Tidak ada deskripsi.')}</p>
                      </div>

                      <div class="space-y-3">
                        <div class="flex items-center justify-between text-xs">
                          <span class="text-[var(--text-secondary)]">Tahap: <strong class="font-medium text-[var(--text-primary)]">${escapeHtml(p.currentStage || '-')}</strong></span>
                          <span class="font-mono-code font-semibold ps-accent-text">${prog}%</span>
                        </div>
                        <div class="w-full h-1.5 rounded-full bg-slate-700/40 overflow-hidden">
                          <div class="h-full ps-accent-bg" style="width: ${prog}%"></div>
                        </div>
                        <div class="flex items-center justify-between pt-1 text-[11px] text-[var(--text-secondary)]">
                          <span>Diperbarui ${formatDate(p.updatedAt || p.createdAt)}</span>
                          <button data-open-project="${p.id}" class="open-project-btn inline-flex items-center gap-1 ps-accent-text font-medium hover:underline">
                            <span>Buka</span>
                            ${icon('chevron-right', 'w-3.5 h-3.5')}
                          </button>
                        </div>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>`
          : `<div class="ps-surface rounded-xl p-10 text-center space-y-3">
              <div class="text-sm font-medium">Belum ada proyek tersimpan</div>
              <p class="text-xs text-[var(--text-secondary)]">Klik tombol <strong>Proyek Baru</strong> untuk memulai proyek baru dari nol.</p>
            </div>`
      }
    </div>
  `;
}

function renderProjectDetail() {
  const proj = state.projects.find((p) => p.id === selectedProjectId) || state.projects[0];
  if (!proj) {
    return `
      <div class="ps-surface rounded-xl p-8 text-center space-y-3">
        <div class="text-sm font-medium">Pilih atau buat proyek terlebih dahulu</div>
        <button id="openNewProjectModalBtn" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg ps-accent-bg text-slate-950 text-xs font-semibold">
          ${icon('plus', 'w-4 h-4')}
          <span>Proyek Baru</span>
        </button>
      </div>
    `;
  }

  selectedProjectId = proj.id;
  const prog = calculateProjectProgress(state, proj.id);
  const pTasks = state.tasks.filter((t) => t.projectId === proj.id);
  const pStages = state.stages.filter((s) => s.projectId === proj.id).sort((a, b) => a.order - b.order);
  const pJournals = state.journals.filter((j) => j.projectId === proj.id);
  const pDocs = state.documents.filter((d) => d.projectId === proj.id);
  const pActivities = state.activities.filter((a) => a.projectId === proj.id);

  const tabs = [
    { id: 'overview', label: 'Ringkasan' },
    { id: 'tasks', label: `Tugas (${pTasks.length})` },
    { id: 'roadmap', label: `Roadmap (${pStages.length})` },
    { id: 'journal', label: `Jurnal (${pJournals.length})` },
    { id: 'documents', label: `Dokumen (${pDocs.length})` },
    { id: 'activity', label: `Aktivitas (${pActivities.length})` },
    { id: 'settings', label: 'Pengaturan' }
  ];

  let tabContent = '';

  if (activeProjectTab === 'overview') {
    tabContent = `
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div class="ps-surface rounded-xl p-5 lg:col-span-2 space-y-3">
          <h3 class="text-sm font-semibold">Informasi Proyek</h3>
          <p class="text-xs text-[var(--text-secondary)] leading-relaxed">${escapeHtml(proj.description || 'Belum ada deskripsi proyek.')}</p>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
            <div class="ps-surface-elevated rounded-lg p-3">
              <div class="text-[var(--text-secondary)]">Kategori</div>
              <div class="font-medium mt-0.5">${escapeHtml(proj.category || '-')}</div>
            </div>
            <div class="ps-surface-elevated rounded-lg p-3">
              <div class="text-[var(--text-secondary)]">Mulai</div>
              <div class="font-mono-code mt-0.5">${escapeHtml(proj.startDate || '-')}</div>
            </div>
            <div class="ps-surface-elevated rounded-lg p-3">
              <div class="text-[var(--text-secondary)]">Target Rilis</div>
              <div class="font-mono-code mt-0.5">${escapeHtml(proj.targetRelease || '-')}</div>
            </div>
            <div class="ps-surface-elevated rounded-lg p-3">
              <div class="text-[var(--text-secondary)]">Tahap Aktif</div>
              <div class="font-medium mt-0.5 ps-accent-text">${escapeHtml(proj.currentStage || '-')}</div>
            </div>
          </div>
        </div>
        <div class="ps-surface rounded-xl p-5 space-y-3">
          <div class="flex items-center justify-between">
            <span class="text-sm font-semibold">Progres Berbobot</span>
            <span class="text-lg font-mono-code font-semibold ps-accent-text">${prog}%</span>
          </div>
          <div class="w-full h-2.5 rounded-full bg-slate-700/40 overflow-hidden">
            <div class="h-full ps-accent-bg" style="width: ${prog}%"></div>
          </div>
          <p class="text-[11px] text-[var(--text-secondary)]">
            Dihitung otomatis dari bobot prioritas tugas (Low=1, Medium=2, High=3, Critical=4).
          </p>
          <button data-ask-ai="Analisis progres proyek ${escapeHtml(proj.name)} dan sarankan langkah prioritas berikutnya." class="ask-ai-shortcut w-full mt-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg ps-surface-elevated hover:border-sky-400/50 text-xs font-medium">
            ${icon('sparkles', 'w-3.5 h-3.5 ps-accent-text')}
            <span>Tanya AI untuk Proyek Ini</span>
          </button>
        </div>
      </div>
    `;
  } else if (activeProjectTab === 'tasks') {
    tabContent = `
      <div class="ps-surface rounded-xl p-5 space-y-4">
        <form id="addTaskForm" class="grid grid-cols-1 md:grid-cols-5 gap-2.5">
          <input name="title" required placeholder="Judul pekerjaan..." class="md:col-span-2 px-3 py-2 rounded-lg ps-surface-elevated text-xs focus:outline-none" />
          <select name="priority" class="px-3 py-2 rounded-lg ps-surface-elevated text-xs">
            <option value="Low">Low</option>
            <option value="Medium" selected>Medium</option>
            <option value="High">High</option>
            <option value="Critical">Critical</option>
          </select>
          <input type="date" name="deadline" class="px-3 py-2 rounded-lg ps-surface-elevated text-xs" />
          <button type="submit" class="px-3 py-2 rounded-lg ps-accent-bg text-slate-950 text-xs font-semibold">Tambah Tugas</button>
        </form>

        <div class="divide-y divide-[var(--border-subtle)]">
          ${
            pTasks.length
              ? pTasks
                  .map(
                    (t) => `
                <div class="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div class="space-y-0.5 min-w-0">
                    <div class="font-medium ${t.status === 'Completed' ? 'line-through text-[var(--text-secondary)]' : ''}">${escapeHtml(t.title)}</div>
                    <div class="text-[11px] text-[var(--text-secondary)] font-mono-code">Prioritas: ${escapeHtml(t.priority)}${t.deadline ? ' · Deadline: ' + escapeHtml(t.deadline) : ''}</div>
                  </div>
                  <div class="flex items-center gap-2">
                    <select data-task-status="${t.id}" class="task-status-select px-2.5 py-1 rounded-lg ps-surface-elevated text-xs">
                      <option value="Not Started" ${t.status === 'Not Started' ? 'selected' : ''}>Not Started</option>
                      <option value="In Progress" ${t.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
                      <option value="Completed" ${t.status === 'Completed' ? 'selected' : ''}>Completed</option>
                    </select>
                    <button data-delete-task="${t.id}" class="delete-task-btn p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10" title="Hapus tugas">
                      ${icon('trash-2', 'w-3.5 h-3.5')}
                    </button>
                  </div>
                </div>
              `
                  )
                  .join('')
              : `<p class="text-xs text-[var(--text-secondary)] py-6 text-center">Belum ada tugas pada proyek ini.</p>`
          }
        </div>
      </div>
    `;
  } else if (activeProjectTab === 'roadmap') {
    tabContent = `
      <div class="ps-surface rounded-xl p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <form id="addStageForm" class="flex flex-1 min-w-[240px] gap-2">
            <input name="title" required placeholder="Nama tahapan baru..." class="flex-1 px-3 py-2 rounded-lg ps-surface-elevated text-xs" />
            <button type="submit" class="px-3.5 py-2 rounded-lg ps-accent-bg text-slate-950 text-xs font-semibold">Tambah Tahap</button>
          </form>
          ${
            !pStages.length
              ? `<button id="applyDefaultStagesBtn" class="px-3 py-2 rounded-lg ps-surface-elevated text-xs font-medium hover:border-sky-400/50">Muat 10 Tahap Standar</button>`
              : ''
          }
        </div>

        <div class="space-y-2">
          ${
            pStages.length
              ? pStages
                  .map(
                    (s, idx) => `
                <div class="ps-surface-elevated rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div class="flex items-center gap-3 min-w-0">
                    <span class="font-mono-code text-[var(--text-secondary)]">${String(idx + 1).padStart(2, '0')}</span>
                    <span class="font-medium truncate">${escapeHtml(s.title)}</span>
                  </div>
                  <select data-stage-status="${s.id}" class="stage-status-select px-2.5 py-1 rounded-md bg-transparent border border-[var(--border-subtle)] text-xs">
                    <option value="Not Started" ${s.status === 'Not Started' ? 'selected' : ''}>Not Started</option>
                    <option value="In Progress" ${s.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
                    <option value="On Hold" ${s.status === 'On Hold' ? 'selected' : ''}>On Hold</option>
                    <option value="Completed" ${s.status === 'Completed' ? 'selected' : ''}>Completed</option>
                  </select>
                </div>
              `
                  )
                  .join('')
              : `<p class="text-xs text-[var(--text-secondary)] py-6 text-center">Belum ada tahapan roadmap. Tambahkan secara manual atau gunakan AI Roadmap Generator.</p>`
          }
        </div>
      </div>
    `;
  } else if (activeProjectTab === 'journal') {
    tabContent = `
      <div class="ps-surface rounded-xl p-5 space-y-4">
        <form id="addJournalForm" class="space-y-2.5">
          <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <input name="title" required placeholder="Judul catatan jurnal..." class="md:col-span-2 px-3 py-2 rounded-lg ps-surface-elevated text-xs" />
            <input name="category" placeholder="Kategori (mis. Backend, UI)" class="px-3 py-2 rounded-lg ps-surface-elevated text-xs" />
          </div>
          <textarea name="summary" rows="2" required placeholder="Ringkasan perkembangan hari ini..." class="w-full px-3 py-2 rounded-lg ps-surface-elevated text-xs"></textarea>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <input name="doneItems" placeholder="Hal yang sudah dilakukan (pisahkan dengan koma)" class="px-3 py-2 rounded-lg ps-surface-elevated text-xs" />
            <input name="blockers" placeholder="Kendala / blocker (opsional)" class="px-3 py-2 rounded-lg ps-surface-elevated text-xs" />
          </div>
          <button type="submit" class="px-3.5 py-2 rounded-lg ps-accent-bg text-slate-950 text-xs font-semibold">Simpan Jurnal</button>
        </form>

        <div class="space-y-3 pt-2">
          ${
            pJournals.length
              ? pJournals
                  .map(
                    (j) => `
                <div class="ps-surface-elevated rounded-xl p-4 space-y-2 text-xs">
                  <div class="flex items-center justify-between gap-2">
                    <div class="font-semibold text-sm">${escapeHtml(j.title)}</div>
                    <span class="font-mono-code text-[11px] text-[var(--text-secondary)]">${formatDate(j.createdAt)}</span>
                  </div>
                  <div class="text-[11px] ps-accent-text font-mono-code">${escapeHtml(j.category || 'Journal')}</div>
                  <p class="text-[var(--text-secondary)]">${escapeHtml(j.summary)}</p>
                  ${
                    j.doneItems?.length
                      ? `<ul class="list-disc list-inside text-[var(--text-secondary)] space-y-0.5">${j.doneItems
                          .map((d) => `<li>${escapeHtml(d)}</li>`)
                          .join('')}</ul>`
                      : ''
                  }
                  ${
                    j.blockers
                      ? `<div class="text-amber-300 text-[11px]">Kendala: ${escapeHtml(j.blockers)}</div>`
                      : ''
                  }
                </div>
              `
                  )
                  .join('')
              : `<p class="text-xs text-[var(--text-secondary)] py-6 text-center">Belum ada jurnal perkembangan untuk proyek ini.</p>`
          }
        </div>
      </div>
    `;
  } else if (activeProjectTab === 'documents') {
    tabContent = `
      <div class="ps-surface rounded-xl p-5 space-y-4">
        <form id="addDocForm" class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <input name="title" required placeholder="Nama dokumen / spesifikasi..." class="px-3 py-2 rounded-lg ps-surface-elevated text-xs" />
          <input name="category" placeholder="Kategori (PRD, Desain, Teknis)" class="px-3 py-2 rounded-lg ps-surface-elevated text-xs" />
          <button type="submit" class="px-3 py-2 rounded-lg ps-accent-bg text-slate-950 text-xs font-semibold">Catat Dokumen</button>
        </form>
        <div class="space-y-2">
          ${
            pDocs.length
              ? pDocs
                  .map(
                    (d) => `
                <div class="ps-surface-elevated rounded-lg px-4 py-2.5 flex items-center justify-between text-xs">
                  <span class="font-medium">${escapeHtml(d.title)}</span>
                  <span class="font-mono-code text-[var(--text-secondary)]">${escapeHtml(d.category || 'Dokumen')}</span>
                </div>
              `
                  )
                  .join('')
              : `<p class="text-xs text-[var(--text-secondary)] py-6 text-center">Belum ada catatan dokumen proyek.</p>`
          }
        </div>
      </div>
    `;
  } else if (activeProjectTab === 'activity') {
    tabContent = `
      <div class="ps-surface rounded-xl p-5 space-y-2">
        ${
          pActivities.length
            ? pActivities
                .map(
                  (a) => `
              <div class="py-2 border-b border-[var(--border-subtle)] last:border-b-0 flex items-center justify-between text-xs">
                <span><strong>${escapeHtml(a.action)}</strong>${a.detail ? ` — ${escapeHtml(a.detail)}` : ''}</span>
                <span class="font-mono-code text-[var(--text-secondary)]">${formatDate(a.timestamp)}</span>
              </div>
            `
                )
                .join('')
            : `<p class="text-xs text-[var(--text-secondary)] py-6 text-center">Belum ada aktivitas pada proyek ini.</p>`
        }
      </div>
    `;
  } else if (activeProjectTab === 'settings') {
    tabContent = `
      <div class="ps-surface rounded-xl p-5 space-y-4 max-w-2xl">
        <form id="editProjectForm" class="space-y-3 text-xs">
          <div>
            <label class="block text-[var(--text-secondary)] mb-1">Nama Proyek</label>
            <input name="name" value="${escapeHtml(proj.name)}" required class="w-full px-3 py-2 rounded-lg ps-surface-elevated" />
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-[var(--text-secondary)] mb-1">Tahap Aktif</label>
              <input name="currentStage" value="${escapeHtml(proj.currentStage || '')}" class="w-full px-3 py-2 rounded-lg ps-surface-elevated" />
            </div>
            <div>
              <label class="block text-[var(--text-secondary)] mb-1">Status Proyek</label>
              <select name="status" class="w-full px-3 py-2 rounded-lg ps-surface-elevated">
                <option value="Active" ${proj.status === 'Active' ? 'selected' : ''}>Active</option>
                <option value="On Hold" ${proj.status === 'On Hold' ? 'selected' : ''}>On Hold</option>
                <option value="Completed" ${proj.status === 'Completed' ? 'selected' : ''}>Completed</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block text-[var(--text-secondary)] mb-1">Deskripsi</label>
            <textarea name="description" rows="3" class="w-full px-3 py-2 rounded-lg ps-surface-elevated">${escapeHtml(proj.description || '')}</textarea>
          </div>
          <div class="flex items-center justify-between pt-2">
            <button type="submit" class="px-4 py-2 rounded-lg ps-accent-bg text-slate-950 font-semibold">Simpan Perubahan</button>
            <button type="button" id="deleteProjectBtn" class="px-3 py-2 rounded-lg bg-rose-500/15 text-rose-400 font-medium">Hapus Proyek</button>
          </div>
        </form>
      </div>
    `;
  }

  return `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <button data-route="projects" class="nav-route-btn p-2 rounded-lg ps-surface hover:border-sky-400/50" title="Kembali ke daftar proyek">
            ${icon('arrow-left', 'w-4 h-4')}
          </button>
          <div>
            <h2 class="text-base font-semibold">${escapeHtml(proj.name)}</h2>
            <div class="text-xs text-[var(--text-secondary)] font-mono-code">${escapeHtml(proj.status)} · ${prog}%</div>
          </div>
        </div>
      </div>

      <div class="flex gap-1.5 overflow-x-auto pb-1">
        ${tabs
          .map(
            (t) => `
          <button
            data-proj-tab="${t.id}"
            class="proj-tab-btn px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
              activeProjectTab === t.id
                ? 'ps-accent-bg text-slate-950 font-semibold'
                : 'ps-surface text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }"
          >${t.label}</button>
        `
          )
          .join('')}
      </div>

      ${tabContent}
    </div>
  `;
}

function renderSecondaryPages() {
  if (activeRoute === 'projects') return renderProjectsList();
  if (activeRoute === 'project-detail') return renderProjectDetail();

  if (activeRoute === 'tasks') {
    return `
      <div class="ps-surface rounded-xl p-5 space-y-3">
        <h2 class="text-base font-semibold">Semua Tugas (${state.tasks.length})</h2>
        ${
          state.tasks.length
            ? state.tasks
                .map((t) => {
                  const p = state.projects.find((pr) => pr.id === t.projectId);
                  return `
                    <div class="py-2.5 border-b border-[var(--border-subtle)] last:border-b-0 flex items-center justify-between text-xs">
                      <div>
                        <div class="font-medium">${escapeHtml(t.title)}</div>
                        <div class="text-[11px] text-[var(--text-secondary)]">${escapeHtml(p ? p.name : '-')} · Prioritas: ${escapeHtml(t.priority)}</div>
                      </div>
                      <span class="font-mono-code px-2 py-0.5 rounded ps-surface-elevated">${escapeHtml(t.status)}</span>
                    </div>
                  `;
                })
                .join('')
            : `<p class="text-xs text-[var(--text-secondary)] py-6 text-center">Belum ada tugas di workspace.</p>`
        }
      </div>
    `;
  }

  if (activeRoute === 'roadmap') {
    return `
      <div class="ps-surface rounded-xl p-5 space-y-3">
        <h2 class="text-base font-semibold">Roadmap Lintas Proyek (${state.stages.length} Tahapan)</h2>
        ${
          state.stages.length
            ? state.stages
                .map((s) => {
                  const p = state.projects.find((pr) => pr.id === s.projectId);
                  return `
                    <div class="py-2.5 border-b border-[var(--border-subtle)] last:border-b-0 flex items-center justify-between text-xs">
                      <div>
                        <div class="font-medium">${escapeHtml(s.title)}</div>
                        <div class="text-[11px] text-[var(--text-secondary)]">${escapeHtml(p ? p.name : '-')}</div>
                      </div>
                      <span class="font-mono-code px-2 py-0.5 rounded ps-surface-elevated">${escapeHtml(s.status)}</span>
                    </div>
                  `;
                })
                .join('')
            : `<p class="text-xs text-[var(--text-secondary)] py-6 text-center">Belum ada tahapan roadmap.</p>`
        }
      </div>
    `;
  }

  if (activeRoute === 'activity') {
    return `
      <div class="ps-surface rounded-xl p-5 space-y-2">
        <h2 class="text-base font-semibold mb-2">Riwayat Aktivitas (${state.activities.length})</h2>
        ${
          state.activities.length
            ? state.activities
                .map(
                  (a) => `
              <div class="py-2 border-b border-[var(--border-subtle)] last:border-b-0 flex items-center justify-between text-xs">
                <span><strong>${escapeHtml(a.action)}</strong>${a.detail ? ` — ${escapeHtml(a.detail)}` : ''}</span>
                <span class="font-mono-code text-[var(--text-secondary)]">${formatDate(a.timestamp)}</span>
              </div>
            `
                )
                .join('')
            : `<p class="text-xs text-[var(--text-secondary)] py-6 text-center">Belum ada aktivitas tercatat.</p>`
        }
      </div>
    `;
  }

  if (activeRoute === 'documents') {
    return `
      <div class="ps-surface rounded-xl p-5 space-y-2">
        <h2 class="text-base font-semibold mb-2">Dokumen Proyek (${state.documents.length})</h2>
        ${
          state.documents.length
            ? state.documents
                .map((d) => {
                  const p = state.projects.find((pr) => pr.id === d.projectId);
                  return `
                    <div class="py-2.5 border-b border-[var(--border-subtle)] last:border-b-0 flex items-center justify-between text-xs">
                      <span class="font-medium">${escapeHtml(d.title)}</span>
                      <span class="font-mono-code text-[var(--text-secondary)]">${escapeHtml(p ? p.name : '-')}</span>
                    </div>
                  `;
                })
                .join('')
            : `<p class="text-xs text-[var(--text-secondary)] py-6 text-center">Belum ada dokumen tersimpan.</p>`
        }
      </div>
    `;
  }

  if (activeRoute === 'analytics') {
    return `
      <div class="ps-surface rounded-xl p-5 space-y-4">
        <h2 class="text-base font-semibold">Analitik Progres Proyek</h2>
        ${
          state.projects.length
            ? `<div class="space-y-3">
                ${state.projects
                  .map((p) => {
                    const pct = calculateProjectProgress(state, p.id);
                    return `
                      <div class="space-y-1">
                        <div class="flex justify-between text-xs">
                          <span>${escapeHtml(p.name)}</span>
                          <span class="font-mono-code">${pct}%</span>
                        </div>
                        <div class="w-full h-2 rounded-full bg-slate-700/40 overflow-hidden">
                          <div class="h-full ps-accent-bg" style="width: ${pct}%"></div>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>`
            : `<p class="text-xs text-[var(--text-secondary)] py-6 text-center">Buat proyek terlebih dahulu untuk melihat grafik progres.</p>`
        }
      </div>
    `;
  }

  const resolvedKey = getResolvedApiKey(state.owner);
  const resolvedModel = getResolvedModel(state.owner);

  return `
    <div class="ps-surface rounded-xl p-5 space-y-5 max-w-2xl">
      <div>
        <h2 class="text-base font-semibold">Pengaturan & Gemini API</h2>
        <p class="text-xs text-[var(--text-secondary)]">Konfigurasi workspace, tema, dan koneksi Gemini API Key (mendukung Environment Variable Netlify).</p>
      </div>

      <form id="settingsForm" class="space-y-3 text-xs">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-[var(--text-secondary)] mb-1">Nama Pemilik</label>
            <input name="ownerName" value="${escapeHtml(state.owner.name || '')}" class="w-full px-3 py-2 rounded-lg ps-surface-elevated" />
          </div>
          <div>
            <label class="block text-[var(--text-secondary)] mb-1">Nama Workspace</label>
            <input name="workspaceName" value="${escapeHtml(state.owner.workspaceName || '')}" class="w-full px-3 py-2 rounded-lg ps-surface-elevated" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-[var(--text-secondary)] mb-1">Tema Tampilan</label>
            <select name="theme" class="w-full px-3 py-2 rounded-lg ps-surface-elevated">
              <option value="dark" ${state.owner.theme === 'dark' ? 'selected' : ''}>Midnight Navy (Gelap)</option>
              <option value="light" ${state.owner.theme === 'light' ? 'selected' : ''}>Mode Terang</option>
            </select>
          </div>
          <div>
            <label class="block text-[var(--text-secondary)] mb-1">Model Gemini</label>
            <select name="geminiModel" class="w-full px-3 py-2 rounded-lg ps-surface-elevated">
              <option value="gemini-3.8-flash" ${resolvedModel === 'gemini-3.8-flash' ? 'selected' : ''}>gemini-3.8-flash</option>
              <option value="gemini-3.5-flash-lite" ${resolvedModel === 'gemini-3.5-flash-lite' ? 'selected' : ''}>gemini-3.5-flash-lite</option>
              <option value="gemini-3.6-flash" ${resolvedModel === 'gemini-3.6-flash' ? 'selected' : ''}>gemini-3.6-flash</option>
            </select>
          </div>
        </div>

        <div>
          <label class="block text-[var(--text-secondary)] mb-1">
            Gemini API Key (Opsional jika sudah diset di Netlify Env <code class="font-mono-code">VITE_GEMINI_API_KEY</code>)
          </label>
          <input
            type="password"
            name="geminiApiKey"
            value="${escapeHtml(state.owner.geminiApiKey || '')}"
            placeholder="AIza..."
            class="w-full px-3 py-2 rounded-lg ps-surface-elevated font-mono-code"
          />
          <div class="text-[11px] mt-1 ${resolvedKey ? 'text-emerald-400' : 'text-amber-300'}">
            Status koneksi API Key: ${resolvedKey ? 'Terdeteksi aktif' : 'Belum terpasang di env maupun input manual'}
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
          <button type="submit" class="px-4 py-2 rounded-lg ps-accent-bg text-slate-950 font-semibold">Simpan Pengaturan</button>
          <button type="button" id="resetWorkspaceBtn" class="px-3 py-2 rounded-lg bg-rose-500/15 text-rose-400 font-medium">Reset Semua Data</button>
        </div>
      </form>
    </div>
  `;
}

function renderAiDrawer() {
  if (!aiDrawerOpen) return '';
  const activeProj = state.projects.find((p) => p.id === selectedProjectId) || state.projects[0] || null;

  return `
    <div class="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs">
      <div class="w-full max-w-xl ps-surface h-full flex flex-col border-l shadow-2xl">
        <div class="px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between ps-glass-subtle">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-9 h-9 rounded-full bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0">
              ${icon('sparkles', 'w-4 h-4 ps-accent-text')}
            </div>
            <div class="min-w-0">
              <div class="text-sm font-semibold flex items-center gap-2">
                <span>Project Studio AI</span>
                <span class="w-2 h-2 rounded-full bg-emerald-400 inline-block"></span>
              </div>
              <div class="text-[11px] text-[var(--text-secondary)] truncate">
                ${escapeHtml(activeProj ? 'Konteks: ' + activeProj.name : 'Mode Tunggal · Perencanaan, Roadmap, Tugas & Analisis')}
              </div>
            </div>
          </div>
          <button id="closeAiDrawerBtn" class="p-2 rounded-full hover:bg-slate-500/15 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition" aria-label="Tutup chat">
            ${icon('x', 'w-4 h-4')}
          </button>
        </div>

        <div id="aiMessagesContainer" class="ps-chat-scroll flex-1 overflow-y-auto px-4 py-5 space-y-5 text-[13px]">
          ${
            aiError
              ? `<div class="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">${escapeHtml(aiError)}</div>`
              : ''
          }
          ${
            state.aiHistory.length
              ? state.aiHistory
                  .map((msg, msgIdx) => {
                    const isUser = msg.role === 'user';
                    if (isUser) {
                      return `
                        <div class="flex justify-end">
                          <div class="ps-user-bubble max-w-[82%] px-4 py-2.5 shadow-sm">
                            <div class="whitespace-pre-line leading-relaxed">${escapeHtml(msg.text)}</div>
                          </div>
                        </div>
                      `;
                    }
                    return `
                      <div class="flex items-start gap-2.5">
                        <div class="w-7 h-7 rounded-full ps-surface-elevated border border-sky-400/25 flex items-center justify-center shrink-0 mt-0.5">
                          ${icon('bot', 'w-3.5 h-3.5 ps-accent-text')}
                        </div>
                        <div class="flex-1 min-w-0 space-y-2.5">
                          <div class="ps-ai-bubble max-w-[92%] px-4 py-3">
                            <div class="whitespace-pre-line leading-relaxed">${escapeHtml(msg.text)}</div>
                          </div>

                          ${
                            Array.isArray(msg.proposedActions) && msg.proposedActions.length
                              ? `<div class="max-w-[92%] space-y-2 pt-0.5">
                                  <div class="text-[11px] font-medium text-[var(--text-secondary)] flex items-center gap-1.5 px-1">
                                    ${icon('wand-2', 'w-3 h-3 ps-accent-text')}
                                    <span>Saran tindakan siap diterapkan:</span>
                                  </div>
                                  ${msg.proposedActions
                                    .map(
                                      (act, actIdx) => `
                                    <div class="ps-surface rounded-xl p-3 border border-sky-400/25 flex items-center justify-between gap-3">
                                      <div class="space-y-0.5 min-w-0">
                                        <div class="font-mono-code text-[10px] uppercase tracking-wider ps-accent-text">${escapeHtml(act.type)}</div>
                                        <div class="font-semibold text-xs truncate">${escapeHtml(act.title)}</div>
                                        ${act.description ? `<div class="text-[11px] text-[var(--text-secondary)] line-clamp-2">${escapeHtml(act.description)}</div>` : ''}
                                      </div>
                                      <button
                                        data-apply-action="${msgIdx}:${actIdx}"
                                        class="apply-ai-action-btn shrink-0 px-3 py-1.5 rounded-lg ps-accent-bg text-slate-950 font-semibold text-xs hover:opacity-90 transition"
                                      >Terapkan</button>
                                    </div>
                                  `
                                    )
                                    .join('')}
                                </div>`
                              : ''
                          }
                        </div>
                      </div>
                    `;
                  })
                  .join('')
              : `<div class="h-full flex flex-col items-center justify-center text-center px-6 py-12 space-y-2.5">
                  <div class="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center">
                    ${icon('sparkles', 'w-5 h-5 ps-accent-text')}
                  </div>
                  <div class="text-sm font-semibold">Mulai ngobrol dengan Project Studio AI</div>
                  <p class="text-xs text-[var(--text-secondary)] max-w-sm leading-relaxed">
                    Cukup ketik apa yang kamu butuhkan — mulai dari rencana proyek, roadmap, analisis progres, ide fitur, sampai pembuatan tugas.
                  </p>
                 </div>`
          }
          ${
            aiLoading
              ? `<div class="flex items-start gap-2.5">
                  <div class="w-7 h-7 rounded-full ps-surface-elevated border border-sky-400/25 flex items-center justify-center shrink-0">
                    ${icon('bot', 'w-3.5 h-3.5 ps-accent-text')}
                  </div>
                  <div class="ps-ai-bubble px-4 py-3 text-xs text-[var(--text-secondary)] flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full bg-sky-400 animate-ping inline-block"></span>
                    <span>Sedang mengetik jawaban...</span>
                  </div>
                 </div>`
              : ''
          }
        </div>

        <form id="aiChatForm" class="p-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div class="flex items-center gap-2 ps-surface-elevated rounded-2xl px-3 py-1.5 focus-within:border-sky-400/60 transition">
            <input
              name="prompt"
              required
              autocomplete="off"
              placeholder="Ketik pesan, rencana, roadmap, atau tugas..."
              class="flex-1 bg-transparent py-2 text-[13px] focus:outline-none"
            />
            <button
              type="submit"
              ${aiLoading ? 'disabled' : ''}
              class="w-9 h-9 rounded-xl ps-accent-bg text-slate-950 flex items-center justify-center shrink-0 hover:opacity-90 disabled:opacity-40 transition"
              aria-label="Kirim pesan"
            >
              ${icon('send', 'w-4 h-4')}
            </button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function renderNewProjectModal() {
  const modalEl = document.getElementById('newProjectModal');
  if (!modalEl) return;
  modalEl.innerHTML = `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65">
      <div class="w-full max-w-md ps-surface rounded-2xl p-5 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-semibold">Buat Proyek Baru</h3>
          <button id="closeNewProjectModalBtn" class="p-1 rounded-lg hover:bg-slate-500/10">${icon('x', 'w-4 h-4')}</button>
        </div>
        <form id="createProjectForm" class="space-y-3 text-xs">
          <div>
            <label class="block text-[var(--text-secondary)] mb-1">Nama Proyek</label>
            <input name="name" required placeholder="Contoh: App Studio" class="w-full px-3 py-2 rounded-lg ps-surface-elevated" />
          </div>
          <div>
            <label class="block text-[var(--text-secondary)] mb-1">Kategori</label>
            <input name="category" placeholder="Web App / Mobile App / SaaS" class="w-full px-3 py-2 rounded-lg ps-surface-elevated" />
          </div>
          <div>
            <label class="block text-[var(--text-secondary)] mb-1">Target Rilis</label>
            <input type="date" name="targetRelease" class="w-full px-3 py-2 rounded-lg ps-surface-elevated" />
          </div>
          <div>
            <label class="block text-[var(--text-secondary)] mb-1">Deskripsi Singkat</label>
            <textarea name="description" rows="2" placeholder="Tujuan dan ruang lingkup aplikasi..." class="w-full px-3 py-2 rounded-lg ps-surface-elevated"></textarea>
          </div>
          <label class="flex items-center gap-2 pt-1">
            <input type="checkbox" name="useTemplate" checked class="rounded" />
            <span>Sertakan 10 tahapan pengembangan standar</span>
          </label>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" id="cancelNewProjectBtn" class="px-3 py-2 rounded-lg ps-surface-elevated">Batal</button>
            <button type="submit" class="px-4 py-2 rounded-lg ps-accent-bg text-slate-950 font-semibold">Simpan Proyek</button>
          </div>
        </form>
      </div>
    </div>
  `;
  modalEl.classList.remove('hidden');
  createIcons({ icons });

  document.getElementById('closeNewProjectModalBtn')?.addEventListener('click', () => modalEl.classList.add('hidden'));
  document.getElementById('cancelNewProjectBtn')?.addEventListener('click', () => modalEl.classList.add('hidden'));

  document.getElementById('createProjectForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const id = 'proj_' + Date.now();
    const name = String(fd.get('name') || '').trim();
    const useTemplate = Boolean(fd.get('useTemplate'));
    const newProj = {
      id,
      name,
      category: String(fd.get('category') || 'Aplikasi').trim(),
      description: String(fd.get('description') || '').trim(),
      targetRelease: String(fd.get('targetRelease') || ''),
      startDate: new Date().toISOString().slice(0, 10),
      currentStage: useTemplate ? DEFAULT_STAGES_TEMPLATE[0] : 'Perencanaan',
      status: 'Active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    state.projects.unshift(newProj);
    if (useTemplate) {
      DEFAULT_STAGES_TEMPLATE.forEach((title, idx) => {
        state.stages.push({
          id: 'stg_' + Date.now() + '_' + idx,
          projectId: id,
          title,
          status: idx === 0 ? 'In Progress' : 'Not Started',
          order: idx + 1
        });
      });
    }
    state.lastOpenedProjectId = id;
    selectedProjectId = id;
    recordActivity(state, { projectId: id, action: 'Membuat Proyek Baru', detail: name });
    modalEl.classList.add('hidden');
    activeRoute = 'project-detail';
    activeProjectTab = 'overview';
    commit();
  });
}

function render() {
  const root = document.getElementById('root');
  if (!root) return;

  const pageTitleMap = {
    overview: 'Overview',
    projects: 'Daftar Proyek',
    'project-detail': 'Ruang Kerja Proyek',
    tasks: 'Tugas & Aktivitas',
    roadmap: 'Roadmap',
    activity: 'Riwayat Aktivitas',
    documents: 'Dokumen',
    analytics: 'Analitik',
    settings: 'Pengaturan'
  };

  root.innerHTML = `
    <div class="min-h-screen flex">
      ${renderSidebar()}
      <div class="flex-1 flex flex-col min-w-0">
        <header class="h-14 px-4 lg:px-6 border-b border-[var(--border-subtle)] ps-glass-subtle sticky top-0 z-20 flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <button id="openMobileMenuBtn" class="lg:hidden p-2 rounded-lg ps-surface" aria-label="Buka menu">
              ${icon('menu', 'w-4 h-4')}
            </button>
            <h1 class="text-sm font-semibold truncate">${escapeHtml(pageTitleMap[activeRoute] || 'Project Studio')}</h1>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button id="headerAiBtn" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg ps-surface hover:border-sky-400/50 text-xs font-medium">
              ${icon('sparkles', 'w-3.5 h-3.5 ps-accent-text')}
              <span class="hidden sm:inline">AI Copilot</span>
            </button>
            <button id="headerNewProjectBtn" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg ps-accent-bg text-slate-950 text-xs font-semibold">
              ${icon('plus', 'w-3.5 h-3.5')}
              <span>Proyek Baru</span>
            </button>
          </div>
        </header>

        <main class="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">
          ${activeRoute === 'overview' ? renderOverview() : renderSecondaryPages()}
        </main>
      </div>
    </div>
    <div id="newProjectModal" class="hidden"></div>
    ${renderAiDrawer()}
  `;

  createIcons({ icons });
  bindEvents();
  const chatBox = document.getElementById('aiMessagesContainer');
  if (chatBox) {
    chatBox.scrollTop = chatBox.scrollHeight;
  }
}

function bindEvents() {
  document.getElementById('openMobileMenuBtn')?.addEventListener('click', () => {
    mobileMenuOpen = true;
    render();
  });
  document.getElementById('closeMobileMenuBtn')?.addEventListener('click', () => {
    mobileMenuOpen = false;
    render();
  });

  document.querySelectorAll('.nav-route-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeRoute = btn.getAttribute('data-route') || 'overview';
      mobileMenuOpen = false;
      render();
    });
  });

  document.querySelectorAll('.open-project-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.getAttribute('data-open-project');
      if (pid) {
        selectedProjectId = pid;
        state.lastOpenedProjectId = pid;
        activeRoute = 'project-detail';
        activeProjectTab = 'overview';
        commit();
      }
    });
  });

  const openNewModal = () => renderNewProjectModal();
  document.getElementById('headerNewProjectBtn')?.addEventListener('click', openNewModal);
  document.getElementById('emptyCreateProjectBtn')?.addEventListener('click', openNewModal);
  document.getElementById('openNewProjectModalBtn')?.addEventListener('click', openNewModal);

  const openAi = () => {
    aiDrawerOpen = true;
    aiError = '';
    render();
  };
  document.getElementById('openAiDrawerBtn')?.addEventListener('click', openAi);
  document.getElementById('headerAiBtn')?.addEventListener('click', openAi);
  document.getElementById('closeAiDrawerBtn')?.addEventListener('click', () => {
    aiDrawerOpen = false;
    render();
  });

  document.querySelectorAll('.ask-ai-shortcut').forEach((btn) => {
    btn.addEventListener('click', () => {
      aiDrawerOpen = true;
      aiError = '';
      render();
      const input = document.querySelector('#aiChatForm input[name="prompt"]');
      if (input) {
        input.value = btn.getAttribute('data-ask-ai') || '';
        input.focus();
      }
    });
  });



  document.getElementById('aiChatForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const prompt = String(fd.get('prompt') || '').trim();
    if (!prompt || aiLoading) return;

    aiError = '';
    aiLoading = true;
    state.aiHistory.push({
      role: 'user',
      text: prompt,
      mode: aiMode,
      proposedActions: []
    });
    render();

    try {
      const result = await askProjectStudioAI({
        state,
        projectId: selectedProjectId,
        mode: aiMode,
        userPrompt: prompt
      });
      state.aiHistory.push({
        role: 'assistant',
        text: result.reply,
        mode: aiMode,
        proposedActions: result.proposedActions
      });
    } catch (err) {
      aiError = err instanceof Error ? err.message : 'Terjadi kesalahan saat menghubungi Gemini API.';
    } finally {
      aiLoading = false;
      commit();
    }
  });

  document.querySelectorAll('.apply-ai-action-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pair = (btn.getAttribute('data-apply-action') || '').split(':');
      const msgIdx = Number(pair[0]);
      const actIdx = Number(pair[1]);
      const action = state.aiHistory[msgIdx]?.proposedActions?.[actIdx];
      if (action) {
        applyProposedAction(action, selectedProjectId);
      }
    });
  });

  document.querySelectorAll('.proj-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeProjectTab = btn.getAttribute('data-proj-tab') || 'overview';
      render();
    });
  });

  document.getElementById('addTaskForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const proj = state.projects.find((p) => p.id === selectedProjectId);
    if (!proj) return;
    const fd = new FormData(e.currentTarget);
    const title = String(fd.get('title') || '').trim();
    if (!title) return;
    state.tasks.unshift({
      id: 'tsk_' + Date.now(),
      projectId: proj.id,
      title,
      priority: String(fd.get('priority') || 'Medium'),
      deadline: String(fd.get('deadline') || ''),
      status: 'Not Started',
      createdAt: new Date().toISOString()
    });
    recordActivity(state, { projectId: proj.id, action: 'Menambah Tugas', detail: title });
    commit();
  });

  document.querySelectorAll('.task-status-select').forEach((sel) => {
    sel.addEventListener('change', () => {
      const tid = sel.getAttribute('data-task-status');
      const task = state.tasks.find((t) => t.id === tid);
      if (task) {
        task.status = sel.value;
        recordActivity(state, { projectId: task.projectId, action: 'Update Status Tugas', detail: `${task.title} -> ${task.status}` });
        commit();
      }
    });
  });

  document.querySelectorAll('.delete-task-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.getAttribute('data-delete-task');
      state.tasks = state.tasks.filter((t) => t.id !== tid);
      commit();
    });
  });

  document.getElementById('addStageForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const proj = state.projects.find((p) => p.id === selectedProjectId);
    if (!proj) return;
    const fd = new FormData(e.currentTarget);
    const title = String(fd.get('title') || '').trim();
    if (!title) return;
    const count = state.stages.filter((s) => s.projectId === proj.id).length;
    state.stages.push({
      id: 'stg_' + Date.now(),
      projectId: proj.id,
      title,
      status: 'Not Started',
      order: count + 1
    });
    recordActivity(state, { projectId: proj.id, action: 'Menambah Tahap Roadmap', detail: title });
    commit();
  });

  document.getElementById('applyDefaultStagesBtn')?.addEventListener('click', () => {
    const proj = state.projects.find((p) => p.id === selectedProjectId);
    if (!proj) return;
    DEFAULT_STAGES_TEMPLATE.forEach((title, idx) => {
      state.stages.push({
        id: 'stg_' + Date.now() + '_' + idx,
        projectId: proj.id,
        title,
        status: idx === 0 ? 'In Progress' : 'Not Started',
        order: idx + 1
      });
    });
    commit();
  });

  document.querySelectorAll('.stage-status-select').forEach((sel) => {
    sel.addEventListener('change', () => {
      const sid = sel.getAttribute('data-stage-status');
      const stg = state.stages.find((s) => s.id === sid);
      if (stg) {
        stg.status = sel.value;
        commit();
      }
    });
  });

  document.getElementById('addJournalForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const proj = state.projects.find((p) => p.id === selectedProjectId);
    if (!proj) return;
    const fd = new FormData(e.currentTarget);
    const title = String(fd.get('title') || '').trim();
    const summary = String(fd.get('summary') || '').trim();
    if (!title || !summary) return;
    const doneRaw = String(fd.get('doneItems') || '');
    state.journals.unshift({
      id: 'jrn_' + Date.now(),
      projectId: proj.id,
      title,
      category: String(fd.get('category') || 'Development').trim(),
      summary,
      doneItems: doneRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      blockers: String(fd.get('blockers') || '').trim(),
      createdAt: new Date().toISOString()
    });
    recordActivity(state, { projectId: proj.id, action: 'Menulis Jurnal', detail: title });
    commit();
  });

  document.getElementById('addDocForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const proj = state.projects.find((p) => p.id === selectedProjectId);
    if (!proj) return;
    const fd = new FormData(e.currentTarget);
    const title = String(fd.get('title') || '').trim();
    if (!title) return;
    state.documents.unshift({
      id: 'doc_' + Date.now(),
      projectId: proj.id,
      title,
      category: String(fd.get('category') || 'Dokumen').trim(),
      createdAt: new Date().toISOString()
    });
    commit();
  });

  document.getElementById('editProjectForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const proj = state.projects.find((p) => p.id === selectedProjectId);
    if (!proj) return;
    const fd = new FormData(e.currentTarget);
    proj.name = String(fd.get('name') || proj.name).trim();
    proj.currentStage = String(fd.get('currentStage') || '').trim();
    proj.status = String(fd.get('status') || 'Active');
    proj.description = String(fd.get('description') || '').trim();
    proj.updatedAt = new Date().toISOString();
    recordActivity(state, { projectId: proj.id, action: 'Memperbarui Proyek', detail: proj.name });
    commit();
  });

  document.getElementById('deleteProjectBtn')?.addEventListener('click', () => {
    const pid = selectedProjectId;
    state.projects = state.projects.filter((p) => p.id !== pid);
    state.tasks = state.tasks.filter((t) => t.projectId !== pid);
    state.stages = state.stages.filter((s) => s.projectId !== pid);
    state.journals = state.journals.filter((j) => j.projectId !== pid);
    state.documents = state.documents.filter((d) => d.projectId !== pid);
    if (state.lastOpenedProjectId === pid) state.lastOpenedProjectId = null;
    selectedProjectId = state.projects[0]?.id || null;
    activeRoute = 'projects';
    commit();
  });

  document.getElementById('settingsForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    state.owner.name = String(fd.get('ownerName') || 'Project Owner').trim();
    state.owner.workspaceName = String(fd.get('workspaceName') || 'Project Studio').trim();
    state.owner.theme = String(fd.get('theme') || 'dark');
    state.owner.geminiModel = String(fd.get('geminiModel') || 'gemini-3.8-flash');
    state.owner.geminiApiKey = String(fd.get('geminiApiKey') || '').trim();
    commit();
  });

  document.getElementById('resetWorkspaceBtn')?.addEventListener('click', () => {
    if (confirm('Hapus seluruh data proyek dan pengaturan lokal?')) {
      state = createEmptyState();
      selectedProjectId = null;
      activeRoute = 'overview';
      commit();
    }
  });
}

updateThemeClass();
render();
