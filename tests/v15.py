"""Checks for 1.5: bottom tabs, notices, logging chip, period views, goals, recap, library, feedback, shortcuts.
Needs Chrome on --remote-debugging-port=9333 and the app on :8766. Feedback is sent to a stand-in, never the real inbox.
Usage: python3 tests/v15.py [screenshot-dir]"""
import sys,os,json,time,base64
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from cdp import CDP
out=sys.argv[1] if len(sys.argv)>1 else '/tmp/sbb-shots15'; os.makedirs(out,exist_ok=True)
URL='http://127.0.0.1:8766/'; c=CDP(9333); fails=[]
def check(name,cond,extra=''):
    print(('ok  ' if cond else 'FAIL'),name,'' if cond else extra)
    if not cond: fails.append(name)
J=c.js
click=lambda sel:J(f'(()=>{{const e=document.querySelector({json.dumps(sel)});if(!e)return "missing";e.click();return "ok"}})()')
def shot(name,full=True):
    p={'format':'jpeg','quality':80}
    if full:
        h=J('document.documentElement.scrollHeight'); p['clip']={'x':0,'y':0,'width':390,'height':min(h,3600),'scale':1}; p['captureBeyondViewport']=True
    open(f'{out}/{name}.jpg','wb').write(base64.b64decode(c.send('Page.captureScreenshot',p)['data']))
def phone(): c.send('Emulation.setDeviceMetricsOverride',{'width':390,'height':797,'deviceScaleFactor':2,'mobile':True})
phone(); c.send('Page.enable'); c.send('Runtime.enable'); c.send('Log.enable'); c.send('Network.enable'); c.send('Network.setCacheDisabled',{'cacheDisabled':True})
def fresh(path=''):
    c.send('Storage.clearDataForOrigin',{'origin':URL[:-1],'storageTypes':'all'}); c.send('Page.navigate',{'url':URL+path}); time.sleep(1.5)
