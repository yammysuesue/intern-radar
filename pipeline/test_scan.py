from scan import match
assert match('AI Intern Summer 2027','PhD students','Boston, MA')==2
assert match('Biostatistics Internship Summer 2027','Responsibilities: Develop statistical methods for clinical trials. Qualifications: MS / PhD','Remote, US')==1
assert match('Data Science Intern Summer 2027','PhD','Chicago, IL')==0
assert match('Data Science Intern Summer 2027','PhD','Toronto, Canada') is None
assert match('Data Science Intern Summer 2027','Bachelor only','Boston, MA') is None
assert match('Data Science Intern Summer 2026','PhD','Boston, MA') is None
assert match('Data Science Intern Summer 2027','PhD','Remote') is None
from scan import core
for title in ['Pharmacometrics Intern','PK/PD Biostatistics Intern','Statistical Programming Intern','Clinical Pharmacology Intern','Bioinformatics Intern']:
    assert not core(title,'Develop statistical methods for clinical trials')
assert not core('Biostatistics Intern','PhD in biostatistics')
assert match('Biostatistics Intern Summer 2027','Responsibilities: Automate reports. Qualifications: PhD, ability to design clinical trials','Boston, MA') is None
assert core('Statistics Summer Intern','Design clinical trials and run simulations.')
import json,pathlib
jobs=json.loads((pathlib.Path(__file__).parent.parent/'app/jobs.json').read_text())['jobs']
for j in jobs:
    if j['cat']==1:assert core(j['title'],j.get('duties',''))== (not j.get('review',False)), j['title']
from scan import season, classify, usa, key
assert not season("Expected graduation December 2027 or spring/summer 2028", "2027")
assert not season("Expected graduation in summer 2027", "2027")
for s in ("May 24 – August 13, 2027","June through August 2027","12-week internship beginning June 2027","2027 Global Summer Internship Program","Summer of 2027"):
    assert season(s,'2027'),s
for t in ['Statistical Research Intern','Clinical Trial Methodology Intern','Statistician Intern','Statistical Sciences Intern']:
    assert classify(t)==1
for t in ['Decision Scientist Intern','Product Analytics Intern','Experimentation Intern','Causal Inference Intern']:
    assert classify(t)==0
for t in ['Research Scientist Intern','Applied Science Intern','Research Engineer Intern','NLP Intern','Computer Vision Intern','Generative AI Intern','Foundation Models Intern','Deep Learning Intern']:
    assert classify(t)==2
assert not usa('Remote worldwide, Canada only')
assert not usa('Toronto, ON')
assert key('https://job-boards.greenhouse.io/x/jobs/12345678?gh_src=source')==key('https://example.com/jobs?gh_jid=12345678')
from scan import merge,boards
assert len({i['company'] for i in boards})>=300
old=jobs[0]
result,pending=merge({'jobs':[old]},[dict(old,review=True,reason='HTTPError')])
assert not result['jobs'][0].get('review') and len(pending)==1
assert result['jobs'][0]['id']==old['id']
assert match('Machine Learning Intern Summer 2027','Currently enrolled in a Bachelor’s or Master’s degree program. Return to school in the fall or enroll in the next program (MS, PhD).','Newark, CA') is None
from sync import envelope
import base64, hmac
msg=json.loads(envelope({'jobs':[old]},'test-only',123))
assert hmac.compare_digest(base64.b64decode(msg['sig']),hmac.digest(b'test-only',('123.'+msg['body']).encode(),'sha256'))
from scan import salary
assert salary('Hourly rate: $35.34 – $41.20 per hour')['pay']=='$35.34–41.20/hr'
assert salary('Base salary $8,000 - $10,000 USD per month')['pay']=='$8,000–10,000/mo'
assert salary('Annual base salary is $100,000')['pay']=='$100,000/yr'
assert not salary('Our company raised $50 million. Relocation stipend $800/month')
assert not salary('Monthly salary $150,000')
assert 'payNote' in salary('Seattle $56/hr and San Jose $61/hr')

# Subject fit is independent of the availability or work authorization review.
assert core('Biostatistics Summer Internship', 'Analyze biomedical data with a faculty mentor and review an oncology trial protocol.')
assert core('Biostatistics Intern', 'Perform statistical analysis with SAS and validate clinical data.')
assert core('Biostatistics Summer Intern', 'Develop and test statistical methods for survival analysis and clinical trials.')
assert core('Grad Intern, Biostatistics', 'Work with a statistician on the design and analysis of clinical trials.')
assert not core('Statistical Programming Intern', 'Automate SDTM and analyze biomedical data.')
assert not core('Biostatistics Intern', 'Analyze biomedical data. US persons only.')
from unittest.mock import patch
from scan import verify
bio = dict(old, cat=1, title='Biostatistics Summer Intern', duties='Analyze biomedical data.', loc='Boston, MA')
details = ('Biostatistics Summer Intern 2027', 'Responsibilities: Analyze biomedical data. Qualifications: PhD. ' + 'Clinical research. '*15, 'Boston, MA', True, '', '')
with patch('scan.detail', return_value=details):
    assert verify(dict(bio, review=True, reason='Confirm CPT eligibility'))['review']
    assert 'review' not in verify(dict(bio, review=True, reviewSource='availability', reason='HTTPError'))
