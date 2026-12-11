export default {
  async fetch(request, env) {
    const url = new URL(request.url);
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
