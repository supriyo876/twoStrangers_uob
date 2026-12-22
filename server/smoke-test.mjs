/**
 * Smoke test for the UOB Strangers socket API.
 * Run from this folder:  npm run test:smoke
 * (the server must already be running on :3001)
 */
import { io } from 'socket.io-client';

const URL = 'http://127.0.0.1:3001';
const results = [];
const check = (name, pass, extra = '') => {
  results.push({ name, pass, extra });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
};

const connect = () =>
  new Promise((resolve) => {
    const s = io(URL, { transports: ['websocket'], forceNew: true });
    s.on('connect', () => resolve(s));
  });

const ack = (socket, event, payload = {}) =>
  new Promise((resolve) => socket.emit(event, payload, (r) => resolve(r)));

const waitFor = (socket, event, ms = 3000) =>
  new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const a = await connect();
const b = await connect();
const c = await connect();

/* 1. university gate */
const wrong = await ack(a, 'university:verify', { name: 'Dhaka University' });
check('wrong university is rejected', wrong.ok === false, wrong.error);

const blank = await ack(a, 'university:verify', { name: 12 });
check('non-string university is rejected', blank.ok === false);

const right = await ack(a, 'university:verify', { name: '  University of Brahmanbaria ' });
check('correct university accepted', right.ok === true, right.strangerId);
check('anonymous identity looks like "Stranger N"', /^Stranger \d+/.test(right.strangerId || ''));

const bVer = await ack(b, 'university:verify', { name: 'uob' });
const cVer = await ack(c, 'university:verify', { name: 'U.O.B.' });
check('commonly typed aliases accepted', bVer.ok && cVer.ok, `${bVer.strangerId} / ${cVer.strangerId}`);

/* 2. pre-match messaging is refused */
const early = await ack(a, 'chat:send', { text: 'hello' });
check('cannot send before matching', early.ok === false, early.error);

/* 3. matching */
const aMatch = waitFor(a, 'match:found');
const bMatch = waitFor(b, 'match:found');
const aQueue = await ack(a, 'queue:find');
const bQueue = await ack(b, 'queue:find');
const [am, bm] = await Promise.all([aMatch, bMatch]);
check('both users matched', Boolean(am && bm));
check('partner ids are correct and unique', am?.strangerId === bVer.strangerId && bm?.strangerId === right.strangerId);
check('finder got ok ack', aQueue.ok && bQueue.ok);

/* 4. messaging */
const bGets = waitFor(b, 'chat:message');
const sent = await ack(a, 'chat:send', { text: '  hello   stranger  ' });
const received = await bGets;
check('message delivered', received?.text === 'hello stranger', received?.text);
check('sender identity attached', received?.from === right.strangerId);
check('message has timestamp', typeof received?.ts === 'number');

/* sender also receives its own message (single source of truth for the UI) */
await sleep(500); // respect the per-socket cooldown
const aEcho = await new Promise((resolve) => {
  a.once('chat:message', resolve);
  a.emit('chat:send', { text: 'echo' }, () => {});
  setTimeout(() => resolve(null), 2000);
});
check('sender receives echo of own message', aEcho?.text === 'echo');

/* 5. outsider cannot read the room */
let leaked = false;
c.on('chat:message', () => {
  leaked = true;
});
await ack(a, 'chat:send', { text: 'private message' });
await sleep(200);
check('third user does not receive the room traffic', leaked === false);

/* 6. empty + oversized messages */
await sleep(500);
const emptyMsg = await ack(a, 'chat:send', { text: '    ' });
check('empty message rejected', emptyMsg.ok === false);
await sleep(500);
const longMsg = await ack(a, 'chat:send', { text: 'x'.repeat(2000) });
const longDelivered = await waitFor(b, 'chat:message', 1200);
check('long message is truncated to 500 chars', longMsg.ok && longDelivered.text.length === 500);

/* 7. typing indicator */
const typing = await new Promise((resolve) => {
  b.once('chat:typing', resolve);
  a.emit('chat:typing', { isTyping: true });
  setTimeout(() => resolve(null), 2000);
});
check('typing indicator relayed', typing?.isTyping === true && typing?.from === right.strangerId);

/* 8. spam protection */
let limited = 0;
for (let i = 0; i < 10; i += 1) {
  // eslint-disable-next-line no-await-in-loop
  const r = await ack(a, 'chat:send', { text: `spam ${i}` });
  if (r && r.code === 'rate-limit') limited += 1;
}
check('spam protection triggers', limited > 0, `${limited} blocked`);

/* 9. skip -> both sides notified, partner not auto-requeued */
const bLeft = waitFor(b, 'chat:partner-left');
const aEnded = waitFor(a, 'chat:ended');
const skipAck = await ack(a, 'chat:skip');
const [bl, ae] = await Promise.all([bLeft, aEnded]);
check('skip acknowledged', skipAck.ok === true);
check('partner told the chat was skipped', bl?.reason === 'skipped', bl?.message);
check('skipping user told the chat ended', ae?.reason === 'skipped');

const afterSkip = await ack(a, 'chat:send', { text: 'still here?' });
check('cannot message after leaving', afterSkip.ok === false);

/* 10. re-match and block */
const aM2 = waitFor(a, 'match:found');
const cM2 = waitFor(c, 'match:found');
await ack(a, 'queue:find');
await ack(c, 'queue:find');
const [am2] = await Promise.all([aM2, cM2]);
check('matched again after skip', Boolean(am2), am2?.strangerId);

const blockAck = await ack(a, 'chat:block');
check('block acknowledged', blockAck.ok === true);

// a and c should never be paired again in this session
const aM3 = waitFor(a, 'match:found', 1500);
await ack(a, 'queue:find');
await ack(c, 'queue:find');
const rematch = await aM3;
check('blocked pair is never re-matched', rematch === null);

await ack(a, 'queue:cancel');
await ack(c, 'queue:cancel');

/* 11. report */
const aM4 = waitFor(a, 'match:found');
const bM4 = waitFor(b, 'match:found');
await ack(a, 'queue:find');
await ack(b, 'queue:find');
const m4 = await Promise.all([aM4, bM4]);
check('matched for the report test', Boolean(m4[0] && m4[1]));
const afterReport = waitFor(a, 'chat:ended', 2000);
const report = await ack(a, 'chat:report', { reason: 'spam', note: 'test report' });
check('report accepted', report.ok === true, report.message);
check('report closes the chat', Boolean(await afterReport));

/* 12. disconnect notifies the partner */
const aM5 = waitFor(a, 'match:found');
const bM5 = waitFor(b, 'match:found');
await ack(a, 'queue:find');
await ack(b, 'queue:find');
await Promise.all([aM5, bM5]);
const bSawDrop = waitFor(b, 'chat:partner-left', 3000);
a.disconnect();
const drop = await bSawDrop;
check('partner notified when the other disconnects', drop?.reason === 'disconnected', drop?.message);

/* 13. HTTP */
const health = await fetch(`${URL}/api/health`).then((r) => r.json());
const stats = await fetch(`${URL}/api/stats`).then((r) => r.json());
check('health endpoint', health.ok === true);
check('stats endpoint counts users', typeof stats.online === 'number', JSON.stringify(stats));

b.disconnect();
c.disconnect();

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.log('FAILED:', failed.map((f) => f.name).join(' | '));
  process.exit(1);
}
process.exit(0);
