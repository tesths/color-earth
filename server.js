import http from 'node:http';
import { randomBytes } from 'node:crypto';
import os from 'node:os';
import { ClassroomStore } from './lib/classroom-store.js';
import { createHandler } from './lib/http.js';

const store = new ClassroomStore();
const clients = new Set();
const teacherPassword = process.env.TEACHER_PASSWORD || randomBytes(6).toString('hex');
function sendState() {
  const payload = JSON.stringify({ ...store.snapshot(), serverTime: Date.now() });
  for (const client of clients) {
    if (client.destroyed || client.writableEnded) clients.delete(client);
    else client.write(`event: state\ndata: ${payload}\n\n`);
  }
}

const server = http.createServer(createHandler({ store, teacherPassword, localServer: true, clients, sendState }));

const port = Number(process.env.PORT || 5173);
const host = process.env.HOST || '0.0.0.0';
server.listen(port, host, () => {
  const addresses = Object.values(os.networkInterfaces()).flat().filter(address => address?.family === 'IPv4' && !address.internal);
  console.log(`课堂服务已启动，端口 ${port}，教师端路径 /teacher`);
  console.log('局域网教师账号 teacher', process.env.TEACHER_PASSWORD ? '使用已设置的 TEACHER_PASSWORD' : `本次密码 ${teacherPassword}`);
  for (const address of addresses) console.log(`局域网地址：http://${address.address}:${port}`);
});
