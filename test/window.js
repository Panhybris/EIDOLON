'use strict';
// Drives a real browser window for tests: the Edge or Chrome of this computer, without
// showing it. Only what Node brings along is used, nothing is installed.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process');
const BROWSERS=process.platform==='win32'?['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe']:process.platform==='darwin'?['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']:['/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser','/usr/bin/microsoft-edge'];
const found=()=>process.env.BROWSER_BIN||BROWSERS.find(f=>fs.existsSync(f));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function open(url,{width=1600,height=950}={}){
  const bin=found();if(!bin)throw Error('No Edge or Chrome was found. Set BROWSER_BIN');
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'eid-window-')),child=spawn(bin,['--headless=new','--remote-debugging-port=0','--user-data-dir='+home,'--no-first-run','--no-default-browser-check','--disable-extensions','--disable-sync','--disable-background-networking','--mute-audio','--hide-scrollbars','--autoplay-policy=no-user-gesture-required',`--window-size=${width},${height}`,'about:blank'],{stdio:'ignore',windowsHide:true});
  let port;for(let i=0;i<200&&!port;i++){await sleep(50);try{port=fs.readFileSync(path.join(home,'DevToolsActivePort'),'utf8').split('\n')[0];}catch{}}
  if(!port){child.kill();throw Error('The browser did not start');}
  const page=(await(await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t=>t.type==='page'),ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((y,n)=>{ws.onopen=y;ws.onerror=n;});
  let id=0;const wait=new Map(),errors=[],on=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const t=wait.get(m.id);wait.delete(m.id);m.error?t.no(Error(m.error.message)):t.yes(m.result);return;}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(m.params.args.map(a=>a.value||a.description).join(' '));if(m.method==='Page.javascriptDialogOpening')send('Page.handleJavaScriptDialog',{accept:true});on.get(m.method)?.(m.params);};
  const send=(method,params={})=>new Promise((yes,no)=>{wait.set(++id,{yes,no});ws.send(JSON.stringify({id,method,params}));});
  await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  const mouse=(type,x,y,more={})=>send('Input.dispatchMouseEvent',{type,x,y,button:more.button||'left',buttons:type==='mouseReleased'?0:type==='mouseMoved'&&!more.held?0:1,clickCount:type==='mouseMoved'?0:more.count||1,modifiers:more.mod||0,pointerType:'mouse'});
  const KEYS={Enter:13,Tab:9,Escape:27,Delete:46,Backspace:8,Home:36,End:35,ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40,' ':32,F9:120,F10:121};
  const w={send,errors,sleep,
    async go(u){const done=new Promise(y=>on.set('Page.loadEventFired',y));await send('Page.navigate',{url:u});await done;},
    async again(){const done=new Promise(y=>on.set('Page.loadEventFired',y));await send('Page.reload');await done;},
    // Runs in the page and gives back what it returns. A promise is waited for.
    async run(f,...args){const r=await send('Runtime.evaluate',{expression:typeof f==='function'?`(${f})(...${JSON.stringify(args)})`:f,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error('In the page: '+(r.exceptionDetails.exception?.description||r.exceptionDetails.text));return r.result.value;},
    async until(f,what,limit=20000,...args){const t=Date.now();for(;;){const v=await w.run(f,...args);if(v)return v;if(Date.now()-t>limit)throw Error('Waited in vain for '+what);await sleep(40);}},
    async click(x,y,more){await mouse('mouseMoved',x,y,more);await mouse('mousePressed',x,y,more);await mouse('mouseReleased',x,y,more);},
    async drag(x,y,x2,y2,{steps=8,pause=12,...more}={}){await mouse('mouseMoved',x,y,more);await mouse('mousePressed',x,y,more);for(let i=1;i<=steps;i++){await mouse('mouseMoved',x+(x2-x)*i/steps,y+(y2-y)*i/steps,{...more,held:true});await sleep(pause);}await mouse('mouseReleased',x2,y2,more);},
    async key(k,{ctrl=false,shift=false}={}){const mod=(ctrl?2:0)|(shift?8:0),code=KEYS[k]||k.toUpperCase().charCodeAt(0),text=!ctrl&&(k.length===1||k==='Enter')?(k==='Enter'?'\r':k):undefined;await send('Input.dispatchKeyEvent',{type:text?'keyDown':'rawKeyDown',key:k,code:KEYS[k]?k===' '?'Space':k:'Key'+k.toUpperCase(),windowsVirtualKeyCode:code,modifiers:mod,text});await send('Input.dispatchKeyEvent',{type:'keyUp',key:k,windowsVirtualKeyCode:code,modifiers:mod});},
    type:t=>send('Input.insertText',{text:t}),
    async picture(file,clip){const r=await send('Page.captureScreenshot',{format:'png',...(clip&&{clip:{...clip,scale:1}})}),b=Buffer.from(r.data,'base64');if(file)fs.writeFileSync(file,b);return b;},
    async close(){try{await Promise.race([send('Browser.close'),sleep(1500)]);}catch{}try{ws.close();}catch{}child.kill();await sleep(150);for(let i=0;i<10;i++)try{fs.rmSync(home,{recursive:true,force:true});break;}catch{await sleep(200);}}
  };
  if(url)await w.go(url);return w;
}
module.exports={open,found};
