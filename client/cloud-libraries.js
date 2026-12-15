const cdn = 'https://s4.zstatic.net/ajax/libs/';
const three = `${cdn}three.js/0.187.0/three.module.min.js`;
const peer = `${cdn}peerjs/1.5.5/peerjs.min.js`;

async function load(url, backup) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(reject, 4000);
  });
  try {
    return await Promise.race([import(url), timeout]);
  } catch {
    return import(backup);
  } finally {
    clearTimeout(timer);
  }
}

const [THREE] = await Promise.all([
  load(three, '/assets/three-0.187.0.js'),
  load(peer, '/assets/peerjs-1.5.5.js'),
]);
// The bundled app resolves only these two external dependencies.
function require(name) {
  if (name === 'three') return THREE;
  if (name === 'peerjs') return window.peerjs;
  throw new Error(`Unknown library: ${name}`);
}
