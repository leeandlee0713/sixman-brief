"use strict";
/* THE SIXMAN BRIEF — 농구 분석실 (단일 파일 앱, 해시 라우팅) */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const finite = v => typeof v === "number" && Number.isFinite(v);
const num = v => { if (finite(v)) return v; const x = parseFloat(String(v ?? "").replace(/,/g,"")); return Number.isFinite(x) ? x : null; };
const divide = (a,b) => finite(a) && finite(b) && b > 0 ? a / b : null;
const fmt = (v,d=0) => finite(v) ? v.toLocaleString("ko-KR",{minimumFractionDigits:d,maximumFractionDigits:d}) : "—";
const pct = (v,d=1) => finite(v) ? (v * 100).toFixed(d) + "%" : "—";
const pg = v => fmt(v,1);
/* KBL 공식 표기: 출전시간은 분:초, 평균·비율은 소수 첫째 자리 */
const mmss = m => { if (!finite(m)) return "—"; const s = Math.round(m * 60); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2,"0"); };
const safeURL = v => { try { const u = new URL(v); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };
const external = (url,label) => { const u = safeURL(url); return u ? `<a class="text-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>` : esc(label); };
const empty = s => `<div class="empty">${esc(s)}</div>`;
const note = s => `<p class="note">${esc(s)}</p>`;
const enc = s => encodeURIComponent(String(s));

/* ---------- 리그 구성 ---------- */
const LG = {
kbl:{name:"KBL",full:"KBL 프로농구",min:40,file:"kbl.json"},
hs:{name:"고교농구",full:"고교농구 (남고부)",min:32,file:"hs.json",amateur:true},
ucol:{name:"대학농구",full:"KUSF 대학농구 U-리그 (남대부)",min:40,file:"ucol.json",lite:true,amateur:true},
nba:{name:"NBA",full:"NBA",min:48,file:"nba.json"},
ncaa:{name:"NCAA",full:"NCAA 디비전 I 남자 농구",min:40,file:"ncaa.json"},
el:{name:"유로리그",full:"유로리그 (EuroLeague)",min:40,file:"el.json"},
eu_acb:{name:"스페인 ACB",nation:"스페인",min:40,file:"eu_acb.json",eu:true},
eu_bsl:{name:"튀르키예 BSL",nation:"튀르키예",min:40,file:"eu_bsl.json",eu:true},
eu_gbl:{name:"그리스 GBL",nation:"그리스",min:40,file:"eu_gbl.json",eu:true},
eu_lba:{name:"이탈리아 LBA",nation:"이탈리아",min:40,file:"eu_lba.json",eu:true},
eu_lnb:{name:"프랑스 LNB",nation:"프랑스",min:40,file:"eu_lnb.json",eu:true},
eu_bbl:{name:"독일 BBL",nation:"독일",min:40,file:"eu_bbl.json",eu:true},
eu_aba:{name:"아드리아틱 ABA",nation:"발칸 6개국",min:40,file:"eu_aba.json",eu:true},
eu_lkl:{name:"리투아니아 LKL",nation:"리투아니아",min:40,file:"eu_lkl.json",eu:true},
eu_isr:{name:"이스라엘 위너리그",nation:"이스라엘",min:40,file:"eu_isr.json",eu:true},
eu_vtb:{name:"VTB 유나이티드리그",nation:"러시아·벨라루스·카자흐스탄",min:40,file:"eu_vtb.json",eu:true}
};
const EU = Object.keys(LG).filter(k => LG[k].eu);
const TOP = ["kbl","hs","ucol","nba","ncaa","el","eu"];
const ALL = Object.keys(LG);
const topName = k => k === "eu" ? "유럽리그" : LG[k]?.name || k;
const leagueName = l => LG[l]?.name || topName(l);
const groupOf = l => LG[l]?.eu ? "eu" : l;
const isEurope = l => l === "el" || groupOf(l) === "eu";
const hashOf = l => LG[l]?.eu ? "#eu/" + l.slice(3) : "#" + l;

const NBA_KO = {ATL:"애틀랜타 호크스",BOS:"보스턴 셀틱스",BKN:"브루클린 네츠",CHA:"샬럿 호니츠",CHI:"시카고 불스",CLE:"클리블랜드 캐벌리어스",DAL:"댈러스 매버릭스",DEN:"덴버 너기츠",DET:"디트로이트 피스톤스",GS:"골든스테이트 워리어스",GSW:"골든스테이트 워리어스",HOU:"휴스턴 로키츠",IND:"인디애나 페이서스",LAC:"LA 클리퍼스",LAL:"LA 레이커스",MEM:"멤피스 그리즐리스",MIA:"마이애미 히트",MIL:"밀워키 벅스",MIN:"미네소타 팀버울브스",NO:"뉴올리언스 펠리컨스",NOP:"뉴올리언스 펠리컨스",NY:"뉴욕 닉스",NYK:"뉴욕 닉스",OKC:"오클라호마시티 썬더",ORL:"올랜도 매직",PHI:"필라델피아 76ers",PHX:"피닉스 선즈",POR:"포틀랜드 트레일블레이저스",SAC:"새크라멘토 킹스",SA:"샌안토니오 스퍼스",SAS:"샌안토니오 스퍼스",TOR:"토론토 랩터스",UTAH:"유타 재즈",UTA:"유타 재즈",WSH:"워싱턴 위저즈",WAS:"워싱턴 위저즈"};
const EL_KO = [[/real madrid/i,"레알 마드리드"],[/barcel|barça|barca/i,"FC 바르셀로나"],[/olympiacos|olympiakos/i,"올림피아코스"],[/panathinaikos/i,"파나시나이코스"],[/fenerbah/i,"페네르바체"],[/anadolu|efes/i,"아나돌루 에페스"],[/monaco/i,"AS 모나코"],[/paris/i,"파리 바스켓볼"],[/zvezda|crvena/i,"츠르베나 즈베즈다"],[/partizan/i,"파르티잔"],[/maccabi/i,"마카비 텔아비브"],[/hapoel/i,"하포엘 텔아비브"],[/bayern/i,"바이에른 뮌헨"],[/milan|olimpia/i,"올림피아 밀라노"],[/virtus|bologna/i,"비르투스 볼로냐"],[/valencia/i,"발렌시아 바스켓"],[/baskonia|vitoria/i,"바스코니아"],[/zalgiris|žalgiris/i,"잘기리스 카우나스"],[/dubai/i,"두바이 바스켓볼"],[/asvel|villeurbanne/i,"ASVEL 빌뢰르반"],[/alba/i,"알바 베를린"],[/unicaja|malaga/i,"우니카하 말라가"],[/lyon/i,"ASVEL 빌뢰르반"]];
const KBL_TEAM = {"66":["소노","#0a7cc1"],"50":["LG","#8b1d3f"],"70":["정관장","#c1121f"],"16":["DB","#007a3d"],"60":["KCC","#123a7a"],"06":["KT","#d1001c"],"35":["삼성","#0b4ea2"],"10":["모비스","#0b2a5b"],"64":["가스공사","#11306b"],"55":["SK","#cf102d"]};
const PALETTE = ["#1f3a5f","#7a2e1d","#2f5233","#5b3f6b","#6b4f1d","#1d5b5b","#7a2e4f","#3b4a6b","#4f5b1d","#2b2b2b","#8a4b14","#25486b"];
const hashColor = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; };

/* ---------- 데이터 ---------- */
const OPT = ["kbl_bio.json","news.json","columns.json","glossary.json","team_reviews.json","front_office.json","names_ko.json","status.json","hs.json"];
const DISCLAIMER = "본 사이트는 각 연맹·리그의 공식·제휴 사이트가 아니며, 공개된 기록을 바탕으로 독자 가공한 비공식 통계 페이지입니다. 오류 및 삭제 요청 시 즉시 반영합니다.";
const db = {games:{},players:[],byId:new Map(),teams:{},raw:{},news:{},columns:[],glossary:[],reviews:{},front:{},names:{},status:{},updated:null,missing:[]};
const state = {
homeLeague:"kbl",homeEu:"eu_acb",metric:"pts",
table:{},search:{q:"",league:"all",pos:"all",tier:"all",sort:"effg",page:1},
newsLeague:"kbl",glossQ:"",glossLevel:"all",ncaaConf:"all"
};
let ready = false;

async function loadAll() {
const files = [...ALL.filter(l => l !== "hs").map(l => LG[l].file),...OPT,...["hs","el",...EU].map(l => "games/" + l + ".json")];
const got = await Promise.all(files.map(async f => {
try { const r = await fetch("data/" + f + "?t=" + Date.now(),{cache:"no-store"}); if (!r.ok) throw 0; return [f,await r.json()]; }
catch { return [f,null]; }
}));
build(Object.fromEntries(got));
}

function posGroup(pos) {
const s = String(pos || "").toUpperCase().replace(/\s+/g,"");
if (!s) return null;
if (/^(PG|SG|G|GUARD|가드)$/.test(s) || /^G(\/|-)?$/.test(s)) return "G";
if (/^(C|CENTER|센터)$/.test(s)) return "C";
if (/^(FC|CF|F-C|C-F|PF\/C|C\/PF)$/.test(s)) return "C";
if (/^(GF|G-F|F-G|SG\/SF|SF\/SG|G\/F)$/.test(s)) return "F";
if (/^(SF|PF|F|FORWARD|포워드)$/.test(s)) return "F";
if (/가드/.test(s)) return "G"; if (/센터/.test(s)) return "C"; if (/포워드/.test(s)) return "F";
if (s.startsWith("G")) return "G"; if (s.startsWith("C")) return "C"; if (s.startsWith("F") || s.endsWith("F")) return "F";
return null;
}
const POSKO = {G:"가드",F:"포워드",C:"센터"};
const posText = p => p.pos ? `${POSKO[p.grp] || ""}${p.grp && p.pos.toUpperCase() !== p.grp ? " (" + p.pos + ")" : p.grp ? "" : p.pos}` : (p.grp ? POSKO[p.grp] : p.jersey ? `등번호 ${p.jersey}` : "포지션 미상");

function teamKo(l,t) {
if (l === "nba") return NBA_KO[t.id] || t.name || t.id;
if (l === "el") { const hit = EL_KO.find(([re]) => re.test(t.name || "") || re.test(t.short || "")); return hit ? hit[1] : t.short || t.name || t.id; }
return t.ko || t.name || t.short || t.id;
}

function build(data) {
db.names = data["names_ko.json"]?.players || {};
for (const l of ALL) {
const j = l === "hs" ? data["hs.json"] : data[LG[l].file];
if (!j) { db.missing.push(l); db.teams[l] = []; continue; }
db.raw[l] = {season:j.season,source:j.source,updated:j.updated,note:j.note,snapshot:!!j.snapshot,prospects:j.prospects || null,prospectSource:j.prospectSource || null,sourcePage:j.sourcePage || null};
if (!db.updated || String(j.updated || "") > db.updated) db.updated = j.updated || db.updated;
const teams = (j.teams || []).filter(t => !/^(합계|평균|total)$/i.test(String(t.ko || t.name || "").trim())).map(t => {
const gp = finite(num(t.w)) && finite(num(t.l)) ? num(t.w) + num(t.l) : null;
const o = {...t,id:String(t.id),league:l,w:num(t.w),l:num(t.l),gp,pct:gp ? num(t.w) / gp : null};
o.ko = teamKo(l,o);
o.short = shortLabel(l,o);
o.color = t.color || (l === "kbl" && KBL_TEAM[o.id] ? KBL_TEAM[o.id][1] : hashColor(l + o.id));
o.ppg = gp && finite(num(t.pf)) && num(t.pf) > 0 ? num(t.pf) / gp : null;
o.oppg = l !== "kbl" && gp && finite(num(t.pa)) && num(t.pa) > 0 ? num(t.pa) / gp : null;
return o;
});
db.teams[l] = teams;
for (const r of j.players || []) {
const p = makePlayer(l,r,j);
if (!p) continue;
if (!teams.some(t => t.id === p.team)) teams.push({id:p.team,league:l,ko:p.team,short:String(p.team).slice(0,3),color:hashColor(l + p.team),w:null,l:null,gp:null,pct:null});
db.players.push(p); db.byId.set(p.id,p);
}
}
applyKblBio(data["kbl_bio.json"]?.players);
for (const l of ALL) finishLeague(l);
db.news = data["news.json"] || {};
db.columns = Array.isArray(data["columns.json"]?.columns) ? data["columns.json"].columns : [];
db.glossary = Array.isArray(data["glossary.json"]?.terms) ? data["glossary.json"].terms : [];
db.reviews = data["team_reviews.json"] || {};
db.front = data["front_office.json"] || {};
db.status = data["status.json"] || {};
for (const l of ["hs","el",...EU]) db.games[l] = data["games/" + l + ".json"]?.games || [];
ready = true;
}

