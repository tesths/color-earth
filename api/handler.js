import { createHandler, json } from '../lib/http.js';

export default function teacher(request, response) {
  const teacherPassword = process.env.TEACHER_PASSWORD;
  if (!teacherPassword) return json(response, 503, { error: '尚未配置教师密码' });
  const route = new URL(request.url, 'http://localhost').searchParams.get('route');
  if (!['teacher', 'teacher.html', 'teacher.js'].includes(route)) return json(response, 404, {});
  return createHandler({ teacherPassword })(request, response, `/${route}`);
}
