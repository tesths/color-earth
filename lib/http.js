import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { STUDENT_COUNT } from '../shared/catalog.js';
const dist = path.resolve('dist');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };

export function json(response, status, data, headers = {}) {
  const body = JSON.stringify(data);
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(body), ...headers });
  response.end(body);
}

async function readJson(request) {
  let raw = '';
  for await (const chunk of request) {
    raw += chunk;
    if (Buffer.byteLength(raw) > 32 * 1024) throw Object.assign(new Error('请求体过大'), { status: 413 });
  }
  try { return JSON.parse(raw); } catch { throw Object.assign(new Error('JSON 格式错误'), { status: 400 }); }
}

async function serveFile(response, pathname) {
  const aliases = { '/': '/index.html', '/teacher': '/teacher.html', '/teacher/': '/teacher.html' };
  const filename = path.resolve(dist, `.${aliases[pathname] ?? pathname}`);
  if (!filename.startsWith(`${dist}${path.sep}`)) return json(response, 403, { error: 'forbidden' });
  try {
    const info = await stat(filename);
    response.writeHead(200, { 'content-type': mime[path.extname(filename)] ?? 'application/octet-stream', 'content-length': info.size, 'cache-control': 'no-cache' });
    createReadStream(filename).pipe(response);
  } catch {
    json(response, 404, { error: 'not found' });
  }
}

export function createHandler({ store, teacherPassword, localServer = false, clients, sendState }) {
  const teacherAuth = 'Basic ' + Buffer.from('admin:' + teacherPassword).toString('base64');
  return async (request, response, pathname = new URL(request.url, 'http://localhost').pathname) => {
    try {
      const teacherOnly = ['/teacher', '/teacher/', '/teacher.html', '/teacher.js', '/api/classroom/clear'].includes(pathname);
      const local = localServer && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress) && !request.headers['x-forwarded-for'];
      if (teacherOnly && !local && request.headers.authorization !== teacherAuth) {
        return json(response, 401, { error: '仅教师可访问' }, { 'www-authenticate': 'Basic realm="Teacher", charset="UTF-8"' });
      }
      if (pathname === '/teacher/') {
        response.writeHead(302, { location: '/teacher' });
        return response.end();
      }
      if (!localServer) return serveFile(response, pathname);
      if (pathname === '/healthz' && request.method === 'GET') return json(response, 200, { ok: true, store: 'memory', students: STUDENT_COUNT });
      if (pathname === '/api/state' && request.method === 'GET') {
        const state = await store.snapshot();
        const etag = `"${state.round}-${state.students.map(row => row.revision).join('-')}"`;
        if (request.headers['if-none-match'] === etag) {
          response.writeHead(304, { etag, 'cache-control': 'no-cache' });
          return response.end();
        }
        return json(response, 200, { ...state, serverTime: Date.now() }, { etag });
      }
      if (clients && pathname === '/api/events' && request.method === 'GET') {
        response.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache', connection: 'keep-alive' });
        clients.add(response);
        response.write(`event: state\ndata: ${JSON.stringify({ ...store.snapshot(), serverTime: Date.now() })}\n\n`);
        response.on('close', () => clients.delete(response));
        return;
      }
      const studentPath = pathname.match(/^\/api\/students\/(\d+)$/);
      if (studentPath && request.method === 'POST') {
        const id = Number(studentPath[1]);
        if (id < 1 || id > STUDENT_COUNT) return json(response, 404, { error: `学生编号必须为 1 到 ${STUDENT_COUNT}` });
        const body = await readJson(request);
        const result = store.save(id, body?.colors, body?.round);
        if (result.stale) return json(response, 409, store.snapshot());
        if (result.error) return json(response, 400, { error: result.error });
        sendState?.();
        return json(response, 200, result.entry);
      }
      if (pathname === '/api/classroom/clear' && request.method === 'POST') {
        const cleared = await store.clear();
        sendState?.();
        return json(response, 200, cleared);
      }
      if (pathname.startsWith('/api/')) return json(response, 405, { error: 'method not allowed' });
      if (!['/', '/index.html', '/style.css', '/teacher', '/teacher.html', '/teacher.js', '/assets/nunito.woff2'].includes(pathname)) return json(response, 404, { error: 'not found' });
      return serveFile(response, pathname);
    } catch (error) {
      return json(response, error.status || 500, { error: error.status ? error.message : '服务器错误' });
    }
  };
}
