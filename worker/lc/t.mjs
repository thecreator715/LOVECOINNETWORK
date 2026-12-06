import fs from 'fs'; eval(fs.readFileSync('lc.js','utf8'));
const T=globalThis.__LC._test;
// test seed: generate ed25519 family seed with prefix 01E14B + 16 bytes
const crypto=await import('crypto');
console.log(await T.toR('LKGEx5eoXpEEofnHpbgyXaMY6oZGBx2wbz'));
const body=Buffer.concat([Buffer.from([1,0xe1,0x4b]),crypto.randomBytes(16)]);
const ALPHA='rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz';
const sha=b=>crypto.createHash('sha256').update(b).digest();
const full=Buffer.concat([body,sha(sha(body)).slice(0,4)]);let n=BigInt('0x'+full.toString('hex'));let s='';while(n>0n){s=ALPHA[Number(n%58n)]+s;n/=58n}
const r=await T.signPayment({REWARD_SEED:s},{Account:'rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M',Destination:'rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs',value:'12.5',curHex:T.hexCur('LOVE'),issuer:'rDpdyF9LtYpwRdHZs8sghaPscE8rH9sgfs',Sequence:5,Fee:'12',LastLedgerSequence:100,NetworkID:0,memoType:'AA',memoData:'BB'});
console.log(r.hash, r.blob.length);
