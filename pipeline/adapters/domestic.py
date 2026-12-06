"""Official European domestic sources. No keys, challenge bypasses, images or articles.
Only factual fields are normalized; raw responses stay in memory. Season IDs are explicit.
"""
from __future__ import annotations
import html, json, re
from datetime import datetime, timezone
from urllib.parse import urljoin, urlparse, parse_qs
from zoneinfo import ZoneInfo
from bs4 import BeautifulSoup
import requests
from core.http import Polite
from core.schema import Match, PlayerLine, minutes
from core.validator import log_error

SEASON = '2026-27'
SNAPSHOTS = {'eu_bsl': '공식 사이트 접근 차단', 'eu_lnb': '공식 사이트 접근 차단',
             'eu_bbl': '공개 기록 API 인증 필요·robots 수집 금지'}

def txt(node):
    return node.get_text(' ', strip=True) if node else ''

def integer(v):
    if v is None or str(v).strip() in ('', '-', '—'): return None
    return int(str(v).strip())

def pair(v):
    m = re.fullmatch(r'\s*(\d+)\s*[/:-]\s*(\d+)\s*', str(v))
    if not m: raise ValueError('invalid shooting/score pair')
    return [int(m[1]), int(m[2])]

def local_date(day, clock, fmt, zone):
    return datetime.strptime(day+' '+clock, fmt+' %H:%M').replace(tzinfo=ZoneInfo(zone)).isoformat()

def flight(soup):
    chunks = []
    for script in soup.select('script'):
        m = re.fullmatch(r'self\.__next_f\.push\((.*)\)', script.get_text(), re.S)
        if m:
            a = json.loads(m[1])
            if len(a) > 1 and isinstance(a[1], str): chunks.append(a[1])
    return ''.join(chunks)

def embedded(text, key):
    for m in re.finditer('"'+re.escape(key)+'":', text):
        try:
            val = json.JSONDecoder().raw_decode(text[m.end():].lstrip())[0]
            if isinstance(val, (dict, list)): return val
        except ValueError: pass
    raise ValueError('missing embedded '+key)

class Official:
    key = label = page = list_page = ''
    full_schedule = True
    def __init__(self, season=SEASON, http=None):
        if season != SEASON: raise ValueError('Official competition IDs verified only for '+SEASON)
        self.season, self.http = season, http or Polite()
        self.report = {'source': self.label, 'season': season, 'scope': 'season' if self.full_schedule else 'recent',
                       'finished': 0, 'attempted': 0, 'errors': 0, 'ok': False, 'matchIds': []}

    def fetch(self, url):
        for attempt in range(2):
            try:
                r = self.http.get(url, check_robots=True)
            except (requests.Timeout, requests.ConnectionError) as e:
                if attempt or isinstance(e, requests.exceptions.SSLError): raise
                continue
            if not attempt and r.status_code in (502,503,504) and not r.headers.get('cf-mitigated') and 'Just a moment' not in r.text:
                continue
            break  # at most one retry; every attempt still checks robots and waits
        r.raise_for_status()
        # All seven verified endpoints use UTF-8, some incorrectly omit the HTTP charset.
        r.encoding = 'utf-8-sig'
        if r.headers.get('cf-mitigated') == 'challenge' or '<title>Just a moment' in r.text:
            raise PermissionError('source challenge; retaining existing data')
        return r

    def soup(self, url): return BeautifulSoup(self.fetch(url).text, 'html.parser')
    def mid(self, gid): return f'{self.key}-{self.season}-{gid}'
    def make(self, g, players, periods=None):
        return Match(sport='basketball', source=self.key, league='eu_'+self.key, season=self.season,
                     match_id=self.mid(g['id']), match_date=g['date'], home_team=g['home'], away_team=g['away'],
                     score={'home':g['hs'],'away':g['as'],'periods':periods or []}, competition=self.label,
                     round=str(g.get('round','')), source_page=self.list_page or self.page, players=players)
    def run(self, synced, max_games=80):
        out=[]
        try:
            games=self.schedule()
            unique={str(g['id']):g for g in games}
            games=sorted(unique.values(),key=lambda g:g['date'],reverse=True)
            start,end=datetime(2026,7,1,tzinfo=timezone.utc),datetime(2027,7,1,tzinfo=timezone.utc)
            for g in games:
                dt=datetime.fromisoformat(g['date'].replace('Z','+00:00'))
                if dt.tzinfo is None or not start<=dt<end or dt>=datetime.now(timezone.utc):
                    raise ValueError('schedule season/date mismatch')
            self.report.update(finished=len(games),matchIds=[self.mid(g['id']) for g in games],ok=True)
            self.report['teamNames']={self.mid(g['id']):[g['home'],g['away']] for g in games if 'home' in g and 'away' in g}
            if not games: raise ValueError('no finished league games discovered')
            consecutive_errors=0
            for g in games:
                if self.mid(g['id']) in synced: continue
                if self.report['attempted']>=max_games: break
                self.report['attempted']+=1
                try:
                    out.append(self.collect(g))
                    consecutive_errors=0
                except Exception as e:
                    self.report['errors']+=1
                    consecutive_errors+=1
                    log_error(self.key,self.mid(g['id']),f'{type(e).__name__}: {e}'[:250])
                    print(self.key,self.mid(g['id']),f'{type(e).__name__}: {e}'[:250],flush=True)
                    if isinstance(e,PermissionError) or (isinstance(e,requests.HTTPError) and e.response.status_code in (401,403,429)):
                        self.report['ok']=False; break
                    if consecutive_errors>=3:
                        self.report['ok']=False; break
                if self.report['attempted']%10==0:
                    print(self.key,'progress',self.report['attempted'],'errors',self.report['errors'],flush=True)
        except Exception as e:
            self.report.update(ok=False,errors=self.report['errors']+1)
            log_error(self.key,'schedule',f'{type(e).__name__}: {e}'[:250])
        print(self.key,json.dumps({k:v for k,v in self.report.items() if k not in ('matchIds','teamNames')},ensure_ascii=False),flush=True)
        return out

