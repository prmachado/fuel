const pairScreen = document.getElementById('pair-screen');
const controlScreen = document.getElementById('control-screen');
const pairForm = document.getElementById('pair-form');
const pairError = document.getElementById('pair-error');
const videoForm = document.getElementById('video-form');
const controlMessage = document.getElementById('control-message');
const volumeSlider = document.getElementById('volume-slider');
const unpairBtn = document.getElementById('unpair-btn');

function showControls(paired) {
  pairScreen.hidden = paired;
  controlScreen.hidden = !paired;
}

async function api(path, body) {
  const res = await fetch(`/api/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Erro (${res.status})`);
  return data;
}

async function checkStatus() {
  try {
    const res = await fetch('/api/status');
    const data = await res.json();
    showControls(Boolean(data.paired));
  } catch (e) {
    showControls(false);
  }
}

pairForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  pairError.hidden = true;
  const code = document.getElementById('pair-code').value;
  const submitBtn = pairForm.querySelector('button');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Pareando...';
  try {
    await api('pair', { code });
    showControls(true);
  } catch (err) {
    pairError.textContent = err.message;
    pairError.hidden = false;
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Parear';
  }
});

document.querySelectorAll('.transport button').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const cmd = btn.dataset.cmd;
    try {
      await api(cmd);
      controlMessage.textContent = '';
    } catch (err) {
      controlMessage.textContent = err.message;
    }
  });
});

let volumeTimer = null;
volumeSlider.addEventListener('input', () => {
  clearTimeout(volumeTimer);
  volumeTimer = setTimeout(async () => {
    try {
      await api('volume', { volume: Number(volumeSlider.value) });
    } catch (err) {
      controlMessage.textContent = err.message;
    }
  }, 200);
});

videoForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitter = e.submitter;
  const action = submitter ? submitter.dataset.action : 'playnow';
  const url = document.getElementById('video-url').value;
  try {
    await api(action, { url });
    controlMessage.textContent =
      action === 'playnow' ? 'Tocando agora.' : 'Adicionado à fila.';
  } catch (err) {
    controlMessage.textContent = err.message;
  }
});

unpairBtn.addEventListener('click', () => {
  showControls(false);
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

checkStatus();
