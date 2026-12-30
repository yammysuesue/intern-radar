"""Discover candidates from public company boards. No credentials required."""
from concurrent.futures import ThreadPoolExecutor
import html, json, re, urllib.request, pathlib, datetime, sys
def text(s):
    return ' '.join(re.sub('<[^>]+>', ' ',html.unescape(html.unescape(s))).split())
RULES=json.loads((pathlib.Path(__file__).resolve().parents[1]/'app/biostat.json').read_text())
def has(rule,s):
    return bool(re.search(RULES[rule],s,re.I))
def core(title,duties):
    return has('title',title) and not has('excluded',duties) and not has('adjacent',title+' '+duties) and has('work',duties) and has('subject',duties)
from urllib.parse import urlsplit, parse_qs
from zoneinfo import ZoneInfo
from urllib.error import HTTPError

HERE=pathlib.Path(__file__).resolve().parent
boards=json.loads((HERE/'boards.json').read_text())
YEAR=sys.argv[1] if __name__=='__main__' and len(sys.argv)>1 else '2027'
TODAY=datetime.datetime.now(ZoneInfo('America/New_York')).date().isoformat()
def contains(pattern,s): return bool(re.search(pattern,s,re.I))
def season(s,year):
    # Graduation windows are not employment dates.
    s=re.sub(r'(?i)(?:graduat\w*|complet\w* (?:their |the |a )?degree|degree conferr\w*)[^.;\n]{0,100}','',s)
    return contains(r'\bsummer(?:\s+(?:of|internship|intern|program|start)){0,2}[\s,/-]*'+year+r'\b|\b'+year+r'\s+(?:global |spring/)?summer\b',s) or contains(r'\b(?:May|June?|July?)\b.{0,28}(?:through|to|[-–—])\s*(?:July?|Aug(?:ust)?|Sep(?:tember)?)\b.{0,15}'+year+r'|(?:10|12|twelve|ten)[ -]week.{0,50}(?:May|June)\s*(?:\d{1,2},?\s*)?'+year,s)
def usa(s):
    return bool(re.search(r'\b(?:United States|USA|U\.S\.A\.|US)\b|,\s*(?:AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)(?=$|[;, /])|\b(?:California|Massachusetts|New York|Texas|Illinois|New Jersey|North Carolina|Pennsylvania|Washington State)\b',s)) and not contains(r'canada only|remote.{0,8}(?:EU|UK) only|non-US only',s)
def classify(title):
    if not contains(r'\b(?:interns?|internships?|student researcher)\b',title):return
    if has('adjacent',title):return
    if has('title',title):return 1
    if contains(r'data scien|operations research|decision scien|product analytics|experimentation|causal inference|data analy',title):return 0
    if contains(r'\b(?:AI|ML|NLP|LLMs?)\b|machine learning|deep learning|computer vision|artificial intelligence|foundation models?|applied scien|research (?:scientist|engineer|intern)|generative ai',title):return 2
def duties(desc):
    part=re.split(r'(?i)responsibilities|what you.ll do|what you will be doing|position description|your role|your impact|the project|job description|job duties|your tasks',desc,maxsplit=1)
    return re.split(r'(?i)qualifications|requirements|what you.ll need|who you are|eligibility|skills required|candidate profile',part[-1],maxsplit=1)[0][:2500] if len(part)>1 else ''
def match(title,desc,location,year='2027'):
    cat=classify(title)
    if cat is None or not usa(location) or not season(title+' '+desc,year):return
    if cat==1 and (has('excluded',desc) or not core(title,duties(desc))):return
    if contains(r'undergraduates? only|master.s only|ph\.?d.{0,15}not eligible|ph\.?d required before|postdoctoral',desc):return
    if contains(r'(?:currently |must be )?enrolled in (?:a |an )?bachelor.{0,26}or master',desc) and not contains(r'(?:(?:enrolled|pursuing).{0,65}ph\.?d)',desc):return
    if not contains(r'Ph\.?D|doctoral student',title+' '+desc):return
    return cat
