"""Run with python3 pipeline/publish.py PRIVATE_ORIGIN PUBLIC_ORIGIN catalog.json. Token via stdin."""
import sys,json,urllib.request as http,getpass
private,public,path=sys.argv[1:]
assert private.startswith('https://') and public.startswith('https://') and private!=public
token=getpass.getpass('Service token: ')
class NoRedirect(http.HTTPRedirectHandler):
    def redirect_request(self,*args):return None
def call(site,body=None):
    headers={'x-radar':'sync','Content-Type':'application/json'}
    if site==private:headers['OAI-Sites-Authorization']='Bearer '+token
    req=http.Request(site.rstrip('/')+'/api/feed',body,headers)
    with http.build_opener(NoRedirect).open(req,timeout=30) as r:
        assert r.headers.get_content_type()=='application/json'
        return r.read()
data=open(path,'rb').read()
signed=call(private,data)
call(public,signed)
for site in (public,private):
    result=json.loads(call(site))
    assert result==json.loads(data)
    print(site,len(result['jobs']),result['checked'])
