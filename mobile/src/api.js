export class ApiError extends Error {
  constructor(message, status, payload = null) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function checkHealth(baseUrl) {
  const resp = await fetchWithTimeout(`${baseUrl}/api/health`, {}, 45000);
  if (!resp.ok) {
    throw new ApiError('Backend health check failed', resp.status);
  }
  return resp.json();
}

export async function sendAssistantTurn(baseUrl, sessionId, message) {
  const resp = await fetchWithTimeout(
    `${baseUrl}/api/assistant/turn`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId, message }),
    },
    35000
  );
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new ApiError(
      data?.message || data?.detail || 'Assistant request failed. Please retry.',
      resp.status,
      data
    );
  }
  return data;
}

export function transcribeAudio(baseUrl, fileUri) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append('audio', {
      uri: fileUri,
      name: 'voice_input.m4a',
      type: 'audio/mp4',
    });

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${baseUrl}/api/transcribe`);
    xhr.timeout = 20000;

    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
      } else {
        reject(
          new ApiError(
            data?.detail || 'Voice transcription failed. You can edit or type your request below.',
            xhr.status,
            data
          )
        );
      }
    };

    xhr.onerror = () => {
      reject(
        new ApiError(
          'Network error uploading audio. Check your Backend URL or type your request below.',
          0
        )
      );
    };

    xhr.ontimeout = () => {
      reject(
        new ApiError(
          'Voice transcription timed out. Please retry or type your request below.',
          408
        )
      );
    };

    xhr.send(form);
  });
}

export async function confirmProposal(baseUrl, proposalId, idempotencyKey) {
  const resp = await fetchWithTimeout(
    `${baseUrl}/api/proposals/${proposalId}/confirm`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotency_key: idempotencyKey }),
    },
    15000
  );
  const data = await resp.json().catch(() => ({}));
  if (resp.status === 409 && data?.code === 'STALE_PROPOSAL') {
    return { ok: false, stale: true, data };
  }
  if (!resp.ok) {
    throw new ApiError(
      data?.detail?.message || data?.message || 'Could not confirm proposal.',
      resp.status,
      data
    );
  }
  return { ok: true, data };
}

export async function cancelProposal(baseUrl, proposalId) {
  const resp = await fetchWithTimeout(
    `${baseUrl}/api/proposals/${proposalId}/cancel`,
    { method: 'POST' },
    10000
  );
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new ApiError(data?.detail?.message || 'Could not cancel proposal.', resp.status, data);
  }
  return data;
}

export async function fetchOrders(baseUrl) {
  const resp = await fetchWithTimeout(`${baseUrl}/api/orders`, {}, 10000);
  if (!resp.ok) {
    throw new ApiError('Failed to load order history.', resp.status);
  }
  return resp.json();
}

export async function fetchProposals(baseUrl) {
  const resp = await fetchWithTimeout(`${baseUrl}/api/proposals?limit=50`, {}, 15000);
  if (!resp.ok) {
    throw new ApiError('Failed to load proposals.', resp.status);
  }
  return resp.json();
}

export async function fetchRuns(baseUrl) {
  const resp = await fetchWithTimeout(`${baseUrl}/api/runs?limit=50`, {}, 15000);
  if (!resp.ok) {
    throw new ApiError('Failed to load activity traces.', resp.status);
  }
  return resp.json();
}
