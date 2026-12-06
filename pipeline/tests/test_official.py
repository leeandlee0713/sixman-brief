"""Regression tests from seven real official box scores; no network required."""
import copy,json,sys,tempfile,unittest
from pathlib import Path
from unittest.mock import Mock,patch
import requests
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from adapters.domestic import ADAPTERS,ABA,Israel,LBA,LKL,GBL,Official
from bs4 import BeautifulSoup
from core.validator import check_basketball
from core.http import Polite
from publisher import Publisher

FIX=Path(__file__).parent/'fixtures'/'official'
CASES=json.loads((FIX/'cases.json').read_text())
def parse(case):
    raw=(FIX/case['file']).read_text()
    return ADAPTERS[case['league']]().parse(case['game'],BeautifulSoup(raw,'html.parser') if case['file'].endswith('.html') else json.loads(raw))

def response(code,text=''):
    r=requests.Response();r.status_code=code;r._content=text.encode();r.encoding='utf-8';return r

class OfficialParsers(unittest.TestCase):
    def test_seven_real_final_games(self):
        for case in CASES:
            with self.subTest(league=case['league']):
                d=parse(case).to_dict()
                self.assertEqual(check_basketball(d),[])
                self.assertEqual(len(d['players']),case['expectedPlayers'])
                self.assertEqual(d['score'],case['expectedScore'])
                self.assertEqual(d['players'][0],case['firstPlayer'])
                self.assertTrue(all(p['stats']['min']>0 for p in d['players']))
    def test_lba_filter_labels_are_not_period_scores(self):
        case=next(c for c in CASES if c['league']=='eu_lba')
        self.assertEqual(parse(case).score['periods'],[])
    def test_saved_sources_are_official_game_lists(self):
        for case in CASES:
            adapter=ADAPTERS[case['league']]()
            self.assertEqual(parse(case).source_page,adapter.list_page or adapter.page)
    def test_aba_requires_final_marker(self):
        case=next(c for c in CASES if c['league']=='eu_aba')
        with self.assertRaises(ValueError):
            ABA().parse(case['game'],BeautifulSoup((FIX/case['file']).read_text().replace('game finished',''),'html.parser'))
    def test_aba_sponsor_colon_does_not_split_club_name(self):
        games=ABA().parse_schedule(BeautifulSoup((FIX/'aba_colon_calendar.html').read_text(),'html.parser'))
        self.assertEqual(len(games),2)
        for g in games:
            self.assertIn('Igokea m:tel',(g['home'],g['away']))
            self.assertNotIn('tel',(g['home'],g['away']))
    def test_israel_cups_and_same_day_games_are_excluded(self):
        cal=json.loads((FIX/'isr_calendar.json').read_text())
        r=Mock();r.json.return_value=cal
        a=Israel();a.fetch=Mock(return_value=r)
        games=a.schedule()
        self.assertEqual([x['id'] for x in games],[26646])
    def test_unknown_season_fails_closed(self):
        with self.assertRaises(ValueError):LBA(season='2027-28')
    def test_gbl_partial_game_minutes_are_rejected(self):
        case=next(c for c in CASES if c['league']=='eu_gbl')
        soup=BeautifulSoup((FIX/case['file']).read_text(),'html.parser')
        for row in soup.select('table.table-sorter tr'):
            if row.select_one('a[href*="idplayer="]'):row.find_all('td',recursive=False)[15].string='00:00:01'
        with self.assertRaisesRegex(ValueError,'incomplete playing time'):GBL().parse(case['game'],soup)
    def test_israel_rounded_player_minutes_use_explicit_team_total(self):
        case=next(c for c in CASES if c['league']=='eu_isr')
        soup=BeautifulSoup((FIX/case['file']).read_text(),'html.parser')
        for row in soup.select('tr'):
            if row.select_one('a[href*="player.asp?PlayerId="]'):
                cell=row.find_all('td',recursive=False)[3];cell.string=cell.get_text().split(':')[0]
        self.assertEqual(check_basketball(Israel().parse(case['game'],soup).to_dict()),[])
        for table in soup.select('table.stats_tbl'):
            if table.select('a[href*="player.asp?PlayerId="]'):
                table.select('tr')[-1].find_all('td',recursive=False)[3].string='150'
        with self.assertRaisesRegex(ValueError,'incomplete playing time'):Israel().parse(case['game'],soup)
    def test_lkl_missing_periods_recovered_from_real_official_boundaries(self):
        g=dict(id=11631,date='2026-11-22T17:00:00+02:00',home='Lietkabelis',away='Žalgiris',hs=94,**{'as':123})
        j=json.loads((FIX/'lkl_11631.json').read_text());pbp=json.loads((FIX/'lkl_11631_periods.json').read_text())
        with self.assertRaisesRegex(ValueError,'periods incomplete'):LKL().parse(g,j)
        m=LKL().parse(g,j,pbp)
        self.assertEqual(m.score['periods'],[[27,33],[19,28],[30,31],[18,31]])
        self.assertEqual(check_basketball(m.to_dict()),[])
        pbp['quarters']['regular']['3'][0]['score']['home']+=1
        with self.assertRaises(ValueError):LKL().parse(g,j,pbp)
    def test_completed_ids_are_not_requested_again(self):
        case=CASES[0];a=LBA();a.schedule=Mock(return_value=[case['game']]);a.collect=Mock()
        self.assertEqual(a.run({a.mid(case['game']['id'])}),[]);a.collect.assert_not_called()
    def test_attempt_limit_counts_failures(self):
        a=LBA();g=CASES[0]['game'];a.schedule=Mock(return_value=[dict(g,id=i) for i in range(4)])
        a.collect=Mock(side_effect=ValueError('invalid box score'))
        with patch('adapters.domestic.log_error'):
            self.assertEqual(a.run(set(),max_games=2),[])
        self.assertEqual(a.collect.call_count,2)
    def test_access_block_stops_source(self):
        a=LBA();g=CASES[0]['game'];a.schedule=Mock(return_value=[dict(g,id=i) for i in range(4)])
        a.collect=Mock(side_effect=PermissionError('blocked'))
        with patch('adapters.domestic.log_error'):a.run(set())
        self.assertEqual(a.collect.call_count,1);self.assertFalse(a.report['ok'])
    def test_repeated_failure_stops_requests_to_unavailable_source(self):
        a=LBA();g=CASES[0]['game'];a.schedule=Mock(return_value=[dict(g,id=i) for i in range(10)])
        a.collect=Mock(side_effect=requests.Timeout('unavailable'))
        with patch('adapters.domestic.log_error'):a.run(set())
        self.assertEqual(a.collect.call_count,3);self.assertFalse(a.report['ok'])

