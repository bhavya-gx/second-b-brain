"""Checks for sample data, install banner, undo, lighter mode, timer cue, paper lookup and sync.
Needs Chrome on --remote-debugging-port=9333 and the app on :8766. Starts sync-server/server.py itself on :8767.
Paper lookup needs the internet; pass --offline to skip it."""
import sys,os,json,time,subprocess,tempfile,glob,urllib.request
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from cdp import CDP
URL='http://127.0.0.1:8766/'; c=CDP(9333); fails=[]
def check(name,cond,extra=''):
    print(('ok  ' if cond else 'FAIL'),name,'' if cond else extra)
    if not cond: fails.append(name)
J=c.js
click=lambda sel:J(f'(()=>{{const e=document.querySelector({json.dumps(sel)});if(!e)return "missing";e.click();return "ok"}})()')
c.send('Emulation.setDeviceMetricsOverride',{'width':390,'height':797,'deviceScaleFactor':2,'mobile':True})
c.send('Page.enable'); c.send('Runtime.enable'); c.send('Network.enable'); c.send('Network.setCacheDisabled',{'cacheDisabled':True})
HERE=os.path.dirname(os.path.abspath(__file__)); DATA=tempfile.mkdtemp(prefix='sbb-sync-')
srv=subprocess.Popen([sys.executable,os.path.join(HERE,'..','sync-server','server.py')],env=dict(os.environ,PORT='8767',HOST='127.0.0.1',DATA_DIR=DATA,ALLOWED_ORIGINS='http://127.0.0.1:8766'))
import atexit; atexit.register(srv.terminate); time.sleep(1)
SYNC='http://127.0.0.1:8767/api/sync'
def useServer(text):
    J(f'document.querySelector("#syncServer").value={json.dumps(text)};document.querySelector("#syncServerForm").requestSubmit();1')
    for _ in range(20):
        time.sleep(.25)
        if J('!!S.sync.url'): return True
    return False
def fresh():
    c.send('Storage.clearDataForOrigin',{'origin':URL[:-1],'storageTypes':'all'}); c.send('Page.navigate',{'url':URL}); time.sleep(1.5)
