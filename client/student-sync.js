import { joinClassroom } from 'classroom-transport';

export function connectStudent(id, painted, status, refresh) {
  if (!id) return () => {};
  let round;
  let timer;
  let pending;
  status.textContent = '正在连接教师大屏…';
  const send = joinClassroom(id, state => {
    const row = state.students.find(student => student.id === id);
    if (!row) return;
    const reset = round !== undefined && round !== state.round;
    round = state.round;
    if (!reset && pending && !matches(row.colors)) {
      if (!timer) schedule();
      return;
    }
    clearTimeout(timer);
    timer = pending = undefined;
    if (reset || !matches(row.colors)) {
      painted.clear();
      for (const [key, value] of Object.entries(row.colors)) painted.set(key, value);
      refresh();
    }
    status.textContent = reset ? '老师已清空全班作品' : '已同步到教师大屏';
  }, message => { status.textContent = message || '等待连接教师大屏…'; });

  function matches(colors) {
    return painted.size === Object.keys(colors).length && [...painted].every(([key, value]) => colors[key] === value);
  }

  async function flush() {
    timer = undefined;
    if (!round || !pending) return;
    const current = pending;
    try {
      await send({ round, colors: current });
    } catch {
      if (current === pending) status.textContent = '连接中断 · 正在重试';
    }
    if (current === pending) timer = setTimeout(flush, 3000);
  }

  function schedule() {
    pending = Object.fromEntries(painted);
    clearTimeout(timer);
    timer = setTimeout(flush, 300);
    if (round) status.textContent = '同步中…';
  }
  return schedule;
}