def get(url,body=None):
    req=urllib.request.Request(url,json.dumps(body).encode() if body else None,headers={'Content-Type':'application/json'} if body else {})
    with urllib.request.urlopen(req,timeout=15) as r:return r.read().decode(errors='replace')
def api(url,body=None):return json.loads(get(url,body))
def board(row):
    b,k,c=row['board'],row['source'],row['company']
    def item(t,l,url):return dict(company=c,title=t,loc=l,url=url,source=k)
    if k=='greenhouse':
        for j in api(f'https://boards-api.greenhouse.io/v1/boards/{b}/jobs')['jobs']:
            yield item(j['title'],j['location']['name'],j['absolute_url'])
    elif k=='lever':
        for j in api(f'https://api.lever.co/v0/postings/{b}?mode=json'):
            yield item(j['text'],j['categories'].get('location',''),j['hostedUrl'])
    elif k=='smart':
        for off in range(0,500,100):
            r=api(f'https://api.smartrecruiters.com/v1/companies/{b}/postings?limit=100&offset={off}&q=intern')
            for j in r['content']:
                l=j.get('location',{})
                yield item(j['name'],', '.join(filter(None,[l.get('city'),l.get('region'),l.get('country','').upper()])),f"https://jobs.smartrecruiters.com/{b}/{j['id']}")
            if off+100>=r['totalFound']:break
    elif k=='ashby':
        for j in api(f'https://api.ashbyhq.com/posting-api/job-board/{b}')['jobs']:
            if j.get('isListed',True):yield item(j['title'],j.get('location',''),j['jobUrl'])
    elif k=='workday':
        h,s=b.split('/');root='https://'+h+'.myworkdayjobs.com'
        for off in range(0,100,20):
            r=api(root+'/wday/cxs/'+h.split('.')[0]+'/'+s+'/jobs',dict(appliedFacets={},limit=20,offset=off,searchText='intern'))
            for j in r['jobPostings']:
                yield item(j['title'],j.get('locationsText',''),root+'/'+s+j['externalPath'])
            if off+20>=int(r.get('total',0)):break
def indexed(year):
    url=f'https://raw.githubusercontent.com/SimplifyJobs/Summer{year}-Internships/dev/.github/scripts/listings.json'
    for j in api(url):
        if j.get('active') and 'Summer '+year in j['terms'] and j.get('is_visible',True):
            yield dict(company=j['company_name'],title=j['title'],loc='; '.join(j['locations']),url=j['url'],source='index')
def code(url):
    p=urlsplit(url);q=parse_qs(p.query)
    return q.get('gh_jid',[p.path.rstrip('/').split('/')[-1].split('_')[-1]])[0].lower()
def key(url):
    p=urlsplit(url);i=code(url)
    if re.fullmatch(r'\d{7,}',i):return i
    return p.hostname+':'+(i if i and i not in ('jobs','job','search','apply') else p.path+'?'+p.query)
def detail(url):
    p=urlsplit(url)
    if p.scheme!='https' or not p.hostname or p.username or p.port or not re.fullmatch(r'[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}',p.hostname):raise ValueError('Invalid source')
    if p.hostname.endswith('.myworkdayjobs.com') and '/job/' in p.path:
        site,slug=p.path.split('/job/',1)
        j=api('https://'+p.hostname+'/wday/cxs/'+p.hostname.split('.')[0]+'/'+site.split('/')[-1]+'/job/'+slug)['jobPostingInfo']
        return j['title'],text(j['jobDescription']),j.get('location',''),j.get('canApply') is True,j.get('startDate',''),j.get('endDate','') or ''
    b=get(url)
    s=text(re.sub(r'(?is)<(script|style).*?</(script|style)>','',b))
    title=re.search(r'(?is)<h1\b[^>]*>(.*?)</h1>',b)
    dt=re.search(r'(?:published_at":"|itemprop="datePosted" content=")(20\d\d-\d\d-\d\d)',b)
    apply=contains(r'(?is)<(?:a|button)\b[^>]*>\s*(?:<[^>]+>\s*){0,4}(?:apply\b|i.m interested)|apply for this job.{0,90}required field',b)
    return text(title[1]) if title else '',s,'',apply,dt[1] if dt else '',''
