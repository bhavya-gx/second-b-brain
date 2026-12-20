"""Minimal Chrome DevTools Protocol client over a stdlib websocket."""
import socket,base64,os,json,struct,urllib.request,time
class CDP:
    def __init__(self,port):
        tabs=json.load(urllib.request.urlopen(f'http://127.0.0.1:{port}/json'))
        page=[t for t in tabs if t['type']=='page'][0]
        url=page['webSocketDebuggerUrl']; host,path=url[5:].split('/',1)
        h,p=host.split(':'); self.s=socket.create_connection((h,int(p)))
        key=base64.b64encode(os.urandom(16)).decode()
        self.s.sendall(f'GET /{path} HTTP/1.1\r\nHost: {host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n'.encode())
        buf=b''
        while b'\r\n\r\n' not in buf: buf+=self.s.recv(4096)
        self.buf=buf.split(b'\r\n\r\n',1)[1]; self.id=0; self.events=[]
    def _read(self,n):
        while len(self.buf)<n:
            c=self.s.recv(1<<20)
            if not c: raise EOFError
            self.buf+=c
        d,self.buf=self.buf[:n],self.buf[n:]; return d
    def _frame(self):
        msg=b''
        while True:
            b1,b2=self._read(2); ln=b2&127
            if ln==126: ln=struct.unpack('>H',self._read(2))[0]
            elif ln==127: ln=struct.unpack('>Q',self._read(8))[0]
            msg+=self._read(ln)
            if b1&0x80: return msg
    def send(self,method,params=None):
        self.id+=1; data=json.dumps({'id':self.id,'method':method,'params':params or {}}).encode()
        hdr=bytearray([0x81]); mask=os.urandom(4); n=len(data)
        if n<126: hdr.append(0x80|n)
        elif n<65536: hdr.append(0x80|126); hdr+=struct.pack('>H',n)
        else: hdr.append(0x80|127); hdr+=struct.pack('>Q',n)
        self.s.sendall(bytes(hdr)+mask+bytes(b^mask[i%4] for i,b in enumerate(data)))
        want=self.id
        while True:
            m=json.loads(self._frame())
            if m.get('id')==want:
                if 'error' in m: raise RuntimeError(m['error'])
                return m.get('result',{})
            self.events.append(m)
    def poll(self,timeout=0.0):
        self.s.settimeout(timeout)
        try:
            while True: self.events.append(json.loads(self._frame()))
        except (socket.timeout,BlockingIOError): pass
        finally: self.s.settimeout(None)
    def js(self,expr):
        r=self.send('Runtime.evaluate',{'expression':expr,'awaitPromise':True,'returnByValue':True})
        if 'exceptionDetails' in r: raise RuntimeError(r['exceptionDetails'])
        return r['result'].get('value')