/* KBL 기록실에는 포지션·신장이 없어 영문 이름으로 RealGM 선수 명단과 맞춥니다. */
function applyKblBio(bio) {
if (!bio) return;
const toks = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[-']/g,"").split(/[^a-z]+/).filter(Boolean);
const TEAMKEY = {"35":/samsung/i,"70":/kwan|jung|kgc/i,"55":/sk/i,"16":/db|wonju/i,"06":/kt|suwon/i,"66":/sono|goyang/i,"50":/lg|changwon/i,"64":/gas|daegu|kogas/i,"60":/kcc|busan/i,"10":/mobis|ulsan/i};
const entries = Object.entries(bio).map(([name,b]) => { const raw = String(name).toLowerCase().split(/\s+/); const t = toks(name); return {t,b,kr:raw.length >= 2 ? raw[raw.length - 1].replace(/[^a-z]/g,"") + "|" + raw.slice(0,-1).join("").replace(/[^a-z]/g,"") : null,key:t.slice().sort().join(" ")}; });
for (const p of db.players) {
if (p.league !== "kbl" || !p.en) continue;
const re = TEAMKEY[p.team];
const sameTeam = e => !re || !e.b.team || re.test(e.b.team);
let cand;
if (p.en === p.en.toUpperCase()) { // 국내 선수: "LEE JUNG HYUN" → 성|이름
const w = p.en.toLowerCase().split(/\s+/);
const kr = w[0].replace(/[^a-z]/g,"") + "|" + w.slice(1).join("").replace(/[^a-z]/g,"");
cand = entries.filter(e => e.kr === kr);
} else {
const mine = toks(p.en);
cand = entries.filter(e => e.key === mine.slice().sort().join(" "));
if (!cand.length) cand = entries.filter(e => e.t.length >= 2 && e.t.every(x => mine.includes(x)));
}
if (cand.length > 1) cand = cand.filter(sameTeam);
if (cand.length !== 1) continue;
const b = cand[0].b;
p.pos = p.pos || b.pos; p.ht = p.ht ?? b.ht; p.wt = p.wt ?? b.wt; p.nat = p.nat || (b.nat ? String(b.nat).replace(/([a-z])([A-Z])/g,"$1 · $2") : null);
p.grp = posGroup(p.pos);
}
}
function shortLabel(l,t) {
if (l === "kbl" && KBL_TEAM[t.id]) return KBL_TEAM[t.id][0];
if (l === "kbl") return String(t.ko || "").replace(/^(서울|부산|창원|수원|울산|원주|안양|고양|대구|대전)\s*/,"").slice(0,3);
if (l === "nba" || l === "ncaa") return t.id;
if (l === "hs" || l === "ucol") return String(t.ko || t.id).replace(/고등학교$|고$|대학교$|대$/,"").slice(0,2);
return (t.short && t.short.length <= 4 ? t.short : String(t.ko || t.name || t.id).replace(/[^A-Za-z가-힣 ]/g,"").split(/\s+/).filter(w => w.length > 2)[0] || t.id).slice(0,4).toUpperCase();
}

function makePlayer(l,r,j) {
const C = LG[l];
const p = {id:String(r.id),league:l,name:r.n,en:r.en || null,team:String(r.t ?? ""),pos:r.pos || null,ht:num(r.ht),wt:num(r.wt),age:num(r.age),nat:r.nat ? String(r.nat).replace(/([a-z])([A-Z])/g,"$1 · $2") : null,grade:r.grade || null,jersey:r.jersey || null,note:r.note || null,src:r.src || null};
if (!p.name || !p.id) return null;
const ko = db.names[p.en] || db.names[p.id];
if (ko && l !== "kbl" && l !== "hs" && l !== "ucol") { p.name = ko; p.alias = [r.n]; }
for (const k of ["gp","gs","min","pts","fgm","fga","tpm","tpa","ftm","fta","orb","drb","reb","ast","stl","blk","tov","pf","pir"]) p[k] = num(r[k]);
if (r.avg) for (const k of ["min","pts","reb","ast","stl","blk","tov","tpm"]) if (finite(p[k])) p[k] *= p.gp || 1;
if (!finite(p.gp) || p.gp <= 0) return null;
p.grp = posGroup(p.pos);
const per = v => divide(v,p.gp);
p.mpg = per(p.min); p.ppg = per(p.pts); p.rpg = per(p.reb); p.apg = per(p.ast); p.spg = per(p.stl); p.bpg = per(p.blk); p.tpg = per(p.tov); p.orpg = per(p.orb); p.drpg = per(p.drb); p.tpmg = per(p.tpm);
p.lite = !!C.lite || !finite(p.fga);
p.fgp = divide(p.fgm,p.fga) ?? null;
p.tpp = divide(p.tpm,p.tpa) ?? (finite(num(r.p3)) ? num(r.p3) : null);
p.ftp = divide(p.ftm,p.fta) ?? (finite(num(r.pft)) ? num(r.pft) : null);
p.p2 = finite(p.fga) ? divide(p.fgm - (p.tpm || 0),p.fga - (p.tpa || 0)) : finite(num(r.p2)) ? num(r.p2) : null;
p.ts = divide(p.pts,2 * ((p.fga || 0) + 0.44 * (p.fta || 0)));
if (!finite(p.fga)) p.ts = null;
p.efg = divide((p.fgm || 0) + 0.5 * (p.tpm || 0),p.fga);
p.tpar = divide(p.tpa,p.fga); p.ftr = divide(p.fta,p.fga);
p.astTo = divide(p.ast,p.tov);
// 공헌도(EFF): 득점+리바운드+어시스트+스틸+블록−놓친 야투−놓친 자유투−턴오버. 세부 기록이 없는 리그는 가산 항목만 합산(간이 공헌도).
const plus = (p.pts || 0) + (p.reb || 0) + (p.ast || 0) + (p.stl || 0) + (p.blk || 0);
p.eff = p.lite ? plus : plus - ((p.fga || 0) - (p.fgm || 0)) - ((p.fta || 0) - (p.ftm || 0)) - (p.tov || 0);
p.effg = per(p.eff);
const m = finite(p.min) && p.min > 0 ? C.min / p.min : null; // 정규 경기 시간당 환산
p.per = k => m && finite(p[k]) ? p[k] * m : null;
p.eff40 = m ? p.eff * (40 / p.min) : null;
p.dd = null;
return p;
}

function finishLeague(l) {
const ps = db.players.filter(p => p.league === l);
const maxGp = Math.max(0,...ps.map(p => p.gp));
const minGp = Math.max(1,Math.ceil(maxGp * (l === "hs" ? 0 : 0.4)));
for (const p of ps) p.qual = p.gp >= minGp && (!finite(p.mpg) || p.mpg >= (l === "nba" ? 12 : 10));
const q = ps.filter(p => p.qual).sort((a,b) => b.effg - a.effg || a.id.localeCompare(b.id));
q.forEach((p,i) => { p.rank = i + 1; });
for (const p of ps) if (!p.qual) p.rank = null;
const elite = Math.max(1,Math.ceil(q.length * .04));
const med = q.length ? q[Math.floor(q.length * .4)].effg : 0;
const byTeam = {};
for (const p of q) (byTeam[p.team] ||= []).push(p);
for (const p of ps) {
const mates = byTeam[p.team] || [];
const idx = mates.indexOf(p);
if (p.qual && p.rank <= elite) p.tier = "elite";
else if (p.qual && idx >= 0 && idx < 2 && p.effg >= med) p.tier = "core";
else if (p.qual && (finite(p.mpg) ? p.mpg >= 22 || (finite(p.gs) && p.gs >= p.gp / 2) : idx >= 0 && idx < 5)) p.tier = "starter";
else p.tier = "bench";
}
// 팀 순위
const ts = (db.teams[l] || []).filter(t => finite(t.pct));
const sorted = ts.slice().sort((a,b) => b.pct - a.pct || (b.w - a.w) || ((b.ppg ?? 0) - (b.oppg ?? 0)) - ((a.ppg ?? 0) - (a.oppg ?? 0)));
const lead = sorted[0];
sorted.forEach((t,i) => { t.rank = i + 1; t.gb = lead ? ((lead.w - t.w) + (t.l - lead.l)) / 2 : null; });
}
const TIER = {elite:["리그 최상위권","tier-elite"],core:["팀 핵심","tier-ace"],starter:["주전","tier-regular"],bench:["로테이션·벤치","tier-squad"]};
const tierBadge = p => `<span class="tier ${TIER[p.tier][1]}">${p.league === "hs" && p.tier === "elite" ? "고교 상위권" : TIER[p.tier][0]}</span>`;
const teamOf = (l,id) => (db.teams[l] || []).find(t => t.id === String(id)) || {id,league:l,ko:String(id),short:String(id).slice(0,3),color:hashColor(l + id)};
const logo = (t,big=false) => `<span class="logo${big ? " big" : ""}" style="--team:${esc(t.color || "#465A4D")}" aria-hidden="true">${esc(t.short || t.id)}</span>`;
const teamHref = (l,id) => `#team/${l}/${enc(id)}`;
const teamLink = (l,id) => `<a class="text-link" href="${teamHref(l,id)}">${esc(teamOf(l,id).ko)}</a>`;
const playerLink = p => `<a href="#player/${enc(p.id)}"><span class="player-name">${esc(p.name)}</span></a>`;
const ranked = l => db.players.filter(p => p.league === l && p.qual).sort((a,b) => a.rank - b.rank);
const inLeague = l => l === "eu" ? db.players.filter(p => LG[p.league].eu) : db.players.filter(p => p.league === l);

/* ---------- 지표 정의 ---------- */
const M = {
effg:{label:"공헌도",short:"EFF",get:p => p.effg,f:pg},
pts:{label:"득점",short:"PTS",get:p => p.ppg,f:pg},
reb:{label:"리바운드",short:"REB",get:p => p.rpg,f:pg},
ast:{label:"어시스트",short:"AST",get:p => p.apg,f:pg},
stl:{label:"스틸",short:"STL",get:p => p.spg,f:pg},
blk:{label:"블록",short:"BLK",get:p => p.bpg,f:pg},
tpm:{label:"3점슛 성공",short:"3PM",get:p => p.tpmg,f:pg},
fgp:{label:"야투율",short:"FG%",get:p => p.fgp,f:v => pct(v),qual:p => finite(p.fga) && p.fga / p.gp >= 5},
tpp:{label:"3점슛 성공률",short:"3P%",get:p => p.tpp,f:v => pct(v),qual:p => finite(p.tpa) ? p.tpa / p.gp >= 2 : finite(p.tpp)},
ftp:{label:"자유투 성공률",short:"FT%",get:p => p.ftp,f:v => pct(v),qual:p => finite(p.fta) ? p.fta / p.gp >= 1.5 : finite(p.ftp)},
ts:{label:"트루 슈팅(TS%)",short:"TS%",get:p => p.ts,f:v => pct(v),qual:p => finite(p.fga) && p.fga / p.gp >= 5},
min:{label:"출전시간",short:"MIN",get:p => p.mpg,f:mmss},
tov:{label:"턴오버",short:"TOV",get:p => p.tpg,f:pg,low:true}
};
function leaders(l,key,limit=10) {
const m = M[key];
let a = inLeague(l).filter(p => p.qual && finite(m.get(p)) && (!m.qual || m.qual(p)));
a.sort((x,y) => (m.low ? m.get(x) - m.get(y) : m.get(y) - m.get(x)) || x.id.localeCompare(y.id));
return a.slice(0,limit);
}
function pctile(p,get,pool) {
const v = get(p); if (!finite(v)) return null;
const a = pool.map(get).filter(finite);
if (a.length < 5) return null;
return a.filter(x => x < v).length / a.length * 100 + a.filter(x => x === v).length / a.length * 50;
}

/* ---------- 공통 UI ---------- */
function tabs(action,options,current,large=false) {
return `<div class="tabs${large ? " large" : ""}" role="group">${options.map(([v,label]) => `<button type="button" data-action="${action}" data-value="${esc(v)}" aria-pressed="${v === current}">${esc(label)}</button>`).join("")}</div>`;
}
function head(title,subtitle="",eyebrow="더 식스맨 브리프") {
return `<div class="page-head"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1>${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div></div>`;
}
function stat(label,value,sub="") { return `<div class="stat"><small>${esc(label)}</small><strong>${esc(value)}</strong>${sub ? `<em>${esc(sub)}</em>` : ""}</div>`; }
function rankList(players,get=p => p.effg,format=pg,extra=p => posText(p)) {
return players.length ? `<ol class="rank-list">${players.map((p,i) => `<li><span class="rank-number">${i + 1}</span>${logo(teamOf(p.league,p.team))}<div class="rank-detail">${playerLink(p)}<small>${esc(teamOf(p.league,p.team).ko)}${LG[p.league].eu ? " · " + esc(leagueName(p.league)) : ""} · ${esc(extra(p))}</small></div><span class="rank-value num">${format(get(p))}</span></li>`).join("")}</ol>` : empty("이 조건에 맞는 선수가 아직 없습니다. 시즌 초반이거나 기록 파일이 아직 수집되지 않았을 수 있습니다.");
}
function dateText(v) {
if (!v) return "—";
const d = new Date(String(v).length <= 10 ? v + "T00:00:00+09:00" : v);
if (isNaN(d)) return String(v);
const k = new Date(d.getTime() + 9 * 3600e3);
return `${k.getUTCFullYear()}.${k.getUTCMonth() + 1}.${k.getUTCDate()}${String(v).length > 10 ? ` ${String(k.getUTCHours()).padStart(2,"0")}:${String(k.getUTCMinutes()).padStart(2,"0")}` : ""}`;
}
function leagueSwitch(action,current) {
const top = groupOf(current);
const btn = (v,label,on) => `<button type="button" data-action="${action}" data-value="${esc(v)}" aria-pressed="${on}">${esc(label)}</button>`;
return `<div class="tabs large" role="group">${TOP.map(k => k === "eu" ? btn(LG[current]?.eu ? current : "eu_acb","유럽리그",top === "eu") : btn(k,topName(k),current === k)).join("")}</div>${top === "eu" ? `<div class="sub-tabs">${tabs(action,EU.map(k => [k,LG[k].name]),current)}</div>` : ""}`;
}
function newsList(l,limit=8,brief=false) {
const a = (db.news[groupOf(l)] || []).slice(0,limit);
if (!a.length) return empty(`${topName(groupOf(l))} 뉴스가 아직 모이지 않았습니다.`);
if (brief) return `<ol class="brief-list">${a.map(n => `<li>${external(n.url,n.title)} <span class="muted small">${esc(n.source)}${n.outlets > 1 ? " · " + esc(n.outlets) + "개 매체" : ""}</span></li>`).join("")}</ol>`;
return a.map((n,i) => `<article class="news-item"><div class="news-meta"><span class="accent">${esc(n.rank ?? i + 1)}위</span><span>${esc(n.source)}</span><time>${esc(dateText(n.date))}</time>${n.outlets > 1 ? `<span class="pill">화제성 ${esc(n.outlets)}개 매체</span>` : ""}</div><h3>${external(n.url,n.title)}</h3></article>`).join("");
}

/* ---------- 홈 ---------- */
function homeKpis(l) {
const pool = inLeague(l);
const teams = (l === "eu" ? [] : db.teams[l] || []).filter(t => finite(t.pct) && t.gp > 0);
const top = teams.slice().sort((a,b) => a.rank - b.rank)[0];
const kpi = (label,value,sub) => `<div class="kpi"><span class="kpi-label">${esc(label)}</span><span class="kpi-value">${value}</span><span class="kpi-sub">${sub}</span></div>`;
const who = p => p ? `<a href="#player/${enc(p.id)}">${esc(p.name)}</a> · ${esc(teamOf(p.league,p.team).ko)}` : "기록 없음";
const L = k => leaders(l,k,1)[0];
const e = L("effg"),s = L("pts"),r = L("reb"),a = L("ast");
return `<div class="kpis" role="list" aria-label="${esc(leagueName(l))} 핵심 지표">
${kpi(l === "hs" || l === "ucol" ? "최다승 팀" : "1위 팀",top ? `<a href="${teamHref(l,top.id)}">${esc(top.ko)}</a>` : "—",top ? `${fmt(top.w)}승 ${fmt(top.l)}패 · 승률 ${fmt(top.pct,3)}` : "순위 데이터 없음")}
${kpi("공헌도 1위",e ? pg(e.effg) : "—",who(e))}
${kpi("득점 1위",s ? pg(s.ppg) + "점" : "—",who(s))}
${kpi("리바운드 1위",r ? pg(r.rpg) + "개" : "—",who(r))}
${kpi("어시스트 1위",a ? pg(a.apg) + "개" : "—",who(a))}
</div>`;
}
function standingsMini(l,limit=10) {
const ts = (db.teams[l] || []).filter(t => finite(t.rank)).sort((a,b) => a.rank - b.rank).slice(0,limit);
if (!ts.length) return empty("순위 데이터가 아직 없습니다.");
return `<div class="table-wrap" tabindex="0"><table><thead><tr><th>순위</th><th class="left">팀</th><th>승</th><th>패</th><th>승률</th><th>승차</th></tr></thead><tbody>${ts.map(t => `<tr><td class="num">${t.rank}</td><td class="left player-cell">${logo(t)} ${teamLink(l,t.id)}</td><td class="num">${fmt(t.w)}</td><td class="num">${fmt(t.l)}</td><td class="num">${fmt(t.pct,3)}</td><td class="num">${t.gb === 0 ? "0" : fmt(t.gb,1)}</td></tr>`).join("")}</tbody></table></div>`;
}
function renderHome() {
const l = state.homeLeague;
const g = groupOf(l);
const pool = inLeague(l);
const metricTabs = ["pts","reb","ast","stl","blk","tpm","fgp","tpp","ts","effg"].filter(k => !(LG[l]?.lite && ["fgp","ts","tpm"].includes(k)) || (k === "tpm" && !LG[l]?.lite));
const metric = metricTabs.includes(state.metric) ? state.metric : "pts";
const posTop = ["G","F","C"].map(gp => [gp,leaders(l,"effg",400).filter(p => p.grp === gp).slice(0,3)]);
return `<section class="hero"><div>
<div class="eyebrow">${esc(db.raw[l]?.season || "")} 시즌 · ${esc(leagueName(l))} 브리핑</div>
<h1>${isEurope(l) ? esc(leagueName(l)) + " 보관 기록" : "오늘 " + esc(leagueName(l)) + "에서 알아둘 것"}</h1>
${isEurope(l) ? note("기록과 뉴스 자동 갱신 일시 중지") : ""}
<p>순위표 맨 위, 가장 생산적인 선수, 화제가 된 뉴스까지. 경기를 못 봤어도 이 화면 하나면 대화에 낄 수 있습니다.</p>
</div><aside><div class="hero-number num">${fmt(pool.length)}</div><small>${esc(leagueName(l))} 기록 보유 선수</small></aside></section>
${homeKpis(l)}
<div class="section-head">${leagueSwitch("home-league",l)}</div>
<section class="card"><div class="card-title"><h2>${isEurope(l) ? "보관된" : "이번 주"} ${esc(topName(g))} 브리핑</h2><span class="pill">화제성 순 뉴스</span></div>${newsList(l,8,true)}</section>
<div class="grid main-grid section">
<section class="card"><div class="card-title"><h2>${esc(leagueName(l))} 공헌도 TOP10</h2><span class="pill">경기당 EFF</span></div>${rankList(leaders(l,"effg",10))}
${note(LG[l]?.lite ? "이 리그는 야투 시도·턴오버가 공개되지 않아 득점·리바운드·어시스트·스틸·블록을 더한 간이 공헌도로 순위를 매깁니다." : "공헌도(EFF)=득점+리바운드+어시스트+스틸+블록−놓친 야투−놓친 자유투−턴오버. 출전 경기 수가 리그 최다의 40% 이상인 선수만 순위에 넣습니다.")}</section>
<section class="card"><div class="card-title"><h2>${esc(leagueName(l))} 순위</h2>${l === "eu" ? "" : `<a class="text-link small" href="${hashOf(l)}">전체 보기</a>`}</div>${standingsMini(l,10)}</section>
</div>
<section class="card section"><div class="card-title"><h2>부문별 1~10위</h2><span class="pill">${esc(M[metric].label)}</span></div>
${tabs("metric",metricTabs.map(k => [k,M[k].label]),metric)}
${rankList(leaders(l,metric,10),M[metric].get,M[metric].f)}
${M[metric].qual ? note("비율 기록은 경기당 시도가 일정 수 이상인 선수만 순위에 넣습니다(야투 5개, 3점슛 2개, 자유투 1.5개).") : ""}</section>
<section class="section"><div class="section-head"><h2>포지션별 공헌도 TOP3</h2></div><div class="grid cards">
${posTop.map(([gp,a]) => `<section class="card"><div class="card-title"><h3>${POSKO[gp]}</h3></div>${rankList(a)}</section>`).join("")}</div></section>`;
}

/* ---------- 리그 ---------- */
const COLS = [
["name","선수",null],["team","팀",null],["gp","경기",p => p.gp,v => fmt(v)],["min","시간",p => p.mpg,mmss],["pts","득점",p => p.ppg,pg],["reb","리바",p => p.rpg,pg],["ast","어시",p => p.apg,pg],["stl","스틸",p => p.spg,pg],["blk","블록",p => p.bpg,pg],["tov","턴오버",p => p.tpg,pg],["fgp","야투%",p => p.fgp,v => pct(v)],["tpp","3점%",p => p.tpp,v => pct(v)],["ftp","자유투%",p => p.ftp,v => pct(v)],["ts","TS%",p => p.ts,v => pct(v)],["effg","공헌도",p => p.effg,pg]
];
function playerTable(list,key,opts={}) {
const T = state.table[key] ||= {sort:"effg",dir:-1,page:1};
const cols = COLS.filter(([k]) => !(opts.noTeam && k === "team") && (list.some(p => finite((COLS.find(c => c[0] === k)[2] || (() => 1))(p))) || ["name","team"].includes(k)));
const c = COLS.find(x => x[0] === T.sort) || COLS[COLS.length - 1];
const val = p => { const v = c[2] ? c[2](p) : null; return finite(v) ? v : null; };
const a = list.slice().sort((x,y) => { const u = val(x),v = val(y); if (u === null && v === null) return x.id.localeCompare(y.id); if (u === null) return 1; if (v === null) return -1; return (T.dir < 0 ? v - u : u - v) || x.id.localeCompare(y.id); });
const per = opts.per || 50;
const pages = Math.max(1,Math.ceil(a.length / per));
const page = Math.min(T.page,pages);
const rows = a.slice((page - 1) * per,page * per);
const th = ([k,label,get]) => get ? `<th aria-sort="${T.sort === k ? (T.dir < 0 ? "descending" : "ascending") : "none"}"><button type="button" data-action="sort" data-key="${esc(key)}" data-value="${k}">${esc(label)}</button></th>` : `<th class="left">${esc(label)}</th>`;
return `<div class="table-wrap" tabindex="0"><table><thead><tr><th>#</th>${cols.map(th).join("")}</tr></thead><tbody>${rows.map((p,i) => `<tr><td class="num">${(page - 1) * per + i + 1}</td>${cols.map(([k,,get,f]) => k === "name" ? `<td class="left player-cell">${playerLink(p)} ${p.tier === "elite" ? tierBadge(p) : ""}<br><small class="muted">${esc(posText(p))}${finite(p.ht) ? " · " + p.ht + "cm" : ""}</small></td>` : k === "team" ? `<td class="left">${teamLink(p.league,p.team)}${opts.showLeague ? `<br><small class="muted">${esc(leagueName(p.league))}</small>` : ""}</td>` : `<td class="num">${f(get(p))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
${pages > 1 ? `<div class="row spread section"><button type="button" data-action="page" data-key="${esc(key)}" data-value="${page - 1}" ${page <= 1 ? "disabled" : ""}>이전</button><span class="muted small">${page} / ${pages} 페이지 · ${fmt(a.length)}명</span><button type="button" data-action="page" data-key="${esc(key)}" data-value="${page + 1}" ${page >= pages ? "disabled" : ""}>다음</button></div>` : `<p class="note">${fmt(a.length)}명</p>`}`;
}
function standingsTable(l) {
let ts = (db.teams[l] || []).filter(t => finite(t.rank)).sort((a,b) => a.rank - b.rank);
const confs = [...new Set(ts.map(t => t.conf).filter(Boolean))];
if (l === "ncaa" && state.ncaaConf !== "all") ts = ts.filter(t => t.conf === state.ncaaConf).sort((a,b) => b.pct - a.pct || b.w - a.w);
if (!ts.length) return empty("순위 데이터가 아직 없습니다. 첫 경기 전이거나 수집에 실패했을 수 있습니다.");
const hasPts = ts.some(t => finite(t.ppg));
const leadOf = ts[0];
return `${l === "ncaa" && confs.length ? `<label class="filters"><span>컨퍼런스</span><select data-action="ncaa-conf"><option value="all">전체 (승률 순)</option>${confs.sort().map(c => `<option value="${esc(c)}" ${c === state.ncaaConf ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>` : ""}
<div class="table-wrap" tabindex="0"><table><thead><tr><th>순위</th><th class="left">팀</th>${l === "ncaa" ? '<th class="left">컨퍼런스</th>' : ""}<th>경기</th><th>승</th><th>패</th><th>승률</th><th>승차</th>${hasPts ? "<th>득점</th><th>실점</th><th>득실</th>" : ""}</tr></thead><tbody>${ts.slice(0,l === "ncaa" && state.ncaaConf === "all" ? 60 : 400).map((t,i) => { const gb = ((leadOf.w - t.w) + (t.l - leadOf.l)) / 2; return `<tr><td class="num">${l === "ncaa" && state.ncaaConf !== "all" ? i + 1 : t.rank}</td><td class="left player-cell">${logo(t)} ${teamLink(l,t.id)}</td>${l === "ncaa" ? `<td class="left small">${esc(t.conf || "")}</td>` : ""}<td class="num">${fmt(t.gp)}</td><td class="num">${fmt(t.w)}</td><td class="num">${fmt(t.l)}</td><td class="num">${fmt(t.pct,3)}</td><td class="num">${gb === 0 ? "0" : fmt(gb,1)}</td>${hasPts ? `<td class="num">${pg(t.ppg)}</td><td class="num">${pg(t.oppg)}</td><td class="num">${finite(t.ppg) && finite(t.oppg) ? (t.ppg - t.oppg > 0 ? "+" : "") + fmt(t.ppg - t.oppg,1) : "—"}</td>` : ""}</tr>`; }).join("")}</tbody></table></div>
${l === "ncaa" && state.ncaaConf === "all" ? note("전체 보기는 승률 상위 60개 학교만 보여 줍니다. 컨퍼런스를 고르면 해당 리그 전체가 나옵니다.") : ""}`;
}
function leagueAverages(l) {
const ps = inLeague(l).filter(p => p.qual);
if (!ps.length) return "";
const tot = k => ps.reduce((s,p) => s + (p[k] || 0),0);
const fga = tot("fga"),fta = tot("fta");
const lite = LG[l]?.lite;
return `<div class="stat-grid">${[
stat("순위권 선수",fmt(ps.length) + "명"),
stat("선수 1인 경기당 득점(평균)",pg(tot("pts") / tot("gp"))),
lite ? stat("2점슛 성공률 중앙값",pct(median(ps.map(p => p.p2)))) : stat("리그 야투율",pct(divide(tot("fgm"),fga))),
lite ? stat("3점슛 성공률 중앙값",pct(median(ps.map(p => p.tpp)))) : stat("리그 3점슛 성공률",pct(divide(tot("tpm"),tot("tpa")))),
lite ? stat("자유투 성공률 중앙값",pct(median(ps.map(p => p.ftp)))) : stat("리그 TS%",pct(divide(tot("pts"),2 * (fga + .44 * fta)))),
lite ? stat("경기당 리바운드(평균)",pg(tot("reb") / tot("gp"))) : stat("3점슛 시도 비중",pct(divide(tot("tpa"),fga))),
stat("경기당 어시스트(평균)",pg(tot("ast") / tot("gp"))),
stat("공헌도 중앙값",pg(median(ps.map(p => p.effg))))
].join("")}</div>`;
}
const median = a => { const b = a.filter(finite).sort((x,y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };
function renderLeague(l) {
const C = LG[l];
const raw = db.raw[l];
const T = state.table["lg-" + l] ||= {sort:"effg",dir:-1,page:1,team:"all",pos:"all",qual:true};
let list = inLeague(l);
if (T.team !== "all") list = list.filter(p => p.team === T.team);
if (T.pos !== "all") list = list.filter(p => p.grp === T.pos);
if (T.qual) list = list.filter(p => p.qual);
const teams = (db.teams[l] || []).slice().sort((a,b) => String(a.ko).localeCompare(String(b.ko),"ko"));
const cards = ["effg","pts","reb","ast","stl","blk"].map(k => `<section class="card"><div class="card-title"><h3>${esc(M[k].label)}</h3></div>${rankList(leaders(l,k,5),M[k].get,M[k].f)}</section>`).join("");
const sub = C.eu ? `${C.nation} 1부 리그. 유럽리그 탭의 하위 리그입니다.` : l === "hs" ? "한국중고농구연맹 국내대회 남고부 경기 기록지의 숫자를 모아 만든 시즌 기록입니다. 전문가 유망주 보드를 함께 보여 줍니다." : l === "ucol" ? "KUSF 대학농구 U-리그 개인·팀 기록." : C.full;
return `${head(C.eu ? "유럽리그 · " + C.name : C.full || C.name,sub,`${raw?.season || ""} 시즌 · 출처 ${raw?.source || "수집 대기"}`)}
${["eu_bsl","eu_lnb","eu_bbl"].includes(l) ? `<p class="note"><strong>자동 갱신 제외(스냅샷)</strong> · ${esc(dateText(raw?.updated))} 기준. ${esc((db.status?.sources?.[l]?.note || "공식 기록 자동 접근 불가").replace(/^자동 갱신 제외\(스냅샷\)\s*·\s*/,""))}</p>` : isEurope(l) ? note(euUpdateStatus(l)) : ""}
${C.eu && db.status?.sources?.[l]?.mode && !["official","snapshot"].includes(db.status.sources[l].mode) ? `<p class="note">마지막 검증 결과 (${db.status.sources[l].validated || 0}/${db.status.sources[l].finished || 0}경기). 최근 경기에는 검증을 통과한 공식 기록을 표시합니다.</p>` : ""}
${C.eu && raw?.note ? `<p class="note">${esc(raw.note)}</p>` : ""}
${C.eu && raw?.sourcePage ? `<p class="note">출처: ${external(raw.sourcePage,"공식 경기 일정·결과")}</p>` : ""}
${C.eu || l === "eu" ? `<div class="section-head">${tabs("eu-league",EU.map(k => [k,LG[k].name]),l)}</div>` : ""}
${!raw ? `<div class="notice">${esc(C.name)} 기록 파일이 아직 수집되지 않았습니다. ${isEurope(l) ? "" : "자동 수집은 매시간 다시 시도합니다."}</div>` : ""}
${raw ? leagueAverages(l) : ""}
${l === "hs" ? hsNotes() : ""}
<section class="card section"><div class="card-title"><h2>순위</h2>${raw?.updated ? `<span class="pill">${esc(dateText(raw.updated))} 기준</span>` : ""}</div>${standingsTable(l)}</section>
<section class="section"><div class="section-head"><h2>부문별 리더</h2></div><div class="grid cards">${cards}</div></section>
<section class="card section"><div class="card-title"><h2>선수 기록</h2><span class="pill">경기당 평균 · 머리글을 누르면 정렬</span></div>
<div class="filters roster-filters"><label><span>팀</span><select data-action="lg-team" data-key="${l}"><option value="all">전체</option>${teams.map(t => `<option value="${esc(t.id)}" ${T.team === t.id ? "selected" : ""}>${esc(t.ko)}</option>`).join("")}</select></label>
<label><span>포지션</span><select data-action="lg-pos" data-key="${l}"><option value="all">전체</option>${["G","F","C"].map(x => `<option value="${x}" ${T.pos === x ? "selected" : ""}>${POSKO[x]}</option>`).join("")}</select></label>
<label><span>범위</span><select data-action="lg-qual" data-key="${l}"><option value="1" ${T.qual ? "selected" : ""}>순위권 선수만</option><option value="0" ${!T.qual ? "selected" : ""}>전체 선수</option></select></label></div>
${playerTable(list,"lg-" + l)}</section>
${recentGames(l)}
<p class="note section">${esc(DISCLAIMER)}</p>`;
}
function recentGames(l) {
const gs = (db.games[l] || []).slice(0,12);
if (!gs.length) return "";
const who = x => x ? `${esc(x.name)} ${fmt(x.pts)}점${finite(x.reb) ? " " + fmt(x.reb) + "리바" : ""}` : "—";
return `<section class="card section"><div class="card-title"><h2>최근 경기</h2><span class="pill">검증 통과 경기만 · ${esc(gs.length)}경기</span></div>
<div class="table-wrap" tabindex="0"><table><thead><tr><th class="left">일시</th><th class="left">대회</th><th class="left">홈</th><th>점수</th><th class="left">원정</th><th class="left">양 팀 최다 득점</th></tr></thead><tbody>${gs.map(g => `<tr><td class="left small">${esc(String(g.date).replace("T"," ").slice(0,16))}</td><td class="left small">${esc(g.competition || "")}${g.round ? " · " + esc(g.round) : ""}</td><td class="left">${teamLink(l,g.home)}</td><td class="num">${fmt(g.hs)} : ${fmt(g.as)}</td><td class="left">${teamLink(l,g.away)}</td><td class="left small">${who(g.top?.home)} / ${who(g.top?.away)}</td></tr>`).join("")}</tbody></table></div>
${note("각 경기는 선수별 득점 합계가 팀 최종 점수와 같고, 쿼터 점수 합이 최종 점수와 같은지 확인한 뒤 반영합니다.")}</section>`;
}
function hsNotes() {
const r = db.raw.hs;
if (!r) return "";
const pros = r.prospects || [];
return `${pros.length ? `<section class="card section"><div class="card-title"><h2>전문가 유망주 보드</h2><span class="pill">고3 기준</span></div><ol class="rank-list">${pros.map(x => { const p = x.pid && db.byId.get(x.pid); return `<li><span class="rank-number">${esc(x.rank)}</span>${logo(teamOf("hs",x.school))}<div class="rank-detail">${p ? playerLink(p) : `<span class="player-name">${esc(x.n)}</span>`}<small>${esc(x.school)} · ${esc(x.grade || "")} · ${esc(POSKO[posGroup(x.pos)] || x.pos || "")}${x.ht ? " · " + x.ht + "cm" : ""}</small><small class="muted">${esc(x.note)}</small></div></li>`; }).join("")}</ol>${r.prospectSource ? `<p class="small muted">출처: ${external(r.prospectSource.url,r.prospectSource.title)}</p>` : ""}</section>` : ""}
${r.note ? `<section class="card section"><div class="card-title"><h2>고교농구 기록 안내</h2></div><p>${esc(r.note)}</p>${r.sourcePage ? `<p class="small muted">출처: ${external(r.sourcePage,"한국중고농구연맹 국내대회 일정 및 결과")}</p>` : ""}</section>` : ""}`;
}
function euUpdateStatus(l) {
if (!db.raw[l]) return "자동 갱신 일시 중지";
if (["eu_bsl","eu_lnb","eu_bbl"].includes(l)) return "자동 갱신 제외(스냅샷)";
return db.raw[l]?.snapshot ? "자동 갱신 일시 중지 · 스냅샷" : "자동 갱신 일시 중지";
}
function renderEu() {
const all = inLeague("eu");
const rows = EU.map(l => { const ps = inLeague(l).filter(p => p.qual); const top = leaders(l,"effg",1)[0]; const lead = (db.teams[l] || []).filter(t => t.rank === 1)[0]; return `<tr><td class="left"><a class="text-link" href="${hashOf(l)}">${esc(LG[l].name)}</a><br><small class="muted">${esc(LG[l].nation)}</small></td><td class="left">${esc(euUpdateStatus(l))}<br><small class="muted">${esc(dateText(db.raw[l]?.updated))} 기준</small></td><td class="num">${fmt((db.teams[l] || []).length)}</td><td class="num">${fmt(ps.length)}</td><td class="left">${lead ? teamLink(l,lead.id) + ` <small class="muted">${fmt(lead.w)}승 ${fmt(lead.l)}패</small>` : "—"}</td><td class="left">${top ? playerLink(top) + ` <small class="muted">${pg(top.effg)}</small>` : "—"}</td></tr>`; }).join("");
return `${head("유럽리그","유럽 상위 10개 국내 리그를 한곳에 모았습니다. 하위 탭에서 리그별 순위와 기록을 봅니다.","유럽 국내 리그 통합")}
${note("유럽 국내 리그와 유로리그·유로컵의 기록 및 유럽 뉴스 자동 갱신을 일시 중지했습니다. 기존 기록은 계속 열람할 수 있습니다.")}
<div class="section-head">${tabs("eu-league",EU.map(k => [k,LG[k].name]),"")}</div>
<section class="card section"><div class="card-title"><h2>리그 한눈에 보기</h2></div><div class="table-wrap" tabindex="0"><table><thead><tr><th class="left">리그</th><th class="left">갱신 상태</th><th>팀</th><th>순위권 선수</th><th class="left">1위 팀</th><th class="left">공헌도 1위</th></tr></thead><tbody>${rows}</tbody></table></div>
${note("10개 리그는 유럽 클럽 대항전 성적·선수 수준·예산 규모를 함께 고려해 골랐습니다: 스페인·튀르키예·그리스·이탈리아·프랑스·독일·아드리아틱(ABA)·리투아니아·이스라엘·VTB.")}</section>
<div class="grid main-grid section"><section class="card"><div class="card-title"><h2>10개 리그 통합 공헌도 TOP10</h2></div>${rankList(leaders("eu","effg",10))}</section>
<section class="card"><div class="card-title"><h2>통합 득점 TOP10</h2></div>${rankList(leaders("eu","pts",10),M.pts.get,M.pts.f)}</section></div>
<section class="card section"><div class="card-title"><h2>통합 선수 기록</h2><span class="pill">${fmt(all.filter(p => p.qual).length)}명 · 순위권</span></div>${playerTable(all.filter(p => p.qual),"eu-all",{showLeague:true})}</section>`;
}

/* ---------- 팀 ---------- */
function startingFive(ps) {
const by = ps.slice().sort((a,b) => (finite(b.mpg) ? b.mpg - (a.mpg ?? 0) : (b.effg - a.effg)) || ((b.gs ?? 0) - (a.gs ?? 0)));
const five = [];
const need = {G:1,F:1,C:1};
for (const g of ["G","C","F"]) { const x = by.find(p => p.grp === g && !five.includes(p) && p.gp >= Math.max(1,(by[0]?.gp || 1) * .3)); if (x && need[g]) { five.push(x); need[g]--; } }
for (const p of by) { if (five.length >= 5) break; if (!five.includes(p)) five.push(p); }
return five.sort((a,b) => "GFC".indexOf(a.grp || "F") - "GFC".indexOf(b.grp || "F"));
}
function frontCard(l,t) {
const a = l === "kbl" ? db.front?.teams?.[t.id] || db.front?.teams?.[t.ko] : null;
if (!Array.isArray(a) || !a.length) return "";
const d = String(db.front.asOf || "").split("-");
return `<section class="card section"><div class="card-title"><h2>프런트·코칭 수뇌부</h2><span class="pill">${d.length === 3 ? `${+d[0]}년 ${+d[1]}월 ${+d[2]}일 기준` : "현재 기준"}</span></div>
<dl class="front-grid">${a.map(x => `<div><dt>${esc(x.role)}${x.new ? ' <span class="tier tier-elite">신임</span>' : ""}</dt><dd>${esc(x.name)}</dd>${x.memo ? `<small class="muted">${esc(x.memo)}</small>` : ""}</div>`).join("")}</dl></section>`;
}
function teamReview(l,t) {
const r = l === "kbl" ? db.reviews?.teams?.[t.id] || db.reviews?.teams?.[t.ko] : null;
if (!r?.text) return "";
return `<section class="card section"><div class="card-title"><h2>${esc(db.reviews.season || "")} 시즌 총평</h2>${db.reviews.asOf ? `<span class="pill">${esc(dateText(db.reviews.asOf))} 기준</span>` : ""}</div><h3 class="intro-title">${esc(r.headline)}</h3>${String(r.text).split(/\n+/).map(s => `<p class="intro-body">${esc(s)}</p>`).join("")}</section>`;
}
function renderTeam(l,id) {
const t = teamOf(l,id);
const ps = db.players.filter(p => p.league === l && p.team === t.id);
if (!LG[l] || !(db.teams[l] || []).some(x => x.id === String(id))) return head("팀을 찾지 못했습니다","주소가 바뀌었거나 아직 기록이 없는 팀입니다.") + `<p><a class="text-link" href="${hashOf(l)}">리그로 돌아가기</a></p>`;
const five = startingFive(ps);
const bench = ps.filter(p => !five.includes(p)).sort((a,b) => b.effg - a.effg);
const sixth = bench.find(p => p.gp >= Math.max(1,(five[0]?.gp || 1) * .4)) || bench[0];
const tot = k => ps.reduce((s,p) => s + (p[k] || 0),0);
const lite = ps.every(p => p.lite);
const ts = divide(tot("pts"),2 * (tot("fga") + .44 * tot("fta")));
const card = p => `<li><span class="rank-number">${esc(POSKO[p.grp]?.slice(0,1) || "·")}</span>${logo(t)}<div class="rank-detail">${playerLink(p)}<small>${esc(posText(p))}${finite(p.ht) ? " · " + p.ht + "cm" : ""} · ${finite(p.mpg) ? mmss(p.mpg) + "분 · " : ""}${pg(p.ppg)}점 ${pg(p.rpg)}리바 ${pg(p.apg)}어시</small></div><span class="rank-value num">${pg(p.effg)}</span></li>`;
return `<div class="page-head"><div class="row">${logo(t,true)}<div><div class="eyebrow">${esc(leagueName(l))} · ${esc(db.raw[l]?.season || "")} 시즌</div><h1>${esc(t.ko)}</h1><p>${finite(t.rank) ? `${t.rank}위 · ${fmt(t.w)}승 ${fmt(t.l)}패 · 승률 ${fmt(t.pct,3)}` : "순위 데이터 없음"}${t.conf ? " · " + esc(t.conf) : ""}${t.name && t.name !== t.ko ? " · " + esc(t.name) : ""}</p>${t.note ? `<p class="small">${esc(t.note)}</p>` : ""}</div></div></div>
<div class="stat-grid">${[
stat("경기당 득점",pg(t.ppg ?? divide(tot("pts"),Math.max(1,t.gp || Math.max(...ps.map(p => p.gp)))))),
stat("경기당 실점",pg(t.oppg)),
lite ? stat("등록 선수",fmt(ps.length) + "명") : stat("팀 TS%",pct(ts)),
lite ? stat("팀 리바운드 합(경기당)",pg(divide(tot("reb"),Math.max(...ps.map(p => p.gp),1)))) : stat("3점슛 시도 비중",pct(divide(tot("tpa"),tot("fga")))),
lite ? stat("팀 어시스트 합(경기당)",pg(divide(tot("ast"),Math.max(...ps.map(p => p.gp),1)))) : stat("어시스트/턴오버",fmt(divide(tot("ast"),tot("tov")),2)),
stat("기록 선수",fmt(ps.length) + "명")
].join("")}</div>
${frontCard(l,t)}
<div class="grid main-grid section">
<section class="card"><div class="card-title"><h2>예상 주전 5인</h2><span class="pill">${finite(five[0]?.mpg) ? "출전시간·포지션 기준" : "공헌도·포지션 기준"}</span></div><ol class="rank-list">${five.map(card).join("")}</ol>
${note("가드·포워드·센터가 한 명씩은 들어가도록 출전시간이 가장 긴 선수부터 채운 추정 라인업입니다. 실제 선발 명단과 다를 수 있습니다.")}</section>
<section class="card"><div class="card-title"><h2>이 팀의 식스맨</h2><span class="pill">벤치 공헌도 1위</span></div>${sixth ? `<ol class="rank-list">${card(sixth)}</ol><p class="small">${esc(sixth.name)}는 예상 주전 5인 밖에서 가장 높은 공헌도(${pg(sixth.effg)})를 기록 중입니다.${finite(sixth.mpg) ? ` 경기당 ${mmss(sixth.mpg)}분을 뛰며 ${pg(sixth.ppg)}점을 보탭니다.` : ""}</p>` : empty("벤치 선수 기록이 아직 없습니다.")}
<h3 class="section">팀 내 부문 1위</h3><ul class="brief-list">${["pts","reb","ast","stl","blk"].map(k => { const b = ps.filter(p => finite(M[k].get(p))).sort((a,b) => M[k].get(b) - M[k].get(a))[0]; return b ? `<li>${esc(M[k].label)} · ${playerLink(b)} <span class="num">${M[k].f(M[k].get(b))}</span></li>` : ""; }).join("")}</ul></section></div>
${teamReview(l,t)}
<section class="card section"><div class="card-title"><h2>선수단 기록</h2><span class="pill">경기당 평균</span></div>${playerTable(ps,"team-" + l + "-" + t.id,{noTeam:true,per:40})}</section>
<section class="card section"><div class="card-title"><h2>${esc(t.ko)} 뉴스 찾아보기</h2></div><p>${external("https://news.google.com/search?q=" + enc((l === "kbl" || l === "ucol" || l === "hs" ? t.ko + " 농구" : (t.name || t.ko) + " basketball")) + "&hl=ko&gl=KR&ceid=KR:ko","구글 뉴스에서 이 팀 소식 보기")}</p></section>`;
}

/* ---------- 선수 ---------- */
function bar(label,v,shown) {
if (!finite(v)) return "";
return `<div class="bar-row"><div class="row spread"><span>${esc(label)}</span><span class="num">${esc(shown)} · 상위 ${Math.max(1,Math.round(100 - v))}%</span></div><div class="track"><div class="fill" style="width:${Math.max(2,Math.min(100,v)).toFixed(0)}%"></div></div></div>`;
}
function renderPlayer(id) {
const p = db.byId.get(id);
if (!p) return head("선수를 찾지 못했습니다","선수 검색에서 이름으로 다시 찾아보세요.") + `<p><a class="text-link" href="#search">선수 검색</a></p>`;
const t = teamOf(p.league,p.team);
const pool = inLeague(p.league).filter(x => x.qual);
const C = LG[p.league];
const per = C.min;
const lite = p.lite;
const prof = [["리그",leagueName(p.league)],["소속",teamLink(p.league,p.team)],["포지션",esc(posText(p))],["신장",finite(p.ht) ? p.ht + "cm" : "—"],["체중",finite(p.wt) ? p.wt + "kg" : "—"],["나이",finite(p.age) ? `만 ${p.age}세` : p.grade ? esc(p.grade) : "—"],["국적",esc(p.nat || (["kbl","ucol","hs"].includes(p.league) ? "" : "—")) || "—"],["영문명",esc(p.en && p.en !== p.name ? p.en : "—")]].filter(([k,v]) => !(k === "국적" && v === "—" && ["ucol","hs"].includes(p.league)));
const bars = [["득점",M.pts],["리바운드",M.reb],["어시스트",M.ast],["스틸",M.stl],["블록",M.blk],["3점슛 성공률",M.tpp],["TS%",M.ts],["공헌도",M.effg]].map(([lab,m]) => bar(lab,pctile(p,m.get,pool.filter(x => !m.qual || m.qual(x))),m.f(m.get(p)))).join("");
const rate = k => fmt(p.per(k),1);
return `<div class="page-head"><div class="row">${logo(t,true)}<div><div class="eyebrow">${esc(leagueName(p.league))} · ${esc(t.ko)}</div><h1>${esc(p.name)}</h1><p>${tierBadge(p)} ${p.rank ? `리그 공헌도 ${p.rank}위 / ${pool.length}명` : "순위권 출전 기준 미달"}</p></div></div>
<div class="row"><a class="btn" href="#compare/${enc(p.id)}">이 선수와 비교</a></div></div>
<section class="card"><div class="card-title"><h2>기본 정보</h2>${p.jersey ? `<span class="pill">등번호 ${esc(p.jersey)}</span>` : ""}</div><dl class="profile-grid">${prof.map(([k,v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join("")}</dl>
${p.note ? `<p class="section">${esc(p.note)}</p>` : ""}${p.src?.url ? `<p class="small muted">기록 출처: ${external(p.src.url,p.src.title || "대회 기록 기사")}</p>` : ""}</section>
<section class="card section"><div class="card-title"><h2>${esc(db.raw[p.league]?.season || "")} 시즌 기록</h2><span class="pill">경기당 평균</span></div>
<div class="stat-grid">${[
stat("경기",fmt(p.gp),finite(p.gs) ? `선발 ${fmt(p.gs)}` : ""),
finite(p.mpg) ? stat("출전시간",mmss(p.mpg)) : "",
stat("득점",pg(p.ppg)),stat("리바운드",pg(p.rpg),finite(p.orpg) ? `공격 ${pg(p.orpg)} · 수비 ${pg(p.drpg)}` : ""),stat("어시스트",pg(p.apg)),stat("스틸",pg(p.spg)),stat("블록",pg(p.bpg)),
finite(p.tpg) ? stat("턴오버",pg(p.tpg)) : "",
lite ? stat("2점슛 성공률",pct(p.p2)) : stat("야투율",pct(p.fgp),`${fmt(p.fgm)}/${fmt(p.fga)}`),
stat("3점슛 성공률",pct(p.tpp),finite(p.tpa) ? `${fmt(p.tpm)}/${fmt(p.tpa)}` : ""),
stat("자유투 성공률",pct(p.ftp),finite(p.fta) ? `${fmt(p.ftm)}/${fmt(p.fta)}` : ""),
lite ? "" : stat("TS%",pct(p.ts),"슈팅 효율"),
lite ? "" : stat("eFG%",pct(p.efg)),
stat(lite ? "간이 공헌도" : "공헌도(EFF)",pg(p.effg),`시즌 합계 ${fmt(p.eff)}`),
finite(p.pir) ? stat("PIR(유로리그)",pg(divide(p.pir,p.gp))) : ""
].join("")}</div></section>
<div class="grid two section"><section class="card"><div class="card-title"><h2>리그 내 위치</h2><span class="pill">순위권 ${fmt(pool.length)}명 대비</span></div>${bars || empty("비교할 리그 기록이 부족합니다.")}</section>
<section class="card"><div class="card-title"><h2>${per}분 환산 기록</h2><span class="pill">${esc(leagueName(p.league))} 정규 경기 시간</span></div>${finite(p.min) && p.min > 0 ? `<div class="stat-grid">${[stat("득점",rate("pts")),stat("리바운드",rate("reb")),stat("어시스트",rate("ast")),stat("스틸+블록",fmt((p.per("stl") || 0) + (p.per("blk") || 0),1)),stat("턴오버",rate("tov")),stat("공헌도",fmt(p.per("eff"),1))].join("")}</div>${note("출전시간이 다른 선수끼리 비교하려고 한 경기를 처음부터 끝까지 뛰었다고 가정해 늘린 값입니다. 출전시간이 짧으면 크게 부풀 수 있습니다.")}` : empty("이 리그는 출전시간이 공개되지 않아 환산 기록을 계산할 수 없습니다.")}</section></div>
${similarSection(p)}
<section class="card section"><div class="card-title"><h2>더 알아보기</h2></div><p>${external("https://news.google.com/search?q=" + enc((["kbl","ucol","hs"].includes(p.league) ? p.name + " 농구" : (p.en || p.name) + " basketball")) + "&hl=ko&gl=KR&ceid=KR:ko","구글 뉴스에서 이 선수 소식 보기")}</p></section>`;
}

/* ---------- 유사 선수 (식스맨 컴프) ---------- */
const TOOLS = [["sco","득점력",1],["eff","슈팅 효율",.8],["three","3점",1],["rim","자유투 획득",.6],["reb","리바운드",1.1],["pass","패스",1.1],["def","수비 활동",.8],["care","볼 관리",.5],["size","사이즈",1.2]];
const COMP_COLS = ["kbl","nba","el","eu","ncaa"];
const POOL_N = {kbl:60,nba:90,el:70,eu:160,ncaa:120,ucol:50,hs:30};
const compCache = new Map();
function rawTools(p) {
const per = k => finite(p.min) && p.min > 0 ? p[k] / p.min * 36 : divide(p[k],p.gp);
const shots = (p.fga || 0) + .44 * (p.fta || 0);
const r = {sco:per("pts"),reb:per("reb"),pass:per("ast"),def:(per("stl") || 0) + (per("blk") || 0) * 1.2,size:finite(p.ht) ? p.ht : null};
r.eff = finite(p.ts) ? {v:p.ts,n:shots,k:120} : finite(p.p2) ? {v:(p.p2 * 2 + (p.ftp ?? .7)) / 3,n:p.gp * 8,k:60} : null;
r.three = finite(p.tpa) && p.fga > 0 ? {v:p.tpp ?? 0,n:p.tpa,k:80,vol:p.tpa / p.fga} : finite(p.tpp) ? {v:p.tpp,n:p.gp * 3,k:40,vol:null} : null;
r.rim = finite(p.fta) && p.fga > 0 ? p.fta / p.fga : null;
r.care = finite(p.tov) && (shots + (p.ast || 0) + p.tov) > 0 ? -(p.tov / (shots + (p.ast || 0) + p.tov)) : null;
return r;
}
function leagueToolStats(l) {
if (compCache.has(l)) return compCache.get(l);
const ps = db.players.filter(p => p.league === l && p.qual);
const raws = ps.map(rawTools);
const mean = k => { const a = raws.map(r => r[k]).filter(v => finite(v)); return a.length ? a.reduce((s,x) => s + x,0) / a.length : null; };
const meanO = (k,f) => { const a = raws.map(r => r[k]).filter(Boolean).map(f).filter(finite); return a.length ? a.reduce((s,x) => s + x,0) / a.length : null; };
const st = {mu:{},sd:{}};
for (const [k] of TOOLS) {
let vals;
if (k === "eff" || k === "three") {
const mu = meanO(k,o => o.v); st.mu[k + "v"] = mu;
if (k === "three") st.mu.vol = meanO(k,o => o.vol);
vals = raws.map(r => toolValue(k,r,st)).filter(finite);
} else vals = raws.map(r => r[k]).filter(finite);
const mu = vals.length ? vals.reduce((s,x) => s + x,0) / vals.length : 0;
const sd = vals.length > 2 ? Math.sqrt(vals.reduce((s,x) => s + (x - mu) ** 2,0) / (vals.length - 1)) : 1;
st.mu[k] = mu; st.sd[k] = sd || 1;
}
compCache.set(l,st);
return st;
}
function toolValue(k,r,st) {
const o = r[k];
if (k === "eff") return o ? (o.v * o.n + (st.mu.effv ?? o.v) * o.k) / (o.n + o.k) : null;
if (k === "three") {
if (!o) return null;
const acc = (o.v * o.n + (st.mu.threev ?? o.v) * o.k) / (o.n + o.k);
return finite(o.vol) && finite(st.mu.vol) ? acc * 2 + o.vol : acc * 2 + (st.mu.vol ?? 0);
}
return r[k];
}
function compTools(p) {
if (p._tools) return p._tools;
const st = leagueToolStats(p.league);
const r = rawTools(p);
const g = {};
for (const [k] of TOOLS) {
if (k === "size") { g.size = finite(r.size) ? clampGrade(50 + (r.size - 198) / 1.2) : null; continue; }
const v = toolValue(k,r,st);
g[k] = finite(v) ? clampGrade(50 + 10 * (v - st.mu[k]) / st.sd[k]) : null;
}
return (p._tools = g);
}
const clampGrade = x => Math.max(20,Math.min(80,Math.round(x / 5) * 5));
function archetype(g,p) {
const v = k => g[k] ?? 50;
const big = p.grp === "C" || v("size") >= 65;
if (big && v("three") >= 55) return "스트레치 빅맨";
if (big && v("def") >= 60 && v("reb") >= 60) return "림 프로텍터";
if (big && v("pass") >= 60) return "하이포스트 연결형 빅맨";
if (big && v("reb") >= 60) return "리바운드형 빅맨";
if (v("pass") >= 65 && v("sco") >= 60) return "공격형 플레이메이커";
if (v("pass") >= 62) return "패스 퍼스트 가드";
if (v("sco") >= 65 && v("eff") >= 55) return "고효율 1옵션 스코어러";
if (v("sco") >= 62) return "볼륨 스코어러";
if (v("three") >= 60 && v("def") >= 55) return "3&D 윙";
if (v("three") >= 60) return "스페이싱 슈터";
if (v("def") >= 62) return "수비형 롤플레이어";
if (v("reb") >= 60) return "궂은일 담당 포워드";
return "다재다능형 롤플레이어";
}
function compPool(l,amateurTarget) {
const key = "pool-" + l;
if (compCache.has(key)) return compCache.get(key);
const src = l === "eu" ? db.players.filter(p => LG[p.league].eu && p.qual) : db.players.filter(p => p.league === l && p.qual);
const a = src.slice().sort((x,y) => (y.eff40 ?? y.effg * 2) - (x.eff40 ?? x.effg * 2)).slice(0,POOL_N[l] || 60);
compCache.set(key,a);
return a;
}
const GRP_GAP = {GG:0,FF:0,CC:0,GF:3,FG:3,FC:3,CF:3,GC:9,CG:9};
function compDistance(p,x) {
const a = compTools(p),b = compTools(x);
let s = 0,w = 0;const shared = [];
for (const [k,label,wt] of TOOLS) {
if (!finite(a[k]) || !finite(b[k])) continue;
const d = a[k] - b[k];
s += wt * d * d; w += wt;
if (Math.abs(d) <= 5 && a[k] >= 55) shared.push(label);
}
if (w < 3.5) return null;
let dist = Math.sqrt(s / w);
const notes = [];
if (p.grp && x.grp) { const g = GRP_GAP[p.grp + x.grp] ?? 0; dist += g; if (!g) notes.push("같은 포지션"); }
if (finite(p.ht) && finite(x.ht) && Math.abs(p.ht - x.ht) <= 3) notes.push("비슷한 체격");
if (finite(p.age) && finite(x.age) && !LG[p.league].amateur && !LG[x.league].amateur) { const gap = Math.abs(p.age - x.age); if (gap > 5) dist += Math.min(3,(gap - 5) * .5); if (gap <= 2) notes.push("비슷한 나이"); }
return {dist,shared,notes};
}
function similarPlayers(p) {
const cols = (p.league === "hs" ? ["hs","ucol"] : p.league === "ucol" ? ["ucol"] : []).concat(COMP_COLS);
const out = {};
for (const c of cols) {
out[c] = compPool(c).filter(x => x.id !== p.id).map(x => { const r = compDistance(p,x); return r && {x,score:Math.max(0,Math.min(99,Math.round(100 - r.dist * 2.2))),shared:r.shared,notes:r.notes}; }).filter(Boolean).sort((a,b) => b.score - a.score || b.x.effg - a.x.effg).slice(0,3);
}
return out;
}
function toolBar(g) {
return `<div class="tool-row">${TOOLS.filter(([k]) => finite(g[k])).map(([k,label]) => `<span class="tool"><small>${esc(label)}</small><b class="num">${g[k]}</b></span>`).join("")}</div>`;
}
function similarSection(p) {
if (!p.qual && !LG[p.league].amateur) return `<section class="card section"><div class="card-title"><h2>유사 선수</h2></div>${empty("출전 경기가 적어 툴 등급을 매기기 어렵습니다. 리그 출전 기준(최다 경기의 40%, 경기당 10분)을 넘기면 유사 선수를 찾아 드립니다.")}</section>`;
const sims = similarPlayers(p);
const me = compTools(p);
const col = c => { const a = sims[c] || []; return `<section class="card sim-col"><div class="card-title"><h3>${esc(topName(c))}</h3><span class="pill">상위 ${POOL_N[c]}명 중</span></div>
${a.length ? `<ol class="sim-list">${a.map(({x,score,shared,notes}) => `<li><div class="row spread"><span>${logo(teamOf(x.league,x.team))} ${playerLink(x)}</span><span class="sim-score num" title="유사도">${score}</span></div>
<small class="muted">${esc(teamOf(x.league,x.team).ko)}${LG[x.league].eu ? " · " + esc(leagueName(x.league)) : ""} · ${esc(posText(x))} · ${esc(archetype(compTools(x),x))}</small>
<small class="sim-why">${shared.length ? "닮은 툴: " + esc(shared.slice(0,3).join(" · ")) : "툴 분포가 가장 가까움"}${notes.length ? " · " + esc(notes.slice(0,2).join(" · ")) : ""} · <a class="text-link" href="#compare/${enc(p.id)}/${enc(x.id)}">비교</a></small></li>`).join("")}</ol>` : empty(`${topName(c)} 기록이 아직 없거나 비교할 상위권 선수가 없습니다.`)}</section>`; };
const cols = Object.keys(sims);
return `<section class="section"><div class="section-head"><h2>유사 선수</h2><span class="muted small">${esc(archetype(me,p))} · 리그별 상위권에서 툴 구성이 가장 닮은 3명</span></div>
<div class="card sim-tools"><div class="row spread"><strong>${esc(p.name)}의 툴 등급</strong><small class="muted">20-80 스카우팅 스케일 · 리그 평균 50 · 사이즈는 198cm=50</small></div>${toolBar(me)}</div>
<div class="sim-grid${cols.length >= 4 ? " four" : ""}">${cols.map(col).join("")}</div>
${note("스카우트가 쓰는 20-80 등급으로 득점력·슈팅 효율·3점·자유투 획득·리바운드·패스·수비 활동·볼 관리·사이즈를 리그 안에서 환산한 뒤, 툴 구성·포지션·체격·나이가 가까운 순으로 골랐습니다. 슈팅 비율은 시도가 적으면 리그 평균 쪽으로 보정합니다. 프로 선수의 비교 대상에는 고교·대학 선수를 넣지 않습니다. 유사도는 100에 가까울수록 닮았다는 뜻이며 같은 실력이라는 뜻은 아닙니다.")}</section>`;
}

/* ---------- 검색 ---------- */
const qsNorm = s => String(s ?? "").normalize("NFKC").toLocaleLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[\s.\-']/g,"");
function quickFind(q,limit=8,exclude="") {
const k = qsNorm(q);
if (!k) return [];
const hits = [];
for (const p of db.players) {
if (p.id === exclude) continue;
let best = -1;
for (const n of [p.name,p.en,...(p.alias || [])]) { if (!n) continue; const i = qsNorm(n).indexOf(k); if (i >= 0 && (best < 0 || i < best)) best = i; }
if (best < 0) continue;
hits.push([best === 0 ? 0 : 1,p.qual ? 0 : 1,-(p.effg || 0),p]);
}
hits.sort((a,b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
return hits.slice(0,limit).map(x => x[3]);
}
function markName(name,q) {
const n = String(name),k = String(q).trim();
const i = k ? n.toLocaleLowerCase().indexOf(k.toLocaleLowerCase()) : -1;
return i < 0 ? esc(n) : esc(n.slice(0,i)) + "<mark>" + esc(n.slice(i,i + k.length)) + "</mark>" + esc(n.slice(i + k.length));
}
function renderSearch() {
const S = state.search;
let a = S.league === "all" ? db.players.slice() : inLeague(S.league);
if (S.q) { const k = qsNorm(S.q); a = a.filter(p => [p.name,p.en,...(p.alias || [])].some(n => n && qsNorm(n).includes(k))); }
if (S.pos !== "all") a = a.filter(p => p.grp === S.pos);
if (S.tier !== "all") a = a.filter(p => p.tier === S.tier);
const opts = [["all","전체 리그"],...TOP.filter(k => k !== "eu").map(k => [k,topName(k)]),["eu","유럽리그 전체"],...EU.map(k => [k,"· " + LG[k].name])];
return `${head("선수 검색","KBL·고교·대학·NBA·NCAA·유로리그·유럽 10개 리그 선수를 한글·영문 이름으로 찾습니다.")}
<section class="card"><div class="filters"><label><span>이름</span><input type="search" data-action="s-q" value="${esc(S.q)}" placeholder="예: 허웅, 요키치, Jokic"></label>
<label><span>리그</span><select data-action="s-league">${opts.map(([v,l]) => `<option value="${v}" ${S.league === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
<label><span>포지션</span><select data-action="s-pos"><option value="all">전체</option>${["G","F","C"].map(x => `<option value="${x}" ${S.pos === x ? "selected" : ""}>${POSKO[x]}</option>`).join("")}</select></label>
<label><span>분류</span><select data-action="s-tier"><option value="all">전체</option>${Object.entries(TIER).map(([k,[l]]) => `<option value="${k}" ${S.tier === k ? "selected" : ""}>${l}</option>`).join("")}</select></label></div></section>
<section class="card section"><div class="card-title"><h2>검색 결과</h2><span class="pill">${fmt(a.length)}명</span></div>${a.length ? playerTable(a,"search",{showLeague:true}) : empty("조건에 맞는 선수가 없습니다. 이름 일부만 입력하거나 리그를 '전체'로 바꿔 보세요.")}</section>`;
}

/* ---------- 비교 ---------- */
const CMP = [["ppg","득점",pg],["rpg","리바운드",pg],["apg","어시스트",pg],["spg","스틸",pg],["bpg","블록",pg],["tpg","턴오버",pg,true],["fgp","야투율",v => pct(v)],["tpp","3점슛 성공률",v => pct(v)],["ftp","자유투 성공률",v => pct(v)],["ts","TS%",v => pct(v)],["mpg","출전시간",mmss],["effg","공헌도",pg]];
function cmpSlot(side,p,other) {
const input = `<div class="qsearch"><svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M11 11l3.6 3.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><input type="search" autocomplete="off" spellcheck="false" data-mode="cmp-${side}" data-other="${esc(other?.id || "")}" placeholder="${p ? "다른 선수로 바꾸기" : "비교할 선수 이름 입력"}" aria-label="${side === "a" ? "첫 번째" : "두 번째"} 비교 선수 검색" role="combobox" aria-expanded="false" aria-controls="qs-${side}" aria-autocomplete="list"><ul id="qs-${side}" class="qs-list" role="listbox" hidden></ul></div>`;
if (!p) {
const pool = (other ? ranked(other.league).filter(x => x.id !== other.id) : ranked("kbl")).slice(0,4);
const href = x => "#compare/" + (side === "a" ? enc(x.id) + (other ? "/" + enc(other.id) : "") : (other ? enc(other.id) : "") + "/" + enc(x.id));
return `<section class="cmp-slot" data-side="${side}"><span class="eyebrow">${side === "a" ? "선수 A" : "선수 B"}</span><h2>선수를 골라 주세요</h2><p class="muted">이름 일부만 입력해도 찾습니다.</p>${input}${pool.length ? `<p class="note">추천: ${pool.map(x => `<a class="text-link" href="${href(x)}">${esc(x.name)}</a>`).join(" · ")}</p>` : ""}</section>`;
}
return `<section class="cmp-slot" data-side="${side}"><span class="eyebrow">${side === "a" ? "선수 A" : "선수 B"}</span><div class="row">${logo(teamOf(p.league,p.team))}<h2><a href="#player/${enc(p.id)}">${esc(p.name)}</a></h2>${tierBadge(p)}</div><p class="muted">${esc(leagueName(p.league))} · ${esc(teamOf(p.league,p.team).ko)} · ${esc(posText(p))}${finite(p.ht) ? " · " + p.ht + "cm" : ""}</p>${input}</section>`;
}
function renderCompare(a,b) {
const A = a ? db.byId.get(a) : null,B = b ? db.byId.get(b) : null;
let body = "";
if (A && B) {
const rows = CMP.filter(([k]) => finite(A[k]) || finite(B[k])).map(([k,label,f,low]) => {
const x = A[k],y = B[k];
const win = finite(x) && finite(y) && x !== y ? ((low ? x < y : x > y) ? "a" : "b") : "";
return `<tr><th scope="row">${esc(label)}</th><td class="num${win === "a" ? " win" : ""}">${f(x)}</td><td class="num${win === "b" ? " win" : ""}">${f(y)}</td></tr>`;
}).join("");
const ga = compTools(A),gb = compTools(B);
const bars = TOOLS.filter(([k]) => finite(ga[k]) || finite(gb[k])).map(([k,label]) => `<div class="cmp-bar"><span class="label">${esc(label)}</span><span class="bar a"><i style="width:${((ga[k] ?? 20) - 20) / .6}%"></i></span><span class="v num">${ga[k] ?? "—"}</span><span class="bar b"><i style="width:${((gb[k] ?? 20) - 20) / .6}%"></i></span><span class="v num">${gb[k] ?? "—"}</span></div>`).join("");
const d = compDistance(A,B);
body = `<section class="card section"><div class="card-title"><h2>경기당 기록 비교</h2><span class="pill">${esc(leagueName(A.league))} vs ${esc(leagueName(B.league))}</span></div><div class="table-wrap"><table class="cmp-table"><thead><tr><th></th><th>${esc(A.name)}</th><th>${esc(B.name)}</th></tr></thead><tbody>${rows}</tbody></table></div>
${A.league !== B.league ? note("다른 리그 선수의 기록은 리그 수준·경기 시간(NBA 48분, 그 밖의 리그 40분)·경기 수가 달라 그대로 비교하기 어렵습니다. 아래 툴 등급은 각자의 리그 안에서 환산한 값입니다.") : ""}</section>
<section class="card section"><div class="card-title"><h2>툴 등급 비교</h2>${d ? `<span class="pill">유사도 ${Math.max(0,Math.min(99,Math.round(100 - d.dist * 2.2)))}</span>` : ""}</div><div class="cmp-legend"><span class="a">${esc(A.name)} · ${esc(archetype(ga,A))}</span><span class="b">${esc(B.name)} · ${esc(archetype(gb,B))}</span></div><div class="cmp-bars">${bars}</div></section>`;
} else body = note("두 선수를 모두 고르면 경기당 기록과 툴 등급을 나란히 보여 줍니다. 선수 화면의 '비교' 링크로 바로 올 수도 있습니다.");
return `${head("선수 비교","두 선수를 골라 경기당 기록과 20-80 툴 등급을 나란히 봅니다. 리그가 달라도 비교할 수 있습니다.")}<div class="cmp-pick">${cmpSlot("a",A,B)}${cmpSlot("b",B,A)}</div>${body}`;
}

/* ---------- 뉴스·칼럼·용어 ---------- */
function renderNews() {
const l = state.newsLeague;
return `${head("뉴스","리그별 화제성 순 뉴스입니다. 여러 매체가 같은 이슈를 다룰수록 위로 올라옵니다.")}
<div class="section-head">${tabs("news-league",["kbl","nba","el","eu","ncaa","ucol","hs"].map(k => [k,topName(k)]),l,true)}</div>
<section class="card news-list">${newsList(l,30)}</section>${isEurope(l) ? note("자동 갱신 일시 중지 · 이전에 수집한 뉴스입니다.") : db.news.collected ? note("수집: " + db.news.collected) : ""}`;
}
const LEVELS = ["입문","초급","중급","고급","전문가"];
function renderColumns() {
const cs = db.columns;
return `${head("칼럼","농구를 보는 눈을 단계별로 넓히는 읽을거리입니다. 입문부터 전문가까지 순서대로 읽으면 좋습니다.")}
${cs.length ? `<div class="grid cards">${cs.map(c => `<a class="card column-card" href="#column/${enc(c.id)}"><div class="row"><span class="pill">${esc(c.level)}</span><span class="muted small">${esc(c.minutes || "")}${c.minutes ? "분" : ""}</span></div><h3>${esc(c.title)}</h3><p class="muted">${esc(c.summary)}</p></a>`).join("")}</div>` : empty("칼럼을 준비하고 있습니다.")}`;
}
function renderColumn(id) {
const c = db.columns.find(x => x.id === id);
if (!c) return head("칼럼을 찾지 못했습니다") + `<a class="text-link" href="#columns">칼럼 목록</a>`;
const body = (c.body || []).map(b => typeof b === "string" ? `<p>${esc(b)}</p>` : b.h ? `<h3>${esc(b.h)}</h3>` : b.ul ? `<ul>${b.ul.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : "").join("");
return `<article class="article card"><header class="article-header"><div class="eyebrow">${esc(c.level)} 칼럼</div><h1>${esc(c.title)}</h1><p class="muted">${esc(c.summary)}</p></header><div class="prose">${body}</div>${c.refs?.length ? `<h3>참고 자료</h3><ul class="refs">${c.refs.map(r => `<li>${external(r.url,r.title)}</li>`).join("")}</ul>` : ""}<p class="section"><a class="text-link" href="#columns">← 칼럼 목록</a></p></article>`;
}
function renderGlossary() {
const q = qsNorm(state.glossQ);
const lv = state.glossLevel;
const list = db.glossary.filter(t => (lv === "all" || t.level === lv) && (!q || qsNorm(t.term + (t.en || "") + t.short).includes(q)));
return `${head("용어사전","이 사이트에 나오는 농구 기록·분석 용어를 쉬운 말로 풀었습니다.")}
<section class="card"><div class="filters"><label><span>용어 찾기</span><input type="search" data-action="g-q" value="${esc(state.glossQ)}" placeholder="예: TS%, 공헌도, 더블더블"></label><label><span>난이도</span><select data-action="g-level"><option value="all">전체</option>${LEVELS.map(l => `<option ${lv === l ? "selected" : ""}>${l}</option>`).join("")}</select></label></div></section>
<div class="gl-grid section">${list.length ? list.map(t => `<article class="gl-card card" id="g-${esc(t.id)}"><div class="gl-head"><h3>${esc(t.term)}</h3><span class="pill">${esc(t.level)}</span></div>${t.en ? `<p class="muted small">${esc(t.en)}</p>` : ""}<p>${esc(t.short)}</p>${t.formula ? `<dl class="gl-dl"><dt>계산</dt><dd>${esc(t.formula)}</dd>${t.read ? `<dt>읽는 법</dt><dd>${esc(t.read)}</dd>` : ""}</dl>` : ""}</article>`).join("") : empty("찾는 용어가 없습니다.")}</div>`;
}

/* ---------- 라우팅 ---------- */
function route() {
const h = decodeURIComponent(location.hash.slice(1) || "home");
const [a,b,c] = h.split("/");
return {a,b,c};
}
function render() {
const app = $("#app");
if (!ready) return;
const {a,b,c} = route();
let html;
compCache.clear();
try {
if (a === "home") html = renderHome();
else if (a === "eu" && !b) html = renderEu();
else if (a === "eu" && LG["eu_" + b]) html = renderLeague("eu_" + b);
else if (LG[a] && !LG[a].eu) html = renderLeague(a);
else if (a === "team" && LG[b]) html = renderTeam(b,c);
else if (a === "player") html = renderPlayer(b);
else if (a === "search") html = renderSearch();
else if (a === "compare") html = renderCompare(b,c);
else if (a === "news") html = renderNews();
else if (a === "columns") html = renderColumns();
else if (a === "column") html = renderColumn(b);
else if (a === "glossary") html = renderGlossary();
else html = head("페이지를 찾지 못했습니다") + `<a class="text-link" href="#home">홈으로</a>`;
} catch (e) { console.error(e); html = `<div class="notice">화면을 그리다 문제가 생겼습니다: ${esc(e.message)}</div>`; }
app.innerHTML = html;
app.setAttribute("aria-busy","false");
const cur = a === "player" || a === "team" ? null : a === "column" ? "columns" : a;
document.querySelectorAll(".nav a").forEach(x => { const t = x.getAttribute("href").slice(1); if (t === cur || (a === "team" && t === groupOf(b)) || (a === "player" && db.byId.get(b) && t === groupOf(db.byId.get(b).league))) x.setAttribute("aria-current","page"); else x.removeAttribute("aria-current"); });
const currentLeague = a === "home" ? state.homeLeague : a === "news" ? state.newsLeague :
  a === "player" ? db.byId.get(b)?.league : a === "team" ? b : a === "eu" && b ? "eu_" + b : a;
const u = $("#updated");
if (u) u.textContent = isEurope(currentLeague) ? "자동 갱신 중지" : dateText(db.updated);
const bad = Object.entries(db.status?.sources || {}).filter(([,v]) => v && v.ok === false && v.mode !== "snapshot").map(([k]) => k === "news" ? "뉴스" : leagueName(k));
const iss = $("#issues"); if (iss) iss.innerHTML = bad.length ? `<details class="notice"><summary>최근 자동 수집에 실패한 리그 ${bad.length}곳 · 이전 기록을 보여 줍니다</summary><ul>${bad.map(x => `<li>${esc(x)}</li>`).join("")}</ul></details>` : "";
}
const scrollTop = () => { try { window.scrollTo(0,0); } catch {} };

/* ---------- 이벤트 ---------- */
function onAction(el,ev) {
const act = el.dataset.action,v = el.dataset.value ?? el.value,key = el.dataset.key;
const T = key ? (state.table[key] ||= {sort:"effg",dir:-1,page:1,team:"all",pos:"all",qual:true}) : null;
switch (act) {
case "home-league": state.homeLeague = v; break;
case "metric": state.metric = v; break;
case "eu-league": location.hash = hashOf(v); return;
case "sort": if (T.sort === v) T.dir *= -1; else { T.sort = v; T.dir = -1; } T.page = 1; break;
case "page": T.page = Math.max(1,+v); break;
case "lg-team": T.team = v; T.page = 1; break;
case "lg-pos": T.pos = v; T.page = 1; break;
case "lg-qual": T.qual = v === "1"; T.page = 1; break;
case "ncaa-conf": state.ncaaConf = v; break;
case "s-q": state.search.q = v; (state.table.search ||= {}).page = 1; break;
case "s-league": state.search.league = v; (state.table.search ||= {}).page = 1; break;
case "s-pos": state.search.pos = v; (state.table.search ||= {}).page = 1; break;
case "s-tier": state.search.tier = v; (state.table.search ||= {}).page = 1; break;
case "news-league": state.newsLeague = v; break;
case "g-q": state.glossQ = v; break;
case "g-level": state.glossLevel = v; break;
case "reload": db.players = []; db.byId = new Map(); db.missing = []; ready = false; loadAll().then(render); return;
default: return;
}
const focusAct = ev && ev.type === "input" ? act : null;
render();
if (focusAct) { const f = document.querySelector(`[data-action="${focusAct}"]`); if (f) { f.focus(); try { f.setSelectionRange(f.value.length,f.value.length); } catch {} } }
}
if (typeof document !== "undefined" && document.addEventListener) {
document.addEventListener("click",e => { const el = e.target.closest && e.target.closest("button[data-action]"); if (el) onAction(el,e); if (!e.target.closest || !e.target.closest(".qsearch")) closeQuick(); });
document.addEventListener("change",e => { if (e.target.matches && e.target.matches("select[data-action]")) onAction(e.target,e); });
let inputTimer;
document.addEventListener("input",e => {
const t = e.target;
if (t.matches && t.matches(".qsearch input")) { openQuick(t); return; }
if (t.matches && t.matches("input[data-action]")) { clearTimeout(inputTimer); inputTimer = setTimeout(() => onAction(t,e),220); }
});
document.addEventListener("keydown",e => {
const t = e.target;
if (e.key === "/" && !(t.matches && t.matches("input,textarea,select"))) { const qs = $("#qs"); if (qs) { e.preventDefault(); qs.focus(); } return; }
if (!(t.matches && t.matches(".qsearch input"))) return;
if (e.isComposing || e.keyCode === 229) return;
const list = t.parentElement.querySelector(".qs-list");
if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (list.hidden) openQuick(t); moveQuick(t,e.key === "ArrowDown" ? 1 : -1); }
else if (e.key === "Enter") {
e.preventDefault();
const sel = list.querySelector('[aria-selected="true"]') || (t.dataset.mode !== "player" ? list.querySelector('[role="option"]') : null);
if (sel) location.hash = sel.getAttribute("href");
else if (t.dataset.mode === "player" && t.value.trim()) { Object.assign(state.search,{q:t.value.trim(),league:"all",pos:"all",tier:"all"}); (state.table.search ||= {}).page = 1; if (location.hash === "#search") render(); else location.hash = "#search"; }
closeQuick();
} else if (e.key === "Escape") { closeQuick(); t.blur(); }
});
window.addEventListener("hashchange",() => { closeQuick(); render(); scrollTop(); });
}
function quickHref(input,p) {
const mode = input.dataset.mode || "player";
if (mode === "player") return "#player/" + enc(p.id);
const other = input.dataset.other || "";
return "#compare/" + (mode === "cmp-a" ? enc(p.id) + (other ? "/" + enc(other) : "") : enc(other) + "/" + enc(p.id));
}
function closeQuick() {
document.querySelectorAll(".qs-list").forEach(l => { l.hidden = true; l.innerHTML = ""; const i = l.parentElement.querySelector("input"); if (i) i.setAttribute("aria-expanded","false"); });
}
function openQuick(input) {
const list = input.parentElement.querySelector(".qs-list");
if (!list || !ready) return;
const q = input.value.trim();
if (!q) { list.hidden = true; list.innerHTML = ""; input.setAttribute("aria-expanded","false"); return; }
const res = quickFind(q,8,input.dataset.other || "");
list.innerHTML = res.length ? res.map((p,i) => `<li role="none"><a role="option" id="${list.id}-${i}" aria-selected="false" href="${esc(quickHref(input,p))}">${logo(teamOf(p.league,p.team))}<span><span class="player-name">${markName(p.name,q)}</span><br><small class="muted">${p.en && p.en !== p.name ? markName(p.en,q) + " · " : ""}${esc(leagueName(p.league))} · ${esc(teamOf(p.league,p.team).ko)} · ${esc(posText(p))}</small></span><span class="qs-meta">공헌도 ${pg(p.effg)}</span></a></li>`).join("") + (input.dataset.mode === "player" ? `<li class="qs-foot" role="none">Enter: 상세 검색에서 '${esc(q)}' 전체 결과 보기</li>` : "")
: `<li class="qs-foot" role="none">'${esc(q)}'와 일치하는 선수가 없습니다. 이름 일부만 입력해 보세요. 해외 선수는 한글·영문 모두 됩니다(예: 요키치, Jokic).</li>`;
list.hidden = false; input.setAttribute("aria-expanded","true");
}
function moveQuick(input,step) {
const opts = [...input.parentElement.querySelectorAll('[role="option"]')];
if (!opts.length) return;
let i = opts.findIndex(o => o.getAttribute("aria-selected") === "true");
if (i >= 0) opts[i].setAttribute("aria-selected","false");
i = (i + step + opts.length) % opts.length;
opts[i].setAttribute("aria-selected","true"); opts[i].scrollIntoView({block:"nearest"});
input.setAttribute("aria-activedescendant",opts[i].id);
}
if (typeof window !== "undefined" && !window.__SIXMAN_TEST__) loadAll().then(render);