def salary(s):
    """Only extract clearly denominated USD rates with a single unambiguous range."""
    def period(value):
        x=value.lower()
        if re.search(r'hour|/hr\b|p/h',x):return 'hr'
        if re.search(r'month|/mo\b',x):return 'mo'
        if re.search(r'annual|year|/yr\b',x):return 'yr'
    number=r'\d+(?:,\d{3})*(?:\.\d+)?'
    pair=re.compile(r'\$\s*('+number+r')(?:\s*(?:[-–—]|to|and)\s*\$?\s*('+number+r'))?\s*(?:USD)?\s*((?:per |/|an |a )?(?:hour(?:ly)?|hr|p/h|month(?:ly)?|mo\b|year(?:ly)?|yr\b|annually))?',re.I)
    rates=set()
    for m in pair.finditer(s):
        context=s[max(0,m.start()-90):m.start()].lower()
        if re.search(r'bonus|stipend|reimburse|relocation|equity|raised|revenue|million|billion',context[-38:]):continue
        unit=period(m[3] or '') or period(context)
        if not unit or (not m[3] and not re.search('pay|salary|rate|wage|compensation',context)):continue
        a,b=[float(x.replace(',','')) for x in (m[1],m[2] or m[1])]
        low,high={'hr':(7,500),'mo':(500,30000),'yr':(15000,600000)}[unit]
        if not low<=a<=b<=high:continue
        fmt=lambda v:f'{v:,.2f}'.removesuffix('.00')
        rates.add('$'+fmt(a)+('–'+fmt(b) if a!=b else '')+'/'+unit)
    if len(rates)==1:return {'pay':rates.pop()}
    if len(rates)>1:return {'pay':'Check pay details','payNote':'Multiple published rates. Confirm your location and level on the official posting.'}
    return {}

def verify(j):
    old=j.get('id')
    try:t,s,l,can,dt,end=detail(j['url'])
    except Exception as e:
        if old and isinstance(e,HTTPError) and e.code==410:return dict(j,closed=True)
        return dict(j,review=True,reason=type(e).__name__)
    if end and end<=TODAY or contains(r'no longer accepting applications|this job (?:has expired|is no longer available)|position has been filled',s):
        return dict(j,closed=True)
    if not can or len(s)<240 or not t or not contains(r'ph\.?d|doctoral',s+' '+t):
        return dict(j,review=True,reason='Check current posting, enrollment and Apply control')
    pay=salary(s) if not j.get('pay') else {}
    j={**j,**pay}
    c=match(t,s,l or j['loc'],YEAR)
    if old:
        if j.get('review'):
            if j.get('reviewSource')=='availability' and c==j['cat'] and not has('excluded',s):
                for field in ('review','reviewSource','reason','unverifiedSince'):j.pop(field,None)
            return j
        if c!=j['cat']:return dict(j,review=True,reason='Recheck responsibilities or term')
        return j
    if c is None:return dict(j,review=True,reason='Eligibility, duties or dates need review')
    # Third-party leads, ambiguous titles and biostatistics always require a human decision.
    direct=contains(r'\b(?:AI|ML|NLP|LLM)\b|machine learning|deep learning|computer vision|data scien',t)
    student=contains(r'(?:currently (?:enrolled|pursuing)|working toward|pursuing a).{0,45}ph\.?d|ph\.?d students?',s)
    if not (direct and c!=1 and student and usa(l or s[:420]) and j['source'] in ('greenhouse','lever','smart','workday') and season(t,YEAR) and not contains(r'citizenship required|permanent resident|must be a U.S. citizen|graduat\w+ (?:date )?(?:before|by) 2027',s)):
        return dict(j,review=True,reason='Manual role or eligibility check',evidence=duties(s)[:180])
    return dict(id='post-'+str(code(j['url'])),cat=c,company=j['company'],title=t,loc=l or j['loc'],url=j['url'],season='Summer '+YEAR,found=TODAY,date=dt,degree='PhD eligible',info='Doctoral students eligible. Check the posting for graduation and location restrictions.',deadline='',**pay)