def closeAll(): J('document.querySelectorAll("dialog").forEach(d=>d.close());1')
fresh(); c.poll(0.2); c.events.clear()
click('[data-act="sample"]'); time.sleep(.5)
check('version 1.5.0',J('VERSION')=='1.5.1')
# bottom tabs
check('tabs sit at the bottom on a phone',J('(()=>{const n=document.querySelector(".navigation"),r=n.getBoundingClientRect();return getComputedStyle(n).position==="fixed" && Math.abs(r.bottom-innerHeight)<2 && r.height<90})()'),J("JSON.stringify({ih:innerHeight,iw:innerWidth,ch:document.documentElement.clientHeight,sw:document.documentElement.scrollWidth,b:document.querySelector(\".navigation\").getBoundingClientRect().bottom,wide:[...document.querySelectorAll(\"body *\")].filter(e=>e.getBoundingClientRect().right>391).slice(0,5).map(e=>e.tagName+\".\"+e.className)})"))
check('page content clears the tab bar',J('parseFloat(getComputedStyle(document.body).paddingBottom)>=80'))
c.send('Emulation.setDeviceMetricsOverride',{'width':1200,'height':800,'deviceScaleFactor':1,'mobile':False}); time.sleep(.3)
check('tabs stay on top on a laptop',J('getComputedStyle(document.querySelector(".navigation")).position')=='sticky')
phone(); time.sleep(.3)
check('inputs are 16px on phones (no zoom on tap)',J('[...document.querySelectorAll("input,select,textarea")].every(e=>parseFloat(getComputedStyle(e).fontSize)>=16)'))
# notices
check('sample notice is one compact line',J('(()=>{const n=document.querySelector("#sampleBanner");return n&&n.classList.contains("notice")&&n.getBoundingClientRect().height<70})()'),J('document.querySelector("#sampleBanner")?.getBoundingClientRect().height'))
shot('today-sample')
# heat map on today
check('today heat map opens a day',click('.pv-heat .hm-cell[data-day="'+J('Core.today()')+'"]')=='ok' and J('!!document.querySelector("dialog[open]")'))
closeAll()
# logging chip
J('(()=>{const t=document.querySelector("#smartLogText");t.value="45 mins reading";t.dispatchEvent(new Event("input",{bubbles:true}));return 1})()'); time.sleep(.2)
check('category chip has no empty option and follows the text',J('![...document.querySelector("#logCat").options].some(o=>!o.value) && document.querySelector("#logCat").value')=='read')
n=J('S.sessions.length'); J('document.querySelector("#smartLogForm").requestSubmit();1'); time.sleep(.3)
check('log saves in one step',J('S.sessions.length')==n+1 and J('S.sessions[S.sessions.length-1].cat')=='read')
# goals
click('[data-act="settings"]'); time.sleep(.3)
J('(()=>{const g=document.querySelector("[data-cat-goal]");g.value="5";g.dispatchEvent(new Event("change",{bubbles:true}));return 1})()'); time.sleep(.2)
check('goal saved on the category',J('S.categories[0].goal')==5)
shot('settings',False); closeAll(); J('render();1')
check('goal bar shows on today',J('(()=>{const g=document.querySelector(".goals .goal");return !!g && /\\/ 5h/.test(g.textContent) && !!g.querySelector(".goal-bar i")})()'),J('document.querySelector(".goals")?.textContent'))
shot('today-goals')
# progress periods
click('[data-tab="progress"]'); time.sleep(.4)
wk=J('document.querySelectorAll(".hours-chart .day-column").length'); wt=J('document.querySelector("#progressTotal").textContent')
click('[data-period="month"]'); time.sleep(.4)
import calendar,datetime; t=datetime.date.today()
check('week has 7 bars, month has one per day',wk==7 and J('document.querySelectorAll(".hours-chart .day-column").length')==calendar.monthrange(t.year,t.month)[1])
check('month total matches the sessions',J('(()=>{const m=Core.today().slice(0,7);return Core.hm(S.sessions.reduce((n,x)=>n+(x.date.slice(0,7)===m?x.ms:0),0))===document.querySelector("#progressTotal").textContent})()'),J('document.querySelector("#progressTotal").textContent'))
check('month bars fit the screen',J('document.querySelector(".hours-chart").scrollWidth<=document.querySelector(".hours-chart").clientWidth+1'))
shot('progress-month')
click('[data-week="-1"]'); time.sleep(.3)
check('previous month opens',J('S.weekOffset')==-1 and J('!document.querySelector("[data-week=\\"1\\"]").disabled'))
click('[data-period="year"]'); time.sleep(.4)
check('year has 12 bars and its total matches',J('document.querySelectorAll(".hours-chart .day-column").length')==12 and J('(()=>{const y=Core.today().slice(0,4);return Core.hm(S.sessions.reduce((n,x)=>n+(x.date.slice(0,4)===y?x.ms:0),0))===document.querySelector("#progressTotal").textContent})()'))
shot('progress-year')
click('.hours-chart [data-month]:not([disabled])'); time.sleep(.3)
check('tapping a month opens that month',J('S.period')=='month')
click('[data-period="week"]'); time.sleep(.3)
check('week total unchanged by the round trip',J('document.querySelector("#progressTotal").textContent')==wt)
click('.hours-chart .day-column.is-today'); time.sleep(.3)
check('tapping a day bar opens it',J('!!document.querySelector("dialog[open]")')); closeAll()
# recap
click('[data-act="recap"]'); time.sleep(.5)
check('recap image is drawn',J('(()=>{const i=document.querySelector(".recap-img");return !!i && i.src.startsWith("data:image/png") && i.naturalWidth===1080 && i.naturalHeight===1350})()'))
open(f'{out}/recap.png','wb').write(base64.b64decode(J('document.querySelector(".recap-img").src.split(",")[1]')))
shot('recap-dialog',False); closeAll()
# library
search=lambda q:J('(()=>{const s=document.querySelector("#libSearch");s.value=%s;s.dispatchEvent(new Event("input",{bubbles:true}));return 1})()'%json.dumps(q))
click('[data-tab="research"]'); time.sleep(.4)
J('S.papers.push({id:"t2",title:"Zebra migration patterns",authors:"Quagga, Z.",year:"2020",topic:"ecology",status:"Not started",notes:[],answers:{},url:"",venue:""});save();render();1')
J('document.querySelector("details.library").open=true;1'); time.sleep(.2)
search('zebra'); time.sleep(.2)
check('library search filters',J('[...document.querySelectorAll(".lib-item")].filter(e=>!e.hidden).length')==1)
search('qqqq')
check('library says when nothing matches',J('!document.querySelector("#libEmpty").hidden'))
search('')
shot('research-library')
click('.lib-item [data-paper="t2"]'); time.sleep(.3)
check('opening a paper from the library',J('S.paperId')=='t2' and J('document.querySelector(".next-paper").textContent.includes("Zebra")'),J('document.querySelector(".next-paper")?.textContent.slice(0,80)'))
# feedback (stand-in for the inbox)
J('window.__sent=[];window.__real=window.fetch;window.fetch=(u,o)=>{ if(String(u).includes("/api/feedback")){__sent.push(JSON.parse(o.body));return Promise.resolve(new Response("{\\"ok\\":true}",{status:200}))} return __real(u,o)};1')
click('[data-act="settings"]'); time.sleep(.3); click('#feedbackBtn'); time.sleep(.3)
check('feedback form opens in the app',J('!!document.querySelector("#feedbackForm")'))
J('document.querySelector("#fbText").value="Please add a widget";document.querySelector("#feedbackForm").requestSubmit();1'); time.sleep(.5)
check('feedback sends only message, kind, version',J('JSON.stringify(Object.keys(__sent[0]).sort())')=='["contact","mood","text","version","website","where"]' and J('__sent[0].mood')=='' and J('__sent[0].version')=='1.5.1' and J('!document.querySelector("#feedbackForm")'),J('JSON.stringify(__sent)'))
closeAll()
# notices in order: backup, rate, what's new
J('S.sample=false;S.sessions.forEach(x=>delete x.sample);S.firstUse=Date.now()-20*864e5;S.asked=false;S.seenVersion="1.4.0";persist();render();1')
check('backup reminder after two weeks',J('!!document.querySelector("#backupNotice")'))
click('[data-act="snoozeBackup"]'); time.sleep(.2)
check('then the thumbs prompt',J('!document.querySelector("#backupNotice") && !!document.querySelector("#rateNotice")'))
shot('notice-rate',False)
click('[data-rate="up"]'); time.sleep(.4)
check('thumbs up is one tap, no form',J('S.asked===true && !document.querySelector("#feedbackForm") && !document.querySelector("#rateNotice") && __sent[__sent.length-1].mood==="up"'))
check('no other notice follows',J('!document.querySelector(".notice")'),J('document.querySelector(".notice")?.id'))
J('S.asked=false;persist();render();1'); click('[data-rate="down"]'); time.sleep(.3)
check('thumbs down asks what went wrong',J('!!document.querySelector("#feedbackForm")')); closeAll()
# finishing a session
J('S.timer={running:true,startedAt:Date.now()-5*60000,accumulated:0,began:Date.now()-5*60000,cat:S.categories[0].id,target:0,paperId:""};save();S.tab="focus";render();1'); n0=J('S.sessions.length')
click('[data-act="finish"]'); time.sleep(.3)
check('finish saves at once, no dialog',J('S.sessions.length')==n0+1 and J('!document.querySelector("dialog[open]") && !timerActive()'))
click('[data-act="undo"]'); time.sleep(.3)
check('undo brings the running session back',J('S.sessions.length')==n0 and J('timerActive()'))
J('resetTimer();save();render();1')
J('S.sync={url:"https://example.com/api/sync",code:"ABCDEFGHJKMNPQRSTUVWXYZ2",last:0};S.backupSnooze=0;persist();render();1')
check('no backup reminder when sync is on',J('!document.querySelector("#backupNotice")'))
J('S.sync={url:"",code:"",last:0};persist();1')
# accessibility
check('heat map and chart are labelled',click('[data-tab="progress"]')=='ok' and J('!!document.querySelector(".hm-grid[aria-label]")') and J('[...document.querySelectorAll(".hours-chart .day-column")].every(b=>b.getAttribute("aria-label"))'))
check('keyboard focus is visible',J('[...document.styleSheets].some(s=>{try{return [...s.cssRules].some(r=>r.selectorText&&r.selectorText.includes(":focus-visible"))}catch(e){return false}})'))
# shortcuts
check('manifest has two shortcuts',J('fetch("manifest.json").then(r=>r.json()).then(m=>m.shortcuts.map(s=>s.url).join())')=='./?do=focus,./?do=log')
st=J('localStorage.getItem("sbb.v1")')
c.send('Page.navigate',{'url':URL+'?do=focus'}); time.sleep(1.5)
check('focus shortcut starts the timer',J('timerActive() && location.search===""'),J('location.href'))
J(f'localStorage.setItem("sbb.v1",{json.dumps(st)});1'); c.send('Page.navigate',{'url':URL+'?do=log'}); time.sleep(1.5)
check('log shortcut focuses the log box',J('document.activeElement && document.activeElement.id')=='smartLogText')
# dark
J('document.querySelector("[data-theme-toggle]").click();1'); time.sleep(.4); shot('today-dark')
click('[data-tab="progress"]'); time.sleep(.4); click('[data-period="month"]'); time.sleep(.4); shot('progress-month-dark')
c.poll(0.3); errs=[e for e in c.events if e.get('method')=='Log.entryAdded' and e['params']['entry']['level']=='error' or e.get('method')=='Runtime.exceptionThrown']
check('no console errors',not errs,json.dumps(errs)[:400])
print('\nall passed' if not fails else '\nFAILED: '+', '.join(fails)); sys.exit(1 if fails else 0)