fresh()
# pure functions
check('doi parsed',J('JSON.stringify(Core.parsePaperRef("https://doi.org/10.1145/1273445.1273458."))')=='{"type":"doi","id":"10.1145/1273445.1273458"}')
check('arxiv parsed',J('["https://arxiv.org/abs/1706.03762v7","arXiv:1706.03762","arxiv.org/pdf/1706.03762","10.48550/arXiv.1706.03762"].every(x=>Core.parsePaperRef(x).type==="arxiv"&&Core.parsePaperRef(x).id==="1706.03762")'))
check('junk rejected',J('Core.parsePaperRef("hello world")===null'))
check('authors',J('Core.formatAuthors(["Ashish Vaswani","Shazeer, Noam","A B","C D"])')=='Vaswani, A., et al.' and J('Core.formatAuthors(["Keshav, S."])')=='Keshav, S.' and J('Core.formatAuthors(["Ada Lovelace","Alan Turing"])')=='Lovelace, A., & Turing, A.')
check('merge: newest wins, deletes stick, re-edits survive',J('''(()=>{const a={sessions:[{id:"1",u:5,ms:1},{id:"2",u:5},{id:"3",u:9}],papers:[],deleted:{}};const b={sessions:[{id:"1",u:7,ms:2},{id:"4",u:1}],papers:[],deleted:{s2:6,s3:8}};const m=Core.mergeRecords(a,b,0);const ids=m.sessions.map(x=>x.id).sort().join("");return ids==="134"&&m.sessions.find(x=>x.id==="1").ms===2&&m.deleted.s2===6&&!("s3" in m.deleted)})()'''))
# sample data
click('[data-act="sample"]'); time.sleep(.4)
check('sample data loaded',J('S.sample && S.sessions.length>60 && S.sessions.every(x=>x.sample) && !!document.querySelector("#sampleBanner")'),J('S.sessions.length'))
check('no sideways scroll with banner',J('document.documentElement.scrollWidth<=390'))
click('[data-act="clearSample"]'); time.sleep(.3)
check('sample cleared',J('!S.sample && S.sessions.length===0 && !document.querySelector("#sampleBanner") && !!document.querySelector(".first-hint")'))
# install banner on second visit
check('no install banner on first visit',J('S.visits===1 && !document.querySelector("#installBanner")'))
c.send('Page.reload'); time.sleep(1.3)
check('install banner on second visit',J('S.visits===2 && !!document.querySelector("#installBanner")'))
click('[data-act="dismissInstall"]'); time.sleep(.2); c.send('Page.reload'); time.sleep(1.2)
check('install banner stays dismissed',J('!document.querySelector("#installBanner")'))
# undo
J('S.sessions.push({id:"u1",date:Core.today(),start:"09:00",end:"",ms:1800000,cat:S.categories[0].id,note:"keep me",paperId:""});save();S.tab="progress";S.openSessions=true;render();1')
click('[data-session="u1"]'); time.sleep(.2); click('#sDelete'); time.sleep(.3)
check('session deleted with undo offered',J('S.sessions.length===0 && !!S.deleted.su1 && !!document.querySelector("#toast.on [data-act=undo]")'))
click('#toast [data-act="undo"]'); time.sleep(.3)
check('undo restores session',J('S.sessions.length===1 && S.sessions[0].note==="keep me" && !S.deleted.su1'))
click('[data-tab="research"]'); n=J('S.papers.length'); click('[data-act="editPaper"]'); time.sleep(.2); click('#pDelete'); time.sleep(.3); click('#toast [data-act="undo"]'); time.sleep(.3)
check('undo restores paper',J('S.papers.length')==n)
# lighter mode
click('[data-act="settings"]'); time.sleep(.3)
J('(()=>{const s=document.querySelector("#liteSel");s.value="on";s.dispatchEvent(new Event("change",{bubbles:true}))})()')
check('lighter mode on',J('document.documentElement.hasAttribute("data-lite") && getComputedStyle(document.querySelector(".card")).backdropFilter==="none"'),J('getComputedStyle(document.querySelector(".card")).backdropFilter'))
J('(()=>{const s=document.querySelector("#liteSel");s.value="off";s.dispatchEvent(new Event("change",{bubbles:true}))})()')
check('lighter mode off',J('!document.documentElement.hasAttribute("data-lite")'))
check('feedback + sync sections present, sync off',J('!!document.querySelector("#feedbackBtn") && !!document.querySelector("#syncServerForm") && !S.sync.url && !document.querySelector("#syncStart")'))
J('document.querySelectorAll("dialog").forEach(d=>d.close());1')
# timer cue
click('[data-tab="focus"]'); J('S.timer.target=25;save();render();1'); click('#pauseBtn'); time.sleep(.3)
J('S.timer.startedAt-=26*60000;1'); time.sleep(1.4)
check('target cue fires once',J('S.timer.cued===true && /Target reached/.test(document.querySelector("#toast").textContent)'),J('document.querySelector("#toast").textContent'))
click('[data-act="discard"]'); time.sleep(.2); check('discard offers undo',J('!S.timer.accumulated && !!document.querySelector("#toast.on [data-act=undo]")'))
click('#toast [data-act="undo"]'); time.sleep(.2); check('undo restores timer',J('S.timer.accumulated>=26*60000')); J('resetTimer();save();render();1')
# paper lookup (live)
if '--offline' not in sys.argv:
    for ref,expect in [('10.1145/1273445.1273458','How to Read a Paper'),('https://arxiv.org/abs/1706.03762','Attention Is All You Need')]:
        click('[data-tab="research"]'); J('document.querySelectorAll("details").forEach(d=>d.open=true);1'); click('[data-act="addPaper"]'); time.sleep(.2)
        J(f'document.querySelector("#pRef").value={json.dumps(ref)};1'); click('#pLookup')
        for _ in range(40):
            time.sleep(.5)
            if J('document.querySelector("#pTitle").value'): break
        check(f'lookup {ref[:22]}',J('document.querySelector("#pTitle").value').lower()==expect.lower() and bool(J('document.querySelector("#pAuthors").value')) and int(J('document.querySelector("#pYear").value') or 0)>1990,J('JSON.stringify([document.querySelector("#pTitle").value,document.querySelector("#pAuthors").value,document.querySelector("#pYear").value,document.querySelector("#pLookupState").textContent])'))
        J('document.querySelectorAll("dialog").forEach(d=>d.close());1')
