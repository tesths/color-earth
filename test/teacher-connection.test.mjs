import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { connectToTeacher } from '../client/teacher-connection.js';

class FakePeer extends EventEmitter {
  open = true;
  attempts = [];

  connect(room, options) {
    assert.equal(room, 'classroom');
    assert.deepEqual(options, { metadata: { id: 1 }, reliable: true });
    const channel = new EventEmitter();
    channel.close = () => channel.emit('close');
    this.attempts.push(channel);
    return channel;
  }

  destroy() {
    this.open = false;
    this.emit('close');
  }
}

function setup(context) {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const peers = [];
  const states = [];
  const messages = [];
  const send = connectToTeacher(() => {
    const peer = new FakePeer();
    peers.push(peer);
    return peer;
  }, 'classroom', 1, state => states.push(state), message => messages.push(message));
  return { peers, states, messages, send };
}

test('teacher coming online retries on the same signaling connection', context => {
  const { peers, states, messages, send } = setup(context);
  const [peer] = peers;
  peer.emit('open');
  peer.emit('error', { type: 'peer-unavailable' });
  assert.equal(messages.at(-1), '等待教师开启大屏…');
  assert.throws(() => send({}), /等待连接/);
  context.mock.timers.tick(500);
  assert.equal(peers.length, 1);
  assert.equal(peer.attempts.length, 2);
  peer.attempts[0].emit('data', { round: 'stale' });
  const channel = peer.attempts[1];
  channel.open = true;
  channel.send = context.mock.fn();
  channel.emit('data', { round: 'current' });
  assert.deepEqual(states, [{ round: 'current' }]);
  send({ round: 'current' });
  assert.equal(channel.send.mock.callCount(), 1);
  context.mock.timers.tick(10000);
  assert.equal(peers.length, 1);
  channel.close();
  context.mock.timers.tick(500);
  assert.equal(peers.length, 2);
});

test('a signaling timeout retries without waiting a fixed three seconds', context => {
  const { peers, messages } = setup(context);
  context.mock.timers.tick(8000);
  assert.equal(peers[0].open, false);
  assert.match(messages.at(-1), /重试/);
  context.mock.timers.tick(500);
  assert.equal(peers.length, 2);
});
