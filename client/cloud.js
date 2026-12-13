import { Peer, util } from 'peerjs';
import { ClassroomStore } from '../lib/classroom-store.js';

const room = `earth-${location.hostname.replace(/[^a-z0-9]+/g, '-')}`;
const options = { config: { iceServers: [
  { urls: 'stun:stun.cloudflare.com:3478' },
  ...util.defaultConfig.iceServers,
] } };

export function hostClassroom(onState, offline) {
  const store = new ClassroomStore();
  const clients = new Set();
  function broadcast() {
    const state = store.snapshot();
    onState(state);
    for (const client of clients) if (client.open) client.send(state);
  }
  function start() {
    const peer = new Peer(room, options);
    peer.on('open', broadcast);
    peer.on('connection', client => {
      const id = client.metadata?.id;
      client.on('open', () => {
        clients.add(client);
        client.send(store.snapshot());
      });
      client.on('close', () => clients.delete(client));
      client.on('data', message => {
        const result = store.save(id, message?.colors, message?.round);
        if (result.entry) broadcast();
        else client.send(store.snapshot());
      });
    });
    peer.on('disconnected', () => {
      offline();
      if (!peer.destroyed) setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 2000);
    });
    peer.on('close', () => {
      offline();
      setTimeout(start, 3000);
    });
  }
  start();
  return () => {
    store.clear();
    broadcast();
  };
}

export function joinClassroom(id, onState, offline) {
  let channel;
  function connect() {
    const peer = new Peer(crypto.randomUUID(), options);
    let stopped = false;
    const timeout = setTimeout(retry, 12000);
    function retry() {
      if (stopped) return;
      stopped = true;
      clearTimeout(timeout);
      channel = null;
      peer.destroy();
      offline();
      setTimeout(connect, 3000);
    }
    peer.on('error', retry);
    peer.on('close', retry);
    peer.on('open', () => {
      channel = peer.connect(room, { metadata: { id }, reliable: true });
      channel.on('error', retry);
      channel.on('close', retry);
      channel.on('data', state => {
        clearTimeout(timeout);
        if (!stopped) onState(state);
      });
    });
  }
  connect();
  return message => {
    if (!channel?.open) throw new Error('等待连接');
    channel.send(message);
  };
}