class LBA(Official):
    key,label,page='lba','LBA 공식 기록','https://www.legabasket.it/'
    calendar=page+'api/championships/get-championships-calendar-by-id?id=602'
    list_page=calendar
    def schedule(self):
        first=self.fetch(self.calendar).json()
        if first['competition']['year']!=2026 or first['competition']['serie_code']!='A1': raise ValueError('wrong LBA season/division')
        current=max(d['event_serial'] for d in first['filters']['days'] if d['focus_on'])
        games=[]
        for day in first['filters']['days']:
            if day['event_serial']>current:continue
            data=first if day['focus_on'] else self.fetch(self.calendar+'&d='+day['code']).json()
            for x in data['matches']:
                if str(x['game_status'])!='2':continue
                games.append(dict(id=x['id'],date=x['match_datetime'],home=x['h_team_name'],away=x['v_team_name'],
                                  hs=x['home_final_score'],**{'as':x['visitor_final_score']},round=x['day_serial'],
                                  url=self.page+'api/championships/get-championships-matches-scores-by-id?id='+str(x['id'])))
        return games
    def collect(self,g): return self.parse(g,self.fetch(g['url']).json())
    def parse(self,g,j):
        players=[]
        mapping={'pts':'pun','fg2m':'t2_r','fg2a':'t2_t','fg3m':'t3_r','fg3a':'t3_t','ftm':'tl_r','fta':'tl_t',
                 'oreb':'rimbalzi_o','dreb':'rimbalzi_d','reb':'rimbalzi_t','ast':'ass','stl':'palle_r','blk':'stoppate_dat','tov':'palle_p','pf':'falli_c'}
        for side,k in [('home','ht'),('away','vt')]:
            for x in j['scores'][k]['rows']:
                st={a:integer(x.get(b)) for a,b in mapping.items()};st['min']=round(x['sec']/60,2)
                if not st['min'] and not st['pts']:continue
                players.append(PlayerLine(side,x['player_name']+' '+x['player_surname'],str(x['player_num']),str(x['sf'])=='1',str(x['player_id']),st))
        # `quarters` contains filter labels, NOT scores. Do not invent period totals.
        return self.make(g,players)

