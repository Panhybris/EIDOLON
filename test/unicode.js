'use strict';
const fs=require('node:fs'),path=require('node:path'),E=require('../src/node'),assert=require('node:assert/strict');
const chars=Array.from({length:129},(_,i)=>String.fromCodePoint(0x4e00+i)).join('');
const src=`game "Chat" { capacity 64 }
let line1:text=""
let box:text="hi👩🏽‍💻"
on press backspace { box=backspace_text(box) }
on start {
  log char_count("${chars}")
  log byte_count("👩🏽‍💻")
  log char_count("👩🏽‍💻")
  log grapheme_count("👩🏽‍💻")
  log substring("👩🏽‍💻",0,1)
  log grapheme_slice("X👩🏽‍💻Y",1,2)
  log "é"=="é"
  log argument(0)
}`;
const run=()=>E.run(src,{args:[chars]});
const g=run();
assert.deepEqual(g.log,['129','15','4','1','👩','👩🏽‍💻','1',chars]);
g.key('backspace',true);g.step();assert.equal(g.g('box'),'hi');
const legacy=require('node:zlib').gunzipSync(Buffer.from(fs.readFileSync(path.join(__dirname,'dialogue-8899030.b64'),'utf8'),'base64'));
assert.ok(E.unpack(g.game,legacy).ok);
assert.equal(g.g('line1'),'Γεια, café! Hello 👩🏽‍💻');
const bytes=E.pack(g.game,g.game.first),next=run();
assert.equal(E.peek(bytes).head.textLayout,2);
assert.ok(E.unpack(next.game,bytes).ok);
assert.equal(next.g('line1'),'Γεια, café! Hello 👩🏽‍💻');
assert.deepEqual(E.run('on start { log "hello " + "世界" log backspace_text("🇬🇷🇫🇷") }').log,['hello 世界','🇬🇷']);
console.log('UTF-8 literals, host input, grapheme backspace and two save layouts passed.');
