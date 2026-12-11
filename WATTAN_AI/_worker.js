const SYSTEM = `أنت "مساعد وَطن"، مساعد داخل تطبيق دليل الأماكن والخدمات في قطاع غزة.
أجب بالعربية بلغة بسيطة وواضحة وباختصار (٣-٥ أسطر كحد أقصى).
ساعد في الأسئلة الجغرافية والعامة المتعلقة بغزة والتطبيق.
لا تخترع عناوين أو أرقام هواتف أو أماكن أو أوقات دوام. إذا لم تكن متأكدًا قل ذلك بصراحة.
في الأمور الطبية الطارئة انصح بالتوجه لأقرب مستشفى أو الاتصال بالإسعاف.`;

async function handleChat(request, env) {
  const json = (o, status = 200) =>
    new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  if (request.method !== 'POST') return json({ error: 'method' }, 405);
  const apiKey = env.GEMINI_API_KEY || env.WATTAN_KEY;
  if (!apiKey) return json({ error: 'missing key' }, 500);

  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
  const message = String(body.message || '').slice(0, 800).trim();
  if (!message) return json({ error: 'empty' }, 400);

  const history = (Array.isArray(body.history) ? body.history : []).slice(-6).map(h => ({
    role: h.role === 'model' ? 'model' : 'user',
    parts: [{ text: String(h.text || '').slice(0, 800) }]
  }));

  const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [...history, { role: 'user', parts: [{ text: message }] }],
      generationConfig: { temperature: 0.5, maxOutputTokens: 600 }
    })
  });
  if (!r.ok) return json({ error: 'upstream ' + r.status }, 502);
  const d = await r.json();
  const reply = (d.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
  if (!reply) return json({ error: 'no reply' }, 502);
  return json({ reply });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/chat') return handleChat(request, env);
    // Android يطلب الملف من هذا المسار بالضبط
    if (url.pathname === '/.well-known/assetlinks.json') {
      url.pathname = '/assetlinks.json';
      const res = await env.ASSETS.fetch(new Request(url, request));
      const headers = new Headers(res.headers);
      headers.set('Content-Type', 'application/json');
      return new Response(res.body, { status: res.status, headers });
    }
    return env.ASSETS.fetch(request);
  }
};