class Validation(unittest.TestCase):
    def setUp(self):self.m=parse(CASES[0]).to_dict()
    def test_point_sum_mismatch(self):
        self.m['score']['home']+=1;self.assertTrue(check_basketball(self.m))
    def test_shooting_mapping_mismatch(self):
        self.m['players'][0]['stats']['fg2m']+=1;self.assertTrue(check_basketball(self.m))
    def test_negative_or_nonfinite_stat(self):
        for value in (-1,float('nan'),1.5):
            with self.subTest(value=value):
                m=copy.deepcopy(self.m);m['players'][0]['stats']['reb']=value
                self.assertTrue(check_basketball(m))
    def test_missing_points_are_not_zero(self):
        self.m['players'][0]['stats']['pts']=None;self.assertTrue(check_basketball(self.m))
    def test_duplicate_players(self):
        self.m['players'].append(self.m['players'][0]);self.assertTrue(check_basketball(self.m))
    def test_malformed_periods(self):
        for periods in ([[10,20]],[[1,2,3]],[[None,1]]):
            self.m['score']['periods']=periods;self.assertTrue(check_basketball(self.m))

class Robots(unittest.TestCase):
    def test_transient_transport_failure_has_one_polite_retry(self):
        for error in (requests.Timeout(),requests.ConnectionError()):
            p=Mock();p.get.side_effect=[error,response(200)]
            self.assertEqual(Official(http=p).fetch('https://example.org/').status_code,200)
            self.assertEqual(p.get.call_count,2)
            self.assertTrue(all(c.kwargs['check_robots'] for c in p.get.call_args_list))
    def test_retry_limit_and_security_failures(self):
        for result,count in [(requests.Timeout(),2),(requests.exceptions.SSLError(),1),(response(401),1),(response(403),1),(response(429),1),(response(503,'<title>Just a moment'),1)]:
            p=Mock()
            if isinstance(result,Exception):p.get.side_effect=result
            else:p.get.return_value=result
            with self.assertRaises(Exception):Official(http=p).fetch('https://example.org/')
            self.assertEqual(p.get.call_count,count)
    def test_404_means_no_published_rules(self):
        p=Polite(0,0);p.s.get=Mock(return_value=response(404));self.assertTrue(p.allowed('https://example.org/a'))
    def test_403_429_and_500_do_not_mean_permission(self):
        for code in (401,403,429,500):
            p=Polite(0,0);p.s.get=Mock(return_value=response(code))
            with self.assertRaises(PermissionError):p.allowed('https://example.org/a')
    def test_timeout_is_not_permission(self):
        p=Polite(0,0);p.s.get=Mock(side_effect=requests.Timeout())
        with self.assertRaises(PermissionError):p.allowed('https://example.org/a')
    def test_query_is_checked(self):
        p=Polite(0,0);p.s.get=Mock(return_value=response(200,'User-agent: *\nDisallow: /a?id=9\n'))
        with self.assertRaises(PermissionError):p.get('https://example.org/a',params={'id':9},check_robots=True)
        self.assertEqual(p.s.get.call_count,1)
    def test_redirect_cannot_skip_destination_robots(self):
        redirect=response(302);redirect.headers['Location']='https://stats.example.org/private/game'
        p=Polite(0,0)
        p.s.get=Mock(side_effect=[response(200,'User-agent: *\nAllow: /'),redirect,
                                 response(200,'User-agent: *\nDisallow: /private/')])
        with self.assertRaises(PermissionError):p.get('https://example.org/game',check_robots=True)
        self.assertEqual(p.s.get.call_count,3)
        self.assertEqual(p.s.get.call_args.args[0],'https://stats.example.org/robots.txt')

