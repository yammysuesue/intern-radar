"""Sign a public job catalog only in the private Actions job."""
import base64, hmac, json, os, time
from pathlib import Path
from urllib import request
from urllib.parse import urlsplit

def envelope(payload,key,stamp):
    body=json.dumps(payload,separators=(',',':'))
    digest=hmac.digest(key.encode(),f'{stamp}.{body}'.encode(),'sha256')
    return json.dumps(dict(body=body,stamp=stamp,sig=base64.b64encode(digest).decode())).encode()

class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self,*args):return None

def publish():
    public=os.environ['RADAR_PUBLIC'].rstrip('/')
    u=urlsplit(public)
    if u.scheme!='https' or not u.hostname.endswith('.chatgpt.site') or u.path or u.query:
        raise ValueError('Expected public Sites origin')
    url=public+'/api/feed'
    client=request.build_opener(NoRedirect)
    def current():
        with client.open(url,timeout=30) as r:return json.load(r)
    previous=json.loads(Path('previous.json').read_text())
    feed=json.loads(Path('catalog.json').read_text())
    if previous!=current():raise RuntimeError('Newer online catalog. Re-run before publishing.')
    if previous==feed:return
    key=os.environ['FEED_KEY']
    if not key:raise ValueError('Missing catalog signing key')
    data=envelope(feed,key,int(time.time()*1000))
    req=request.Request(url,data,headers={'Content-Type':'application/json','x-radar':'sync'})
    with client.open(req,timeout=30) as r:json.load(r)
    if current()!=feed:raise RuntimeError('Readback failed')
    print('Verified catalog:',len(feed['jobs']))
if __name__=='__main__':publish()