class VTB(Official):
    key,label,page='vtb','VTB 공식 통계 · Infobasket','https://vtb-league.com/'
    base='https://org.infobasket.su'
    list_page='https://vtb-league.com/en/calendar/'
    def schedule(self):
        out=[]
        for x in self.fetch(self.base+'/Comp/GetCalendar/?comps=55613&format=json').json():
            if x['GameStatus']!=1:continue
            out.append(dict(id=x['GameID'],date=local_date(x['GameDate'],x['GameTimeMsk'],'%d.%m.%Y','Europe/Moscow'),
                            home=x['CompTeamNameAen'],away=x['CompTeamNameBen'],hs=x['ScoreA'],**{'as':x['ScoreB']},
                            round=x['GameNumber'],home_id=x['TeamAid'],away_id=x['TeamBid'],
                            url=self.base+f"/Widget/GameBoxScore/{x['GameID']}?format=json"))
        return out
    def collect(self,g):return self.parse(g,self.fetch(g['url']).json())
    def parse(self,g,j):
        if str(j['GameID'])!=str(g['id']):raise ValueError('wrong VTB game')
        players=[]
        fields={'pts':'Points','fg2m':'Goal2','fg2a':'Shot2','fg3m':'Goal3','fg3a':'Shot3','ftm':'Goal1','fta':'Shot1',
                'oreb':'OffRebound','dreb':'DefRebound','reb':'Rebound','ast':'Assist','stl':'Steal','blk':'Blocks','tov':'Turnover','pf':'Foul'}
        for t in j['Teams']:
            side='home' if t['TeamID']==g['home_id'] else 'away' if t['TeamID']==g['away_id'] else None
            if not side or t['Score']!=g['hs' if side=='home' else 'as']:raise ValueError('VTB team/score mismatch')
            for x in t['Players']:
                if not x.get('Seconds'):continue
                # Infobasket serializes zero counters as null; shot pairs confirm this convention.
                st={a:int(x[b] or 0) for a,b in fields.items()};st['min']=round(x['Seconds']/60,2)
                players.append(PlayerLine(side,x['FirstNameEn']+' '+x['LastNameEn'],str(x['DisplayNumber']),x['IsStart'],str(x['PersonID']),st))
        return self.make(g,players)

