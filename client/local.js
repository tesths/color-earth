function subscribe(onState, offline) {
  const events = new EventSource('/api/events');
  events.addEventListener('state', event => onState(JSON.parse(event.data)));
  events.onerror = () => offline();
}

export function hostClassroom(onState, offline) {
  subscribe(onState, offline);
  return async () => {
    const response = await fetch('/api/classroom/clear', { method: 'POST' });
    if (!response.ok) throw new Error('清空失败');
  };
}

export function joinClassroom(id, onState, offline) {
  subscribe(onState, offline);
  return async message => {
    const response = await fetch(`/api/students/${id}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(message),
    });
    if (!response.ok && response.status !== 409) throw new Error('同步失败');
  };
}