# sync: device A
check('server pieces: address parsing',J('''(()=>{const a=readServer("sync.example.com"),b=readServer("https://x.example.org/custom/path/"),c=readServer("http://evil.example.com"),d=readServer("not a url"),e=readServer("https://s.example.com/api/sync ABCD-EFGH-JKMN-PQRS-TUVW-XYZ2");return a.url==="https://sync.example.com/api/sync"&&b.url==="https://x.example.org/custom/path"&&c===null&&d===null&&e.code==="ABCDEFGHJKMNPQRSTUVWXYZ2"})()'''))
click('[data-act="settings"]'); time.sleep(.3)
J('document.querySelector("#syncServer").value="http://127.0.0.1:8799";document.querySelector("#syncServerForm").requestSubmit();1'); time.sleep(1.5)
check('wrong address is refused',J('!S.sync.url && /No sync server/.test(document.querySelector("#toast").textContent)'),J('document.querySelector("#toast").textContent'))
check('server address accepted',useServer('127.0.0.1:8767') and J('S.sync.url')==SYNC,J('S.sync.url'))
click('#syncStart')
for _ in range(30):
    time.sleep(.3)
    if J('S.sync.last>0'): break
code=J('S.sync.code'); check('device A synced',J('S.sync.last>0') and len(code)==24,code)
files=glob.glob(os.path.join(DATA,'*.txt')); stored=''.join(open(f).read() for f in files)
check('server holds one file of scrambled text',len(files)==1 and len(stored)>200 and 'keep me' not in stored and 'sessions' not in stored,str(files))
setup=SYNC+' '+J('showCode(S.sync.code)')
def hdr(origin):
    r=urllib.request.urlopen(urllib.request.Request(SYNC+'?id='+'0'*32,headers={'Origin':origin})); return r.headers.get('Access-Control-Allow-Origin')
check('server only answers the allowed app address',hdr('http://127.0.0.1:8766')=='http://127.0.0.1:8766' and hdr('https://elsewhere.example')is None)
def post(body):
    try: return urllib.request.urlopen(urllib.request.Request(SYNC,data=json.dumps(body).encode(),headers={'Content-Type':'application/json'})).status
    except urllib.error.HTTPError as e: return e.code
check('server rejects bad ids, bad data and stale versions',post({'id':'../etc','data':'AAAA'})==400 and post({'id':'0'*32,'data':'<script>'})==400 and post({'id':os.path.basename(files[0])[:-4],'data':'AAAA','version':'stale'})==409)
stateA=J('localStorage.getItem("sbb.v1")')
# device B: empty browser, joins with the code
fresh(); click('[data-act="begin"]'); time.sleep(.3); click('[data-act="settings"]'); time.sleep(.3)
useServer(setup)  # one paste: address + code
for _ in range(30):
    time.sleep(.3)
    if J('S.sync.last>0'): break
check('device B received A\'s session',J('S.sessions.some(x=>x.id==="u1"&&x.note==="keep me")'),J('JSON.stringify(S.sessions)')[:200])
J('document.querySelectorAll("dialog").forEach(d=>d.close());S.sessions=S.sessions.filter(x=>x.id!=="u1");S.sessions.push({id:"b1",date:Core.today(),start:"10:00",end:"",ms:600000,cat:S.categories[0].id,note:"from B",paperId:""});save();1')
check('B pushes its changes',J('syncNow(true)')==True)
# device A comes back with its old copy
J(f'localStorage.setItem("sbb.v1",{json.dumps(stateA)});1'); c.send('Page.reload')
for _ in range(30):
    time.sleep(.3)
    if J('typeof S!=="undefined" && S.sessions.some(x=>x.id==="b1")'): break
check('A gets B\'s new session and B\'s delete',J('S.sessions.some(x=>x.id==="b1") && !S.sessions.some(x=>x.id==="u1")'),J('JSON.stringify(S.sessions.map(x=>x.id))'))
J('S.sync={code:"ZZZZZZZZZZZZZZZZZZZZZZZZ",last:0};persist();1'); check('a different code sees nothing',J('syncNow(true).then(()=>S.sessions.length)')==1)
print('\nall passed' if not fails else '\nFAILED: '+', '.join(fails)); sys.exit(1 if fails else 0)