class LKL(Official):
    key,label,page='lkl','LKL 공식 기록','https://lkl.lt/rezultatai'
    months={'sausio':1,'vasario':2,'kovo':3,'balandžio':4,'gegužės':5,'birželio':6,'liepos':7,'rugpjūčio':8,'rugsėjo':9,'spalio':10,'lapkričio':11,'gruodžio':12}
    def schedule(self):
        first=self.soup(self.page);holder=first.select_one('[data-championship="lkl"].results-holder')
        if not holder:raise ValueError('LKL result list missing')
        selected=first.select_one('#season-lkl option[selected]')
        if '2026-2027' not in txt(selected):raise ValueError('wrong LKL season')
        # Pagination of the LKL pane only; KMT cup is a separate pane on the same page.
        pane=holder.find_parent(class_='tab-c-ins')
        urls=[None]; visited={self.page,self.page+'?page=1'}
        out=[]
        for u in urls:
            soup=first if u is None else self.soup(u)
            h=soup.select_one('[data-championship="lkl"].results-holder');day=None
            if not h or h.get('data-season')!=holder.get('data-season'):raise ValueError('LKL pagination season mismatch')
            for link in h.find_parent(class_='tab-c-ins').select('a[href]'):
                target=link['href']
                if '?page=' in target and target not in visited:
                    if urlparse(target).netloc!='lkl.lt' or not target.startswith(self.page+'?'):raise ValueError('unexpected pagination origin')
                    visited.add(target);urls.append(target)
                    if len(urls)>50:raise ValueError('LKL pagination limit exceeded')
            for child in h.find_all(recursive=False):
                m=re.search(r'(\d{4}) m\. (\w+) (\d+) d\.',txt(child))
                if m:day=f'{m[1]}-{self.months[m[2]]:02}-{int(m[3]):02}'
                if 'result-item' not in child.get('class',[]):continue
                a=child.select_one('a[href*="/rungtynes/"]')
                if not a:continue
                scores=pair(txt(a));teams=child.select('.battle-row a[href*="/komandos/"]')
                gid=a['href'].rsplit('/',1)[-1]
                out.append(dict(id=gid,date=local_date(day,txt(child.select_one('.location > div')),'%Y-%m-%d','Europe/Vilnius'),
                                home=teams[0].select_one('img')['alt'],away=teams[1].select_one('img')['alt'],
                                home_slug=teams[0]['href'].rsplit('/',1)[-1],away_slug=teams[1]['href'].rsplit('/',1)[-1],
                                hs=scores[0],**{'as':scores[1]},url=f'https://lkl.lt/api/livestream/boxscore/{gid}'))
        return out
    def team_periods(self,g,j):
        ts=list(j['gameStatistics'].values())
        h=next((x for x in ts if x['points']==g['hs']),None)
        a=next((x for x in ts if x['points']==g['as']),None)
        if not h or not a or g['hs']==g['as']:raise ValueError('LKL team/final score mismatch')
        return h['quarter_scores'],a['quarter_scores']
    def complete_periods(self,h,a):
        keys=sorted(h,key=int)
        return len(keys)>=4 and keys==[str(i) for i in range(1,len(keys)+1)] and set(keys)==set(a)
    def collect(self,g):
        j=self.fetch(g['url']).json();h,a=self.team_periods(g,j)
        pbp=None if self.complete_periods(h,a) else self.fetch(f"https://lkl.lt/api/livestream/play-by-play/{g['id']}").json()
        return self.parse(g,j,pbp)
    def parse(self,g,j,pbp=None):
        players=[]
        for side in ['home','away']:
            for x in j['boxscore'][side]['players']:
                val=lambda k:x.get(k,{}).get('value')
                st={a:integer(val(b)) for a,b in {'pts':'points','oreb':'offensive_rebounds','dreb':'defensive_rebounds','reb':'total_rebounds','ast':'assists','stl':'steals','blk':'blocks','tov':'turnovers','pf':'fouls'}.items()}
                st['min']=minutes(val('time'))
                if not st['min'] and not st['pts']:continue
                for pre,key in [('fg2','fg2'),('fg3','fg3'),('ft','ft')]:st[pre+'m'],st[pre+'a']=pair(val(key))
                players.append(PlayerLine(side,val('name'),str(val('jersey')),x['is_starter'],x['slug'],st))
        # Team-key order is not a home/away contract. Match quarter sums to distinct final scores.
        h,a=self.team_periods(g,j)
        if self.complete_periods(h,a):
            periods=[[h[k],a[k]] for k in sorted(h,key=int)]
        else:
            # The official boxscore for 11631 omits home Q1–Q3. Recover only from
            # explicit start/end scores in the official play-by-play, never zero-fill.
            if not pbp or pbp['quarters'].get('overtime') or set(pbp['quarters']['regular'])!={'1','2','3','4'}:
                raise ValueError('LKL periods incomplete')
            periods=[];previous=[0,0]
            for k in ('1','2','3','4'):
                rows=pbp['quarters']['regular'][k]
                def boundary(sub):
                    scores={tuple(r['score'][s] for s in ('home','away')) for r in rows if r['type']=='period' and r['subtype']==sub}
                    if len(scores)!=1:raise ValueError('LKL period boundary missing or ambiguous')
                    return list(scores.pop())
                if boundary('start')!=previous:raise ValueError('LKL play-by-play discontinuity')
                end=boundary('end');delta=[end[i]-previous[i] for i in range(2)]
                if any(v<0 for v in delta) or any(k in d and d[k]!=delta[i] for i,d in enumerate((h,a))):
                    raise ValueError('LKL period sources disagree')
                periods.append(delta);previous=end
            if previous!=[g['hs'],g['as']]:raise ValueError('LKL play-by-play final score mismatch')
        return self.make(g,players,periods)

