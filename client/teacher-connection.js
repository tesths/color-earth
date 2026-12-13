export function connectToTeacher(createPeer, room, id, onState, progress) {
  let channel;
  let retryDelay = 500;
  let timer;

  function schedule(action) {
    clearTimeout(timer);
    timer = setTimeout(action, retryDelay);
    retryDelay = Math.min(retryDelay * 2, 3000);
  }

  function start() {
    progress('正在连接课堂网络…');
    const peer = createPeer();
    let stopped = false;
    timer = setTimeout(restart, 8000);

    function restart() {
      if (stopped) return;
      stopped = true;
      channel = null;
      peer.destroy();
      progress('课堂连接中断 · 正在重试');
      schedule(start);
    }

    function dial() {
      if (stopped) return;
      clearTimeout(timer);
      timer = setTimeout(restart, 10000);
      progress('正在连接教师大屏…');
      const attempt = peer.connect(room, { metadata: { id }, reliable: true });
      if (!attempt) return restart();
      channel = attempt;
      const lost = () => { if (channel === attempt) restart(); };
      attempt.on('error', lost);
      attempt.on('close', lost);
      attempt.on('data', state => {
        if (channel !== attempt) return;
        clearTimeout(timer);
        retryDelay = 500;
        onState(state);
      });
    }

    peer.on('open', dial);
    peer.on('close', restart);
    peer.on('disconnected', () => { if (!channel?.open) restart(); });
    peer.on('error', error => {
      if (stopped) return;
      if (error.type !== 'peer-unavailable' || !peer.open || !channel) return restart();
      const previous = channel;
      channel = null;
      previous.close();
      progress('等待教师开启大屏…');
      schedule(dial);
    });
  }

  start();
  return message => {
    if (!channel?.open) throw new Error('等待连接');
    channel.send(message);
  };
}
