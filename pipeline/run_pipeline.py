"""Collect official basketball facts, validate them, then publish incrementally."""
from __future__ import annotations
import argparse, json, os, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))

def load_env(path):
    if not path.exists():return
    for line in path.read_text(encoding='utf-8').splitlines():
        line=line.strip()
        if line and not line.startswith('#') and '=' in line:
            k,v=line.split('=',1);os.environ.setdefault(k.strip(),v.strip().strip('"').strip("'"))
load_env(Path(__file__).with_name('.env'))
from core.http import Polite
from core.validator import validate, log_error
from publisher import Publisher
from adapters.domestic import ADAPTERS,SEASON

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--source',choices=['all','kssbf','euro_basketball','euroleague','euro_domestic'],default='all')
    ap.add_argument('--max-games',type=int,default=80)
    ap.add_argument('--gmid');ap.add_argument('--el-game',type=int)
    ap.add_argument('--season');ap.add_argument('--leagues',help='Comma-separated eu_* domestic keys')
    ap.add_argument('--dry-run',action='store_true',help='Validate without changing site data or synced IDs')
    a=ap.parse_args()
    if a.max_games<1:ap.error('--max-games must be positive')
    leagues=a.leagues.split(',') if a.leagues else list(ADAPTERS)
    if any(k not in ADAPTERS for k in leagues):ap.error('unsupported domestic league')
    pub=Publisher();collected=[];reports={}
    want=lambda s:a.source in ('all',s) or (a.source=='euro_basketball' and s in ('euroleague','euro_domestic'))
    if want('kssbf'):
        from adapters.kssbf_basketball import KSSBF
        try:collected+=KSSBF(season=a.season).run(pub.synced,max_games=a.max_games,only_gmid=a.gmid)
        except Exception as e:log_error('kssbf','schedule',str(e)[:250])
    if want('euroleague'):
        from adapters.euro_basketball import EuroLeagueAPI
        for comp in ('E','U'):
            try:
                api=EuroLeagueAPI(comp,season=int((a.season or SEASON)[:4]))
                if a.el_game:
                    if comp=='E':collected.append(api.collect(next(g for g in api.played_games() if g['code']==a.el_game)))
                else:collected+=api.run(pub.synced,max_games=a.max_games)
            except Exception as e:log_error('euroleague' if comp=='E' else 'eurocup','schedule',str(e)[:250])
    # Keep the shared daily job for KSSBF and EuroLeague/EuroCup. Manual syncs still work.
    if want('euro_domestic') and os.environ.get('GITHUB_EVENT_NAME') != 'schedule':
        http=Polite()
        for league in leagues:
            adapter=ADAPTERS[league](season=a.season or SEASON,http=http)
            collected+=adapter.run(pub.synced,max_games=a.max_games)
            reports[league]=adapter.report
    ok=[]
    for m in collected:
        d=m.to_dict()
        if validate(d):ok.append(d)
        elif d['league'] in reports:reports[d['league']]['errors']+=1
    changed=[] if a.dry_run else pub.publish(ok,domestic_reports=reports)
    summary={'dryRun':a.dry_run,'collected':len(collected),'validated':len(ok),'rejected':len(collected)-len(ok),
             'changed':changed,'leagues':{k:{x:y for x,y in v.items() if x not in ('matchIds','teamNames')} for k,v in reports.items()}}
    print(json.dumps(summary,ensure_ascii=False,indent=1),flush=True)
    Path(__file__).with_name('last_run.json').write_text(json.dumps(summary,ensure_ascii=False,indent=1))
    # A partial source failure is visible as a failing run, while valid other leagues are retained.
    return 1 if summary['rejected'] or any(not r['ok'] or r['errors'] for r in reports.values()) else 0
if __name__=='__main__':sys.exit(main())