class ABA(Official):
    key,label,page='aba','ABA 공식 기록','https://www.aba-liga.com/calendar/'
    def schedule(self):
        return self.parse_schedule(self.soup(self.page))
    def parse_schedule(self,s):
        if '2026/27' not in txt(s.select_one('#season option[selected]')):raise ValueError('wrong ABA season')
        out=[]
        for row in s.select('tr'):
            a=row.select_one('a[href*="/Boxscore/"]');sc=row.select_one('.scoretable');dt=txt(row.select_one('.locationtable'))
            if not a or not re.fullmatch(r'\d+\s*:\s*\d+',txt(sc)):continue
            m=re.search(r'(\d{2}\.\d{2}\.\d{4})\s+(\d{2}:\d{2})',dt)
            if not m:continue
            # The club name "Igokea m:tel" contains a colon. Only the spaced colon separates clubs.
            names=re.split(r'\s+:\s+',txt(row.select_one('.hidden-xs a')))
            if len(names)!=2 or any(not x.strip() for x in names):raise ValueError('ABA team pair missing or ambiguous')
            hs,away=pair(txt(sc));parts=a['href'].split('/match/')[1].split('/')
            if parts[1:3]!=['26','1']:continue
            out.append(dict(id=parts[0],date=local_date(m[1],m[2],'%d.%m.%Y','Europe/Belgrade'),home=names[0].strip(),away=names[1].strip(),hs=hs,**{'as':away},url=a['href']))
        return out
    def collect(self,g):return self.parse(g,self.soup(g['url']))
    def parse(self,g,s):
        tables=s.select('table.match_boxscore_team_table')
        if len(tables)!=2 or 'game finished' not in txt(s).lower():raise ValueError('ABA game not final/boxscore missing')
        players=[]
        mapping={'pts':3,'fg2m':5,'fg2a':6,'fg3m':8,'fg3a':9,'ftm':11,'fta':12,'dreb':14,'oreb':15,'reb':16,'ast':17,'stl':18,'tov':19,'blk':20,'pf':22}
        for side,t in zip(['home','away'],tables):
            for r in t.select('tr'):
                c=r.find_all('td',recursive=False);a=r.select_one('a[href*="/player/"]')
                if not a or len(c)!=29:continue
                st={k:integer(txt(c[i])) for k,i in mapping.items()};st['min']=minutes(txt(c[2]))
                if not st['min'] and not st['pts']:continue
                players.append(PlayerLine(side,txt(c[1]).replace('*','').strip(),txt(c[0]),'*' in txt(c[1]),a['href'].split('/player/')[1].split('/')[0],st))
        periods=[pair(txt(c)) for c in s.select('#match_cetrtine_rezultat tr')[-1].select('td')]
        return self.make(g,players,periods)

class Israel(Official):
    key,label,page='isr','이스라엘 위너리그 공식 기록','https://basket.co.il/'
    list_page=page+'games.asp'
    def schedule(self):
        out=[]
        for group in self.fetch(self.page+'pbp/json/games_all.json').json():
            for x in group['games']:
                # 5 = league. 10 = Winner Cup, 34 = Super Cup: intentionally excluded.
                if x['game_type']!=5 or x['game_year']!=2027 or not x['score_team1'] or not x['score_team2']:continue
                date=local_date(x['game_date_txt'],x['game_time'],'%d/%m/%Y','Asia/Jerusalem')
                # The source's isLive flag remains 1 on completed games; use previous local dates + final table.
                if datetime.fromisoformat(date).date()>=datetime.now(ZoneInfo('Asia/Jerusalem')).date():continue
                out.append(dict(id=x['id'],date=date,home=html.unescape(x['team_name_eng_1']),away=html.unescape(x['team_name_eng_2']),
                                hs=x['score_team1'],**{'as':x['score_team2']},round=x['GN'],url=self.page+f"game-zone.asp?GameId={x['id']}"))
        return out
    def collect(self,g):return self.parse(g,self.soup(g['url']))
    def parse(self,g,s):
        tables=[t for t in s.select('table.stats_tbl') if t.select('a[href*="player.asp?PlayerId="]')]
        if len(tables)!=2:raise ValueError('Israel player tables missing')
        players=[]
        for side,t in zip(['home','away'],tables):
            for r in t.select('tr'):
                a=r.select_one('a[href*="player.asp?PlayerId="]');c=r.find_all('td',recursive=False)
                if not a or len(c)!=23:continue
                st={k:integer(txt(c[i])) for k,i in {'pts':4,'dreb':11,'oreb':12,'reb':13,'pf':14,'stl':16,'tov':17,'ast':18,'blk':19}.items()}
                st['min']=minutes(txt(c[3]))
                if not st['min'] and not st['pts']:continue
                for pre,i in [('fg2',5),('fg3',7),('ft',9)]:st[pre+'m'],st[pre+'a']=pair(txt(c[i]))
                players.append(PlayerLine(side,txt(c[1]),txt(c[0]),'*' in txt(c[2]),parse_qs(urlparse(a['href']).query)['PlayerId'][0],st))
        qs=s.select('table.stats_tbl.categories')
        if not qs:raise ValueError('Israel period table missing')
        rows=qs[0].select('tr');h=[integer(txt(c)) for c in rows[1].select('td')[1:]];a=[integer(txt(c)) for c in rows[2].select('td')[1:]]
        if len(h)!=len(a) or len(h)<4:raise ValueError('Israel incomplete periods')
        for side,t in zip(('home','away'),tables):
            total=t.select('tr')[-1].find_all('td',recursive=False)
            # Older official tables round individual minutes to integers; use the team total.
            if len(total)!=23 or 'סה"כ' not in txt(total[1]) or minutes(txt(total[3])) != 200+25*max(0,len(h)-4):
                raise ValueError('Israel game has incomplete playing time')
        return self.make(g,players,list(map(list,zip(h,a))))

