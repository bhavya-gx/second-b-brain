"""Browser smoke test. Needs Chrome running with --remote-debugging-port=9333 and the app served on :8766.
Usage: python3 tests/smoke.py [output-dir]"""
import sys,os,json,time,base64
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from cdp import CDP
out=sys.argv[1] if len(sys.argv)>1 else '/tmp/sbb-shots'; os.makedirs(out,exist_ok=True)
URL='http://127.0.0.1:8766/'
c=CDP(9333)
c.send('Emulation.setDeviceMetricsOverride',{'width':390,'height':844,'deviceScaleFactor':2,'mobile':True})
c.send('Page.enable'); c.send('Runtime.enable'); c.send('Log.enable')
c.send('Storage.clearDataForOrigin',{'origin':URL.rstrip('/'),'storageTypes':'all'})
c.send('Page.navigate',{'url':URL}); time.sleep(1.5); c.poll(0.2); c.events.clear()
fails=[]
def check(name,cond,extra=''):
    print(('ok   ' if cond else 'FAIL ')+name,extra if not cond else ''); 
    if not cond: fails.append(name)
def shot(name,full=False):
    p={'format':'png'}
    if full:
        h=c.js('document.documentElement.scrollHeight'); p['clip']={'x':0,'y':0,'width':390,'height':min(h,4000),'scale':1}; p['captureBeyondViewport']=True
    open(f'{out}/{name}.png','wb').write(base64.b64decode(c.send('Page.captureScreenshot',p)['data']))
