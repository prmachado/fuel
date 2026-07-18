'use strict';

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { Bonjour } = require('bonjour-service');

const LOUNGE_BASE = 'https://www.youtube.com/api/lounge';

// Sessao unica em memoria: este app foi feito pra uso pessoal (um usuario,
// um controle remoto por vez), entao nao ha necessidade de multi-tenancy.
const session = {
  screenId: null,
  loungeToken: null,
  deviceId: crypto.randomUUID(),
  sid: null,
  gsessionid: null,
  rid: 1,
  ofs: 0,
};

function isPaired() {
  return Boolean(session.sid && session.gsessionid && session.loungeToken);
}

async function pairWithCode(code) {
  const url = `${LOUNGE_BASE}/pairing/get_screen?pairing_code=${encodeURIComponent(code)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Codigo invalido ou expirado (HTTP ${res.status})`);
  }
  const data = await res.json();
  const screen = data && data.screen;
  if (!screen || !screen.loungeToken) {
    throw new Error('Resposta inesperada do YouTube ao parear');
  }
  session.screenId = screen.screenId;
  session.loungeToken = screen.loungeToken;
}

// Faz o "bind" inicial pra abrir uma sessao de controle e extrair o SID e o
// gsessionid, que sao exigidos em todo comando subsequente. O corpo da
// resposta usa o formato "bind channel" do Google: blocos
// "<tamanho>\n<json>" concatenados.
function parseBindChunks(text) {
  const events = [];
  let i = 0;
  while (i < text.length) {
    let j = i;
    while (j < text.length && text[j] !== '\n') j++;
    const lenStr = text.slice(i, j).trim();
    const len = parseInt(lenStr, 10);
    if (!Number.isFinite(len) || len <= 0) break;
    const start = j + 1;
    const chunk = text.slice(start, start + len);
    try {
      const arr = JSON.parse(chunk);
      for (const item of arr) events.push(item);
    } catch (e) {
      break;
    }
    i = start + len;
  }
  return events;
}

function extractSessionIds(rawText, events) {
  let sid = null;
  let gsessionid = null;
  for (const [, payload] of events) {
    if (!Array.isArray(payload)) continue;
    if (payload[0] === 'c' && typeof payload[1] === 'string') sid = payload[1];
    if (payload[0] === 'S' && typeof payload[1] === 'string') gsessionid = payload[1];
  }
  // Fallback defensivo: o formato acima e' reverse-engineered e pode variar
  // entre versoes da API, entao tambem tentamos casar por regex no texto cru.
  if (!sid) {
    const m = rawText.match(/"c"\s*,\s*"([^"]+)"/);
    if (m) sid = m[1];
  }
  if (!gsessionid) {
    const m = rawText.match(/"S"\s*,\s*"([^"]+)"/);
    if (m) gsessionid = m[1];
  }
  return { sid, gsessionid };
}

async function connect() {
  if (!session.loungeToken) throw new Error('Ainda nao pareado com a TV');

  const body = new URLSearchParams({
    app: 'youtube-desktop',
    'mdx-version': '3',
    name: 'Sonora',
    id: session.deviceId,
    device: 'REMOTE_CONTROL',
    capabilities: '',
    theme: 'cl',
    loungeIdToken: session.loungeToken,
  });

  const url = `${LOUNGE_BASE}/bc/bind?RID=1&VER=8&CVER=1&auth_failure_option=send_error`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Falha ao conectar na TV (HTTP ${res.status})`);
  }
  const events = parseBindChunks(text);
  const { sid, gsessionid } = extractSessionIds(text, events);
  if (!sid || !gsessionid) {
    throw new Error('Nao foi possivel estabelecer sessao com a TV (resposta inesperada)');
  }
  session.sid = sid;
  session.gsessionid = gsessionid;
  session.rid = 2;
  session.ofs = 0;
}

async function sendCommand(command, params = {}) {
  if (!isPaired()) {
    throw new Error('not-paired');
  }

  const doSend = async () => {
    const form = new URLSearchParams();
    form.set('count', '1');
    form.set('ofs', String(session.ofs));
    form.set('req0__sc', command);
    for (const [key, value] of Object.entries(params)) {
      form.set(`req0_${key}`, String(value));
    }
    const url = `${LOUNGE_BASE}/bc/bind?RID=${session.rid}&SID=${encodeURIComponent(session.sid)}&VER=8&CVER=1&gsessionid=${encodeURIComponent(session.gsessionid)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-YouTube-LoungeId-Token': session.loungeToken,
      },
      body: form.toString(),
    });
    session.rid += 1;
    session.ofs += 1;
    return res;
  };

  let res = await doSend();
  if (res.status === 400 || res.status === 401 || res.status === 404) {
    // Sessao provavelmente expirou: reconecta e tenta mais uma vez.
    await connect();
    res = await doSend();
  }
  if (!res.ok) {
    throw new Error(`Comando "${command}" falhou (HTTP ${res.status})`);
  }
}

function extractVideoId(input) {
  if (!input) return null;
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.slice(1);
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (u.searchParams.has('v')) {
      const id = u.searchParams.get('v');
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (u.pathname.startsWith('/shorts/')) {
      const id = u.pathname.split('/')[2];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
  } catch (e) {
    // nao era uma URL valida
  }
  return null;
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/status', (req, res) => {
  res.json({ paired: isPaired() });
});

app.post('/api/pair', async (req, res) => {
  const code = (req.body && req.body.code || '').toString().replace(/\s+/g, '');
  if (!code) return res.status(400).json({ error: 'Informe o codigo mostrado na TV' });
  try {
    await pairWithCode(code);
    await connect();
    res.json({ paired: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

function commandRoute(name, command, buildParams) {
  app.post(`/api/${name}`, async (req, res) => {
    try {
      const params = buildParams ? buildParams(req.body || {}) : {};
      if (params === null) {
        return res.status(400).json({ error: 'Link ou ID de video invalido' });
      }
      await sendCommand(command, params);
      res.json({ ok: true });
    } catch (err) {
      if (err.message === 'not-paired') {
        return res.status(409).json({ error: 'Ainda nao pareado com a TV' });
      }
      res.status(500).json({ error: err.message });
    }
  });
}

commandRoute('play', 'play');
commandRoute('pause', 'pause');
commandRoute('next', 'next');
commandRoute('previous', 'previous');

commandRoute('volume', 'setVolume', (body) => {
  const volume = Number(body.volume);
  if (!Number.isFinite(volume) || volume < 0 || volume > 100) return null;
  return { volume: Math.round(volume) };
});

commandRoute('playnow', 'setVideo', (body) => {
  const videoId = extractVideoId(body.url);
  if (!videoId) return null;
  return { videoId, currentTime: 0 };
});

commandRoute('queue', 'addVideo', (body) => {
  const videoId = extractVideoId(body.url);
  if (!videoId) return null;
  return { videoId };
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Sonora rodando em http://localhost:${PORT}`);
  console.log('Abra esse endereco no navegador do celular (mesma rede) pra controlar a TV.');
});

// Anuncia o servidor via mDNS (_sonora._tcp.local) pra o app Android achar
// o IP sozinho na rede, sem precisar digitar na mao.
const bonjour = new Bonjour();
bonjour.publish({ name: 'Sonora', type: 'sonora', port: Number(PORT) });

process.on('SIGINT', () => {
  bonjour.unpublishAll(() => {
    bonjour.destroy();
    process.exit(0);
  });
});