class GBL(Official):
    key,label,page='gbl','GBL · ESAKE 공식 기록','https://www.esake.gr/el/action/EsakeResults'
    months={'Ιαν':1,'Φεβ':2,'Μαρ':3,'Απρ':4,'Μαϊ':5,'Μαι':5,'Ιουν':6,'Ιουλ':7,'Αυγ':8,'Σεπ':9,'Οκτ':10,'Νοε':11,'Δεκ':12}
    def schedule(self):
        first=self.soup(self.page)
        current=max(int(re.search(r'\d+',txt(x))[0]) for x in first.select('.esake-program-game h5'))
        out=[]
        for round_no in range(1,current+1):
            s=first if round_no==current else self.soup(self.page+'?series='+str(round_no))
            if any(int(re.search(r'\d+',txt(x))[0])!=round_no for x in s.select('.esake-program-game h5')):
                raise ValueError('GBL round filter ignored')
            out+=self.parse_schedule(s)
        return out
    def parse_schedule(self,s):
        if '2026-2027' not in txt(s):raise ValueError('wrong GBL season')
        out=[]
        for row in s.select('.esake-program-game'):
            a=row.select_one('a[href*="mode=3"]');score=row.select_one('.esake-program-game-final-score')
            if not a or not score:continue
            cells=score.find_all('div',recursive=False)
            try:hs,away=pair(txt(cells[1]))
            except ValueError:continue
            m=re.search(r'(\d{1,2})\s+(\S+)\s*-?\s*(\d{2}:\d{2})',txt(row.select_one('.esake-program-game-info')))
            if not m:raise ValueError('GBL date missing')
            month=self.months[m[2]];year=2026 if month>=7 else 2027
            date=local_date(f'{year}-{month:02}-{int(m[1]):02}',m[3],'%Y-%m-%d','Europe/Athens')
            # This HTML has no explicit final-state field. Batch past local dates only.
            if datetime.fromisoformat(date).date()>=datetime.now(ZoneInfo('Europe/Athens')).date():continue
            out.append(dict(id=parse_qs(urlparse(a['href']).query)['idgame'][0],date=date,
                            home=txt(cells[0]),away=txt(cells[2]),hs=hs,**{'as':away},round=txt(row.select_one('h5')),url=urljoin(self.page,a['href'])))
        return out
    def collect(self,g):return self.parse(g,self.soup(g['url']))
    def parse(self,g,s):
        tables=s.select('table.table-sorter')
        if len(tables)!=2:raise ValueError('GBL player tables missing')
        players=[]
        for side,t in zip(['home','away'],tables):
            for r in t.select('tr'):
                c=r.find_all('td',recursive=False);a=r.select_one('a[href*="idplayer="]')
                if not a or len(c)!=17:continue
                st={k:integer(txt(c[i])) for k,i in {'pts':1,'reb':5,'dreb':6,'oreb':7,'ast':8,'blk':9,'pf':12,'stl':13,'tov':14}.items()}
                clock=txt(c[15]).split(':');st['min']=int(clock[0])*60+int(clock[1])+int(clock[2])/60 if len(clock)==3 else minutes(txt(c[15]))
                st['min']=round(st['min'],2)
                if not st['min'] and not st['pts']:continue
                for pre,i in [('fg2',2),('fg3',3),('ft',4)]:st[pre+'m'],st[pre+'a']=pair(txt(c[i]))
                number=re.match(r'#(\d+)',txt(c[0]))
                name=re.sub(r'^#\d+\s*','',txt(a)).strip()
                players.append(PlayerLine(side,name,number[1] if number else None,None,parse_qs(urlparse(a['href']).query)['idplayer'][0],st))
        periods=[[integer(txt(r.select('td')[0])),integer(txt(r.select('td')[2]))] for r in s.select('table.esake-program-game-half-scores tr')]
        if len(periods)<4:raise ValueError('GBL incomplete periods')
        for side in ('home','away'):
            if sum(p.stats['min'] or 0 for p in players if p.team==side)<199.8+25*max(0,len(periods)-4):
                raise ValueError('GBL game has incomplete playing time')
        return self.make(g,players,periods)