class Publishing(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name);self.data=self.root/'data';self.state=self.root/'state';self.data.mkdir()
        self.m=parse(CASES[0]).to_dict();self.league=self.m['league']
        self.file=self.data/(self.league+'.json')
        self.old={'snapshot':True,'updated':'2026-12-01','players':[{'n':'retained'}]}
        self.file.write_text(json.dumps(self.old))
    def report(self,ids,ok=True):return {self.league:{'matchIds':ids,'season':'2026-27','scope':'season','ok':ok,'errors':0}}
    def pub(self):return Publisher(self.data,self.state)
    def test_partial_backfill_preserves_snapshot_then_transitions(self):
        other=copy.deepcopy(self.m);other['match_id']+='-second'
        ids=[self.m['match_id'],other['match_id']]
        self.pub().publish([self.m],self.report(ids))
        self.assertEqual(json.loads(self.file.read_text()),self.old)
        self.assertTrue((self.data/'games'/f'{self.league}.json').exists())
        self.pub().publish([other],self.report(ids))
        out=json.loads(self.file.read_text());self.assertFalse(out['snapshot']);self.assertEqual(out['coverage']['games'],2)
        self.assertEqual(out['players'][0]['gp'],2)
    def test_failed_fetch_keeps_previous_data(self):
        self.pub().publish([],self.report([],ok=False))
        self.assertEqual(json.loads(self.file.read_text()),self.old)
        self.assertFalse(self.state.exists())
    def test_official_totals_do_not_inherit_unverified_snapshot_bios(self):
        self.old['players']=[{'n':self.m['players'][0]['name'],'ht':999,'pos':'snapshot'}]
        self.file.write_text(json.dumps(self.old))
        self.pub().publish([self.m],self.report([self.m['match_id']]))
        player=json.loads(self.file.read_text())['players'][0]
        self.assertNotIn('ht',player);self.assertNotIn('pos',player)
    def test_no_new_games_does_not_rewrite_aggregate(self):
        ids=[self.m['match_id']];self.pub().publish([self.m],self.report(ids));before=self.file.read_bytes()
        self.pub().publish([],self.report(ids));self.assertEqual(self.file.read_bytes(),before)
    def test_retained_archive_listing_metadata_is_reconciled_without_refetch(self):
        ids=[self.m['match_id']];self.pub().publish([self.m],self.report(ids))
        archive=self.data/'matches'/'basketball'/self.league/'2026-27.json'
        payload=json.loads(archive.read_text());original=copy.deepcopy(payload['matches'][0])
        payload['matches'][0]['source_page']='https://example.org/old-box-score'
        archive.write_text(json.dumps(payload))
        self.pub().publish([],self.report(ids))
        self.assertEqual(json.loads(archive.read_text())['matches'][0],original)
    def test_schedule_team_names_reconcile_archive_and_aggregate(self):
        ids=[self.m['match_id']];self.pub().publish([self.m],self.report(ids))
        archive=self.data/'matches'/'basketball'/self.league/'2026-27.json'
        payload=json.loads(archive.read_text());payload['matches'][0]['away_team']='incorrect split'
        archive.write_text(json.dumps(payload))
        report=self.report(ids);report[self.league]['teamNames']={ids[0]:[self.m['home_team'],self.m['away_team']]}
        self.pub().publish([],report)
        self.assertEqual(json.loads(archive.read_text())['matches'][0],self.m)
        self.assertNotIn('incorrect split',[t['name'] for t in json.loads(self.file.read_text())['teams']])
    def test_id_ledger_alone_cannot_publish_incomplete_archive(self):
        self.state.mkdir();(self.state/'synced_ids.json').write_text(json.dumps([self.m['match_id']]))
        self.pub().publish([],self.report([self.m['match_id']]))
        self.assertEqual(json.loads(self.file.read_text()),self.old)
    def test_missing_stat_in_one_game_does_not_become_partial_total(self):
        other=copy.deepcopy(self.m);other['match_id']+='-second';other['players'][0]['stats']['ast']=None
        self.pub().publish([self.m,other],self.report([self.m['match_id'],other['match_id']]))
        out=json.loads(self.file.read_text());self.assertIsNone(out['players'][0]['ast'])

if __name__=='__main__':unittest.main()
