const { pool } = require('../config/db');
const { AppError } = require('../middleware/errorHandler');
const { generateCompletion, parseJsonSafely } = require('./aiProvider');

const VALID_PRIORITIES = new Set(['LOW', 'MEDIUM', 'HIGH']);

function langName(lang) {
  return lang === 'fr' ? 'French' : 'English';
}

function normalizePriority(value) {
  const upper = String(value || '').trim().toUpperCase();
  return VALID_PRIORITIES.has(upper) ? upper : 'MEDIUM';
}

async function suggestTasksForProject({ projectId, count = 5, focus = '', lang = 'en' }) {
  const [projects] = await pool.execute(
    'SELECT id, title, description FROM projects WHERE id = ? LIMIT 1',
    [projectId]
  );

  if (projects.length === 0) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  const project = projects[0];
  const [existingTasks] = await pool.execute(
    'SELECT title, status FROM tasks WHERE project_id = ? ORDER BY id DESC LIMIT 40',
    [projectId]
  );

  const clampedCount = Math.min(Math.max(Number(count) || 5, 1), 10);
  const existingList = existingTasks.length
    ? existingTasks.map((t) => `- ${t.title} (${t.status})`).join('\n')
    : 'None yet.';

  const systemPrompt = `You are a senior technical project manager assisting inside a collaborative workspace app called El Warcha.
Always respond in ${langName(lang)}.
Return ONLY valid JSON matching this exact shape:
{
  "tasks": [
    {
      "title": "Short, action-oriented task title (max 80 chars)",
      "description": "Clear 2-3 sentence description with expected deliverable",
      "priority": "LOW" | "MEDIUM" | "HIGH",
      "estimated_days": 2
    }
  ]
}`;

  const userPrompt = `Project Title: ${project.title}
Project Description: ${project.description || 'No description provided.'}
${focus ? `Specific focus requested by user: ${focus}` : ''}

Existing tasks (DO NOT duplicate these):
${existingList}

Suggest ${clampedCount} concrete, well-scoped next tasks to move this project forward.`;

  const raw = await generateCompletion({ systemPrompt, userPrompt, expectJson: true });
  const parsed = parseJsonSafely(raw);

  if (!Array.isArray(parsed?.tasks)) {
    throw new AppError(
      'AI returned an unexpected task format.',
      502,
      'AI_INVALID_RESPONSE'
    );
  }

  return parsed.tasks
    .slice(0, clampedCount)
    .map((t) => ({
      title: String(t.title || '').trim().slice(0, 180),
      description: String(t.description || '').trim(),
      priority: normalizePriority(t.priority),
      estimated_days: Math.max(1, Math.min(90, Number(t.estimated_days) || 2)),
    }))
    .filter((t) => t.title.length > 0);
}

async function rewriteDescription({
  targetType = 'task',
  mode = 'rewrite',
  title = '',
  description = '',
  context = '',
  lang = 'en',
}) {
  if (!title.trim() && !description.trim()) {
    throw new AppError(
      'Provide at least a title or draft description.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const modeInstructions = {
    generate: 'Write a clear, structured description from scratch based on the title and context.',
    rewrite: 'Improve clarity, grammar, and professionalism while keeping the original intent.',
    expand: 'Expand with concrete scope, deliverables, and edge cases to watch for.',
    shorten: 'Make it concise and scannable (2-3 crisp sentences max).',
  };

  const systemPrompt = `You write clean, practical descriptions for a collaborative project management platform called El Warcha.
Always respond in ${langName(lang)}.
Return ONLY the final description text—no quotes, no markdown headings, no preamble.`;

  const userPrompt = `Item Type: ${targetType}
Action: ${modeInstructions[mode] || modeInstructions.rewrite}
Title: ${title.trim() || '(untitled)'}
${context ? `Parent Project Context: ${context}` : ''}
Current Draft:
${description.trim() || '(empty)'}`;

  const text = await generateCompletion({ systemPrompt, userPrompt, expectJson: false });
  return { text };
}

async function breakdownTask({ title, description = '', projectContext = '', lang = 'en' }) {
  if (!title || !title.trim()) {
    throw new AppError('Task title is required.', 400, 'VALIDATION_ERROR');
  }

  const systemPrompt = `You break software and team tasks into actionable checklists and clear deliverable acceptance criteria.
Always respond in ${langName(lang)}.
Return ONLY valid JSON:
{
  "checklist": ["Step 1...", "Step 2..."],
  "acceptance_criteria": ["Criterion 1...", "Criterion 2..."]
}`;

  const userPrompt = `Task Title: ${title.trim()}
Task Description: ${description.trim() || 'None'}
${projectContext ? `Project Context: ${projectContext}` : ''}

Produce 4-6 concise checklist steps and 2-4 verifiable acceptance criteria.`;

  const raw = await generateCompletion({ systemPrompt, userPrompt, expectJson: true });
  const parsed = parseJsonSafely(raw);

  return {
    checklist: Array.isArray(parsed?.checklist)
      ? parsed.checklist.map((item) => String(item).trim()).filter(Boolean)
      : [],
    acceptance_criteria: Array.isArray(parsed?.acceptance_criteria)
      ? parsed.acceptance_criteria.map((item) => String(item).trim()).filter(Boolean)
      : [],
  };
}

async function draftReviewFeedback({
  taskTitle,
  submissionNotes = '',
  decision = 'REJECTED',
  leaderNotes = '',
  lang = 'en',
}) {
  if (!taskTitle || !taskTitle.trim()) {
    throw new AppError('Task title is required.', 400, 'VALIDATION_ERROR');
  }

  const normalizedDecision =
    decision === 'ACCEPTED'
      ? 'ACCEPTED (approve submitted work with positive, specific confirmation)'
      : 'REJECTED (request revisions constructively, explaining clearly what needs fixing)';

  const systemPrompt = `You help project leaders write clear, respectful, actionable task submission review feedback.
Always respond in ${langName(lang)}.
Return ONLY the review comment text—no quotes or preamble.`;

  const userPrompt = `Task: ${taskTitle.trim()}
Decision: ${normalizedDecision}
Member Submission Notes: ${submissionNotes.trim() || 'None'}
Leader's Rough Notes: ${leaderNotes.trim() || 'None'}

Write a concise, constructive review comment (2-4 sentences).`;

  const text = await generateCompletion({ systemPrompt, userPrompt, expectJson: false });
  return { text };
}

module.exports = {
  suggestTasksForProject,
  rewriteDescription,
  breakdownTask,
  draftReviewFeedback,
};