class ACB(Official):
    key,label,page='acb','ACB 공식 기록','https://www.acb.com/es/liga/calendario'
    def schedule(self):
        soup=self.soup(self.page);data=flight(soup);rounds=embedded(data,'rounds');out=[]
        links={re.search(r'(\d+)/(?:resumen|estadisticas)$',a['href'])[1]:a['href'] for a in soup.select('a[href]') if re.search(r'live\.acb\.com/.*\d+/(?:resumen|estadisticas)$',a['href'])}
        for rd in rounds:
            for x in rd['matches']:
                if x['matchStatus']!='FINALIZED':continue
                if x['seasonStartYear']!=2026:raise ValueError('wrong ACB schedule season')
                u=links.get(str(x['id']))
                if not u:raise ValueError('ACB official match link missing')
                out.append(dict(id=x['id'],date=x['startDateTime'],round=rd['roundNumber'],url=u.rsplit('/',1)[0]+'/estadisticas'))
        return out
    def collect(self,g):return self.parse(g,self.soup(g['url']))
    def parse(self,g,s):
        data=flight(s);h=embedded(data,'initialMatchHeader');j=embedded(data,'initialStatistics')
        if h['status']!='FINALIZED' or not j['matchFinished'] or str(h['matchId'])!=str(g['id']):raise ValueError('ACB not final/wrong match')
        if h['competitionId']!=1 or h['teams']['home']['editionId']!=91:raise ValueError('wrong ACB competition/season')
        g={**g,'date':h['start'],'home':h['teams']['home']['fullName'],'away':h['teams']['away']['fullName'],'hs':h['currentHomeScore'],'as':h['currentAwayScore']}
        players=[]
        mapping={'pts':'points','fg2m':'twoPointersMade','fg2a':'twoPointersAttempted','fg3m':'threePointersMade','fg3a':'threePointersAttempted','ftm':'freeThrowsMade','fta':'freeThrowsAttempted','oreb':'offRebounds','dreb':'defRebounds','reb':'totalRebounds','ast':'assists','stl':'steals','blk':'blocks','tov':'turnovers','pf':'personalFouls'}
        for team in j['teamBoxscores']:
            side=next((side for side in ['home','away'] if h['teams'][side]['id']==team['team']['id']),None)
            if not side:raise ValueError('ACB team mismatch')
            period=next(x for x in team['statsByPeriods'] if x['quarter']==0)
            for x in period['stats']['players']:
                p=x['player'];st={a:integer(x.get(b)) for a,b in mapping.items()};st['min']=minutes(x['playTime'])
                if not st['min'] and not st['pts']:continue
                players.append(PlayerLine(side,p['firstName']+' '+p['lastName'],p['shirtNumber'],x['isStarted'],str(p['id']),st))
        return self.make(g,players,[[q['home'],q['away']] for q in h['quarterScores']])

ADAPTERS={'eu_'+c.key:c for c in (LBA,LKL,VTB,ACB,GBL,ABA,Israel)}