J=lambda e:c.js(e)
click=lambda sel:J(f'(()=>{{const e=document.querySelector({json.dumps(sel)});if(!e)return "missing";e.click();return "ok"}})()')
# core logic
cases={'45 mins reading':45,'1.5 hours build':90,'1h 30m':90,'1:30 hrs':90,'2-4pm build':120,'9:30am to 11am':90,'half an hour':30,'an hour of writing':60,'11am-1pm':120,'nothing here':0,'read 20 pages':0,'2 hours and 15 minutes':135}
for k,v in cases.items(): check(f'parseMinutes {k!r}',J(f'Core.parseMinutes({json.dumps(k)})')==v,J(f'Core.parseMinutes({json.dumps(k)})'))
check('hm',J('Core.hm(5400000)')=='1h 30m' and J('Core.hm(0)')=='0m')
check('weekStart monday',J('Core.weekStart("2026-12-19",1)')=='2026-12-14'); check('weekStart sunday',J('Core.weekStart("2026-12-19",0)')=='2026-12-13')
check('streaks',J('JSON.stringify(Core.streaks({"2026-12-17":1,"2026-12-18":1,"2026-12-19":1,"2026-12-10":5},"2026-12-19"))')==json.dumps({'current':3,'longest':3,'active':4,'total':8,'best':'2026-12-10'},separators=(',',':')))
check('heatmap shape',J('(()=>{const h=Core.heatmap({},"2026-12-19",1);return h.length===53&&h.every(c=>c.length===7)&&h[52][5].date==="2026-12-19"&&h[52][6].future})()'))
check('pickPaper skips finished',J('Core.pickPaper([{id:"a",status:"Finished"},{id:"b",status:"Pass 1"},{id:"c",status:"Not started"}],"b").id')=='c')
check('citation',J('Core.citation({authors:"Keshav, S.",year:2007,title:"How to Read a Paper",link:"https://x.y"})')=='Keshav, S. (2007) How to Read a Paper. https://x.y')
# welcome
check('welcome shown',J('!!document.querySelector(".welcome")')); shot('1-welcome',True)
click('[data-toggle-cat="build"]'); J('document.querySelector("#welcomeNew").value="writing";document.querySelector("#welcomeAdd").requestSubmit();1'); time.sleep(.2)
check('custom category added, toggle kept',J('S.categories.some(c=>c.name==="writing") && document.querySelector("[data-toggle-cat=build]").getAttribute("aria-pressed")==="false"'))
click('[data-act="begin"]'); time.sleep(.3)
check('onboarded without build',J('S.onboarded && !S.categories.some(c=>c.id==="build") && S.categories.length===5'))
# timer
J('document.querySelector("#focusCategory").value="create";document.querySelector("#focusCategory").dispatchEvent(new Event("change",{bubbles:true}));1')
J('document.querySelector("#focusTarget").value="25";document.querySelector("#focusTarget").dispatchEvent(new Event("change",{bubbles:true}));1'); click('[data-act="start"]'); time.sleep(2.3)
check('timer running',J('S.timer.running && S.timer.cat==="create" && /00:00:0[1-3]/.test(document.querySelector("#clock").textContent)'),J('document.querySelector("#clock").textContent'))
J('S.timer.startedAt-=26*60000;S.timer.began-=26*60000;save();tick();1'); shot('2-focus-running')
check('target reached label',J('document.querySelector("#ringStatus").textContent')=='Target reached')
click('[data-act="pause"]'); check('paused',J('!S.timer.running && S.timer.accumulated>=26*60000'))
c.send('Page.reload'); time.sleep(1.2); check('timer survives reload',J('!S.timer.running && S.timer.accumulated>=26*60000 && !!document.querySelector("#clock")'))
click('[data-act="finish"]'); time.sleep(.2); J('document.querySelector("#finishNote").value="edited vlog";document.querySelector("#finishForm").requestSubmit();1'); time.sleep(.3)
check('session saved',J('S.sessions.length===1 && S.sessions[0].cat==="create" && Math.round(S.sessions[0].ms/60000)===26 && S.sessions[0].note==="edited vlog" && !S.timer.accumulated'),J('JSON.stringify(S.sessions)'))
# quick log
J('(()=>{const t=document.querySelector("#smartLogText");t.value="45 mins read";t.dispatchEvent(new Event("input",{bubbles:true}));})()')
check('log hint + category guess',J('document.querySelector("#logHint").textContent')=='= 45m' and J('document.querySelector("#logCat").value')=='read')
J('document.querySelector("#smartLogForm").requestSubmit();1'); time.sleep(.2); check('log saved',J('S.sessions.length===2 && S.sessions[1].ms===45*60000 && S.drafts.log===""'))
# history for charts
J('''(()=>{let seed=7;const r=()=>(seed=(seed*16807)%2147483647)/2147483647;const cats=S.categories.map(c=>c.id);
for(let i=1;i<150;i++){if(r()<.28)continue;const n=1+Math.floor(r()*3);for(let k=0;k<n;k++){const h=8+Math.floor(r()*13);S.sessions.push({id:"t"+i+"_"+k,date:Core.addDays(Core.today(),-i),start:Core.pad(h)+":"+Core.pad(Math.floor(r()*60)),end:"",ms:Math.round((20+r()*150))*60000,cat:cats[Math.floor(r()*cats.length)],note:"",paperId:""});}}save();render();})()''')
shot('3-focus',True)
click('[data-tab="progress"]'); time.sleep(.5); shot('4-progress',True)
check('heatmap cells',J('document.querySelectorAll(".hm-cell").length')>=364+5 and J('document.querySelectorAll(".hm-cell.l4").length')>0)
check('heatmap scrolled to today',J('(()=>{const s=document.querySelector("#hmScroll");return s.scrollLeft+s.clientWidth>=s.scrollWidth-2})()'))
click('[data-filter="read"]'); time.sleep(.2); check('filter applies',J('S.filter==="read" && /read only/.test(document.querySelector(".heatmap-card .rowb .small").textContent)'))
click('[data-filter="all"]'); click('[data-week="-1"]'); time.sleep(.2); check('previous week',J('S.weekOffset===-1 && /Last week/.test(document.querySelector(".weeknav b").textContent)'))
click('[data-week="1"]'); click('.day-column.is-today'); time.sleep(.2); check('day dialog',J('!!document.querySelector("dialog[open] h2")')); shot('5-day-dialog')
click('dialog[open] [data-session]'); time.sleep(.2)
J('document.querySelector("#sM").value="50";document.querySelector("#sessionForm").requestSubmit();1'); time.sleep(.3)
check('session edited, dialogs closed',J('!document.querySelector("dialog[open]") && S.sessions.some(x=>x.ms%3600000===50*60000)'))
# research
click('[data-tab="research"]'); time.sleep(.3); shot('6-research',True)
first=J('S.paperId'); click('[data-act="randomise"]'); time.sleep(.2); check('randomise changes paper',J('S.paperId')!=first)
J('(()=>{const t=document.querySelector("#paperAnswer");t.value="They claim X.";t.dispatchEvent(new Event("input",{bubbles:true}));})()'); click('[data-prompt="1"]'); time.sleep(.2)
check('answer saved, next prompt',J('currentPaper().answers.claim==="They claim X." && S.prompt===1'))
J('document.querySelector("#noteText").value="Key number: 12%";document.querySelector("#noteKind").value="quote";document.querySelector("#notePage").value="4";document.querySelector("#noteForm").requestSubmit();1'); time.sleep(.2)
check('note saved',J('currentPaper().notes.length===1 && currentPaper().notes[0].page==="4" && !!document.querySelector(".saved-note.quote")'))
J('document.querySelector("#paperStatus").value="Pass 1";document.querySelector("#paperStatus").dispatchEvent(new Event("change",{bubbles:true}));1'); check('status saved',J('currentPaper().status')=='Pass 1')
click('[data-act="addPaper"]'); time.sleep(.2); J('document.querySelector("#pTitle").value="<b>My paper</b>";document.querySelector("#pLink").value="https://example.org/p";document.querySelector("#paperForm").requestSubmit();1'); time.sleep(.3)
check('paper added, html escaped',J('S.papers.length===6 && document.querySelector(".paper-title").textContent==="<b>My paper</b>" && !document.querySelector(".paper-title b")'))
click('[data-act="focusPaper"]'); time.sleep(.3); check('paper focus',J('S.tab==="focus" && S.timer.running && S.timer.paperId===S.paperId && S.timer.cat==="research" && /Reading:/.test(document.querySelector(".reading").textContent)'))
J('S.timer.startedAt-=5*60000;S.timer.began-=5*60000;1'); click('[data-act="finish"]'); time.sleep(.2); J('document.querySelector("#finishForm").requestSubmit();1'); time.sleep(.2)
check('paper time tracked',J('Math.round(paperMs(S.paperId)/60000)')==5)
# settings, backup round trip, dark mode
click('[data-act="settings"]'); time.sleep(.3); shot('7-settings')
backup=J('JSON.stringify(S)'); check('backup valid',J('Core.validState(JSON.parse('+json.dumps(backup)+'))'))
check('rejects bad backup',J('!Core.validState({sessions:[{id:1}]}) && !Core.validState([]) && !Core.validState({sessions:[],categories:[]})'))
click('#themeBtn'); time.sleep(.2); shot('8-dark-settings'); click('dialog[open] [data-close]'); time.sleep(.3); click('[data-tab="progress"]'); time.sleep(.4); shot('9-dark-progress',True)
c.send('Page.reload'); time.sleep(1.2); check('state + dark theme persist',J('document.documentElement.dataset.theme==="dark" && S.sessions.length>100 && S.papers.length===6'))
J('localStorage.setItem("sbb.theme","light");document.documentElement.dataset.theme="light";1')
# no horizontal overflow, service worker, console errors
for t in ['focus','progress','research']:
    click(f'[data-tab="{t}"]'); time.sleep(.3); check(f'no sideways scroll on {t}',J('document.documentElement.scrollWidth<=390'),J('document.documentElement.scrollWidth'))
time.sleep(1); check('service worker active',J('navigator.serviceWorker.getRegistration().then(r=>!!(r&&r.active))'))
check('offline shell cached',J('caches.open("sbb-1.5.0").then(c=>c.keys()).then(k=>k.length>=8)'))
c.poll(0.3)
errs=[m for m in c.events if m.get('method')=='Runtime.exceptionThrown' or (m.get('method')=='Log.entryAdded' and m['params']['entry']['level']=='error')]
check('no console errors',not errs,json.dumps(errs)[:600])
print('\n%d failed'%len(fails) if fails else '\nall passed'); sys.exit(1 if fails else 0)