def collect(source):
    posts=[]
    try:
        for j in board(source):
            if classify(j['title']) is not None:posts.append(j)
        return posts,'ok'
    except Exception as e:
        return posts,str(getattr(e,'code',type(e).__name__))

def discover(year):
    leads={}
    report=[]
    try:
        for j in indexed(year):
            if classify(j['title']) is not None and usa(j['loc']):
                leads[key(j['url'])]=j
        report.append(dict(source='index',board='SimplifyJobs',status='ok',leads=len(leads)))
    except Exception as e:
        report.append(dict(source='index',board='SimplifyJobs',status=type(e).__name__))
    sources=[t for t in boards if t['source']!='index']
    with ThreadPoolExecutor(5) as pool:
        for src,(jobs,status) in zip(sources,pool.map(collect,sources)):
            report.append(dict(**src,status=status,leads=len(jobs)))
            for j in jobs:
                if j.get('url','').startswith('https://'):
                    leads[key(j['url'])]=j
    return leads,report

def merge(base,results):
    outcome={key(j['url']):j for j in base['jobs']}
    pending=[]
    for j in results:
        k=key(j['url'])
        if j.get('review'):
            pending.append(j)
            if k in outcome:
                old=outcome[k].copy()
                if old.get('review'):continue
                since=old.setdefault('unverifiedSince',TODAY)
                age=(datetime.date.fromisoformat(TODAY)-datetime.date.fromisoformat(since)).days
                if age>=3:
                    old['review']=True
                    old['reason']=j.get('reason') or 'Verify posting availability'
                    old['reviewSource']='availability'
                outcome[k]=old
        elif j.get('closed') and k not in outcome:continue
        else:
            j.pop('unverifiedSince',None)
            outcome[k]=j
    jobs=list(outcome.values())
    if len(set(j['id'] for j in jobs))!=len(jobs):raise ValueError('Duplicate ID')
    return dict(checked=TODAY,jobs=jobs),pending

def run():
    import os
    origin=os.environ.get('RADAR_PUBLIC','').rstrip('/')
    base=api(origin+'/api/feed') if origin else json.loads((HERE.parent/'app/jobs.json').read_text())
    leads,report=discover(YEAR)
    pathlib.Path('sources.json').write_text(json.dumps(report,indent=1))
    old={key(j['url']):j for j in base['jobs']}
    new=[j for k,j in leads.items() if k not in old and (usa(j['loc']) or j['source']=='workday')]
    new.sort(key=lambda j:(not season(j['title'],YEAR),not contains(r'Ph\.?D',j['title'])))
    # Bounded official-page requests. Index data is discovery-only.
    todo=[j for j in old.values() if j['season']=='Summer '+YEAR and not j.get('closed')]
    direct=[j for j in new if j['source']!='index']
    with ThreadPoolExecutor(4) as pool:
        checked=list(pool.map(verify,todo+direct[:180]))
    if sum(r['status']=='ok' for r in report)<10:raise RuntimeError('Nothing reachable')
    merged,queue=merge(base,checked)
    if sum(1 for j in merged['jobs'] if not j.get('closed') and not j.get('review'))<.75*sum(1 for j in old.values() if not j.get('closed') and not j.get('review')):
        raise RuntimeError('Large drop in coverage. Inspect source report before publishing.')
    queue+=direct[180:]+[j for j in new if j['source']=='index']
    for name,data in [('catalog',merged),('candidates',queue),('previous',base)]:
        pathlib.Path(name+'.json').write_text(json.dumps(data,indent=1))
    print('Sources OK:',sum(r['status']=='ok' for r in report),'Review:',len(queue),'Catalog:',len(merged['jobs']))

if __name__=='__main__':run()
