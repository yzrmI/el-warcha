const userClients = new Map(); // userId -> Set<res>
const projectClients = new Map(); // projectId -> Set<res>

function addToMap(map, key, res) {
  const k = String(key);
  if (!map.has(k)) map.set(k, new Set());
  map.get(k).add(res);
}

function removeFromMap(map, key, res) {
  const k = String(key);
  const set = map.get(k);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) map.delete(k);
}

function writeEvent(res, event, data) {
  try {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  } catch {
    // Connection already closed
  }
}

function subscribe(req, res, userId, projectId = null) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  addToMap(userClients, userId, res);
  if (projectId) {
    addToMap(projectClients, projectId, res);
  }

  writeEvent(res, 'connected', { ok: true });

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    removeFromMap(userClients, userId, res);
    if (projectId) {
      removeFromMap(projectClients, projectId, res);
    }
  });
}

function sendToUser(userId, event, data) {
  const clients = userClients.get(String(userId));
  if (!clients) return;
  for (const res of clients) {
    writeEvent(res, event, data);
  }
}

function broadcastToProject(projectId, event, data) {
  const clients = projectClients.get(String(projectId));
  if (!clients) return;
  for (const res of clients) {
    writeEvent(res, event, data);
  }
}

module.exports = {
  subscribe,
  sendToUser,
  broadcastToProject,
};
