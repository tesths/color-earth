import { Peer, util } from 'peerjs';
import { ClassroomStore } from '../lib/classroom-store.js';
import { connectToTeacher } from './teacher-connection.js';

const room = `earth-${location.hostname.replace(/[^a-z0-9]+/g, '-')}`;
const options = { config: { iceServers: [
  { urls: 'stun:stun.cloudflare.com:3478' },
  ...util.defaultConfig.iceServers,
] } };

export function hostClassroom(onState, offline) {
  const store = new ClassroomStore();
  const clients = new Set();
  let roomOccupied = false;
  function broadcast() {
    const state = store.snapshot();
    onState(state);
    if (roomOccupied) offline('unavailable-id');
    for (const client of clients) if (client.open) client.send(state);
  }
  function start() {
    const peer = new Peer(room, options);
    peer.on('open', () => {
      roomOccupied = false;
      broadcast();
    });
    // PeerJS reports a taken ID before emitting disconnected and close.
    peer.on('error', error => {
      if (error.type === 'unavailable-id') {
        roomOccupied = true;
        offline(error.type);
      }
    });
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
      if (!roomOccupied) offline();
      if (!peer.destroyed) setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 2000);
    });
    peer.on('close', () => {
      if (!roomOccupied) offline();
      setTimeout(start, 3000);
    });
  }
  start();
  return () => {
    store.clear();
    broadcast();
  };
}

export function joinClassroom(id, onState, progress) {
  return connectToTeacher(() => new Peer(crypto.randomUUID(), options), room, id, onState, progress);
}
