import apiClient from './client';

const AI_REQUEST_CONFIG = { timeout: 45000 };

export const aiApi = {
  suggestTasks: (projectId, { count = 5, focus = '', lang = 'en' }) =>
    apiClient
      .post(
        `/ai/projects/${projectId}/suggest-tasks`,
        { count, focus, lang },
        AI_REQUEST_CONFIG
      )
      .then((r) => r.data),

  rewriteDescription: (payload) =>
    apiClient.post('/ai/rewrite', payload, AI_REQUEST_CONFIG).then((r) => r.data),

  breakdownTask: (payload) =>
    apiClient
      .post('/ai/tasks/breakdown', payload, AI_REQUEST_CONFIG)
      .then((r) => r.data),

  draftReviewFeedback: (payload) =>
    apiClient
      .post('/ai/submissions/draft-review', payload, AI_REQUEST_CONFIG)
      .then((r) => r.data),
};
