import json
import hashlib
from collections import defaultdict

import pandas as pd

import database as db

from shared_helpers import gemini, mmss

from config import GEMINI_REASON_MODEL

from case_profiles import (
    case_brief,
    case_profile,
    save_case_context,
    to_ts,
)

from identity_store import canon_node

from timeline import _lbl, timeline_df

from pattern_detection import SEV

def verify_edges(batch=60):
    """Gemini checks every AI-derived edge strictly against its own quotes/details → supported / weak / contradicted."""
    edges = list(db.DB.edges.find({"sources": "gemini", "verdict": None}))
    for i in range(0, len(edges), batch):
        part = [{"id": e["_id"], "src": _lbl(e["src"]), "type": e["type"], "dst": _lbl(e["dst"]), "evidence": e["evidence"],
                 "details": e["details"][:3], "quotes": e["quotes"][:3]} for e in edges[i:i + batch]]
        res = gemini([f"{case_brief()}\n\nVerify each knowledge-graph edge strictly against its own details/quotes. "
                      "verdict: supported | weak | contradicted. Return JSON {\"results\": [{\"id\", \"verdict\", \"reason\"}]}\n"
                      + json.dumps(part, ensure_ascii=False)], model=GEMINI_REASON_MODEL)
        for r in res.get("results", []):
            db.DB.edges.update_one({"_id": r.get("id")}, {"$set": {"verdict": r.get("verdict"), "verdict_reason": r.get("reason")}})

def _person_timeline(pid, around=None, hours=12, limit=60):
    q = {"who": pid}
    rows_ = list(db.DB.timeline.find(q, {"_id": 0}).sort("t", 1))
    if around is not None:
        rows_ = [r for r in rows_ if r["t"] and abs(to_ts(r["t"]) - around) <= pd.Timedelta(hours=hours)] or rows_
    return [f"{r['t'] or r.get('offset')} [{r['kind']}] {r['what'][:160]} @{_lbl(r['where']) or '-'} {r['evidence']}" for r in rows_[:limit]]

def analyze_statements():
    """Contradictions between people, alibi vs evidence, changing stories, uncorroborated claims."""
    claims = list(db.DB.assertions.find({"kind": "fact", "category": {"$in": ["claim", "alibi", "statement", "admission"]}}))
    db.DB.patterns.delete_many({"source": "statements"})
    if not claims:
        return []
    by = defaultdict(list)
    for a in claims:
        by[canon_node(a.get("claimed_by") or a.get("about")) or "unknown"].append(a)
    found = []
    for pid, cl in by.items():
        about_them = [a for a in claims if canon_node(a.get("about")) == pid and canon_node(a.get("claimed_by")) != pid]
        t0 = next((to_ts(a["time"]) for a in cl if a.get("time")), None)
        ctx = {"person": f"{pid} {_lbl(pid)}",
               "their_statements": [f"[{a['evidence_id']}] {a.get('time') or ''} ({a['category']}) {a['statement']}" for a in cl][:40],
               "what_others_say_about_them": [f"[{a['evidence_id']}] {_lbl(a.get('claimed_by'))}: {a['statement']}" for a in about_them][:30],
               "evidence_timeline": _person_timeline(pid, t0) if str(pid).startswith("P") else []}
        res = gemini([f"{case_brief()}\n\nCheck this person's statements against the evidence timeline and other people's statements. "
                      "Return JSON {\"findings\": [{\"type\": \"contradiction|alibi_conflict|story_change|uncorroborated|corroborated\", "
                      "\"description\", \"evidence\": [ids], \"severity\": \"high|medium|low\"}]}. Only findings the data supports.\n"
                      + json.dumps(ctx, ensure_ascii=False, default=str)], model=GEMINI_REASON_MODEL)
        for f in res.get("findings", []):
            found.append({"kind": f.get("type"), "group": "statements", "source": "statements", "severity": f.get("severity", "medium"),
                          "description": f"{_lbl(pid)}: {f.get('description')}", "nodes": [pid], "evidence": f.get("evidence", []),
                          "time": None})
    if found:
        db.DB.patterns.insert_many(found)
    print(f"Statements: {len(found)} findings across {len(by)} people")
    return found

def node_context(nid):
    n = db.DB.nodes.find_one({"_id": nid})
    edges = list(db.DB.edges.find({"$or": [{"src": nid}, {"dst": nid}]}))
    lines = [f"NODE {nid} [{n['type']}] {n['label']} attrs={json.dumps({k: v for k, v in n['attrs'].items() if k != 'face'}, default=str)[:800]}"]
    for e in sorted(edges, key=lambda e: -e["count"])[:70]:
        lines.append(f"- {_lbl(e['src'])} -{e['type']}-> {_lbl(e['dst'])} x{e['count']}"
                     + (f" amount={e['amount_total']:,.0f}" if e.get("amount_total") else "")
                     + f" conf={e['confidence']} verdict={e.get('verdict')} time={e.get('first_time')}..{e.get('last_time')} "
                       f"ev={e['evidence'][:8]} details={e['details'][:2]} quotes={e['quotes'][:2]}")
    lines += [f"- FACT [{f['evidence_id']}] {f.get('time') or ''} ({f.get('category')}) {f['statement']}"
              for f in db.DB.assertions.find({"kind": "fact", "$or": [{"about": nid}, {"claimed_by": nid}]}).limit(60)]
    lines += [f"- PATTERN ({p_['severity']}) {p_['description']}" for p_ in db.DB.patterns.find({"nodes": nid}).limit(30)]
    if nid.startswith("P"):
        lines += ["- TIMELINE " + t for t in _person_timeline(nid, limit=50)]
        for v in db.DB.voices.find({"person_id": nid}):
            q = [f"[{u['evidence_id']} {mmss(u['start'])}] {u['text']}" for u in db.DB.utterances.find({"voice_id": v["_id"]}).limit(15)]
            lines.append(f"- VOICE {v['_id']} ({v.get('link_source')}) said: " + " | ".join(q))
    return "\n".join(lines)

NOTE_TYPES = ["person", "organization", "account", "vehicle", "location", "phone", "device", "email", "handle", "ip", "domain", "weapon", "drug"]

def build_notes(min_degree=1):
    for n in db.DB.nodes.find({"type": {"$in": NOTE_TYPES}, "degree": {"$gte": min_degree}}):
        if n["type"] != "person" and n.get("degree", 0) < 2 and len(n.get("evidence", [])) < 2:
            continue                                         # only notable non-person nodes
        ctx = node_context(n["_id"])
        h = hashlib.sha1(ctx.encode()).hexdigest()
        if n.get("note_hash") == h:
            continue                                         # unchanged since last build → keep note
        note = gemini([f"{case_brief()}\n\nWrite concise investigator notes (markdown) for this graph node: identity & identifiers, "
                       "role in the case, timeline of involvement, connections (strongest first, with amounts/counts), patterns "
                       "flagged, statements vs evidence, key evidence. Cite evidence ids like [E3] for every claim. End with "
                       f"'Open questions'. Do not speculate beyond the data.\n\n{ctx}"], model=GEMINI_REASON_MODEL, as_json=False)
        db.DB.nodes.update_one({"_id": n["_id"]}, {"$set": {"note": note, "note_hash": h}})
        print("  note ✓", n["_id"], n["label"])
    db.DB.persons.update_many({}, {"$set": {"dirty": False}})

def synthesize_patterns_and_gaps():
    prof = case_profile()
    pats = sorted(db.DB.patterns.find({"source": {"$ne": "analyst"}}, {"_id": 0}), key=lambda p_: -SEV.get(p_.get("severity"), 1))
    roster = [f"{n['_id']} {n['label']} [{n['type']}] deg={n['degree']} ev={n['evidence'][:8]} status={n['attrs'].get('status')}"
              for n in db.DB.nodes.find({"type": {"$ne": "event"}}).sort("degree", -1).limit(150)]
    edges = [f"{_lbl(e['src'])} -{e['type']}-> {_lbl(e['dst'])} x{e['count']}" + (f" {e['amount_total']:,.0f}" if e.get("amount_total") else "")
             + f" {e.get('first_time')} ev={e['evidence'][:5]} verdict={e.get('verdict')}" for e in db.DB.edges.find().sort("count", -1).limit(300)]
    tl = timeline_df()
    key = tl[tl["anchor"]] if not tl.empty else tl
    tl_txt = key[["when", "kind", "who_names", "what", "evidence_s"]].head(150).to_csv(index=False) if len(key) else "none"
    det_gaps = [f"{db.DB.persons.count_documents({'status': 'unidentified', 'merged_into': None})} faces still unidentified",
                f"{db.DB.voices.count_documents({'person_id': None})} voices not linked to anyone",
                f"unowned numbers: {[p['_id'] for p in db.DB.phones.find({'person_id': None}).limit(15)]}",
                f"suspects without phone: {[p['name'] for p in db.DB.persons.find({'is_suspect': True, 'phones': []})]}",
                f"suspects without face: {[p['name'] for p in db.DB.persons.find({'is_suspect': True}) if not db.DB.faces.find_one({'person_id': p['_id']})]}",
                f"evidence with no recording time (timeline cannot place it): {[e['_id'] for e in db.DB.evidence.find({'kind': {'$in': ['video', 'audio', 'image']}, 'start_time': None})]}",
                f"failed evidence: {[e['_id'] for e in db.DB.evidence.find({'error': {'$ne': None}})]}"]
    res = gemini([f"{case_brief()}\n\nCASE-TYPE CHECKLIST: {prof['checklist']}\n\nNODES:\n" + "\n".join(roster) + "\n\nEDGES:\n" + "\n".join(edges) +
                  f"\n\nKEY MOMENTS (timeline):\n{tl_txt}\n\nDETECTED PATTERNS (most severe first):\n" +
                  "\n".join(f"- ({p_['severity']}/{p_['group']}) {p_['description']} {p_.get('evidence', [])}" for p_ in pats[:200]) +
                  "\n\nDATA GAPS:\n" + "\n".join(det_gaps) +
                  "\n\nAs lead analyst return JSON {\"checklist\": [{\"question\", \"answer\", \"evidence\": [ids], \"confidence\": \"high|medium|low\"}],"
                  " \"patterns\": [{\"description\", \"nodes\": [ids], \"evidence\": [ids], \"significance\", \"severity\": \"high|medium|low\"}],"
                  " \"hypotheses\": [{\"hypothesis\", \"supporting\": [ids], \"against\": [ids], \"test\": \"what would confirm/refute it\"}],"
                  " \"gaps\": [{\"missing\", \"why_it_matters\", \"how_to_get_it\", \"priority\": \"high|medium|low\"}],"
                  " \"case_summary\": \"markdown summary with [E#] citations\"}. Only claims supported by the data; "
                  "patterns must ADD to the detected ones (combinations, motives, sequences), not repeat them."],
                 model=GEMINI_REASON_MODEL)
    db.DB.patterns.delete_many({"source": "analyst"})
    for p_ in res.get("patterns", []):
        db.DB.patterns.insert_one({**p_, "kind": "analyst", "group": "analyst", "source": "analyst", "severity": p_.get("severity", "medium")})
    db.DB.gaps.delete_many({})
    if res.get("gaps"):
        db.DB.gaps.insert_many([{**g, "created_at": db.now()} for g in res["gaps"]])
    save_case_context({"case_summary": res.get("case_summary"), "checklist": res.get("checklist", []),
                       "hypotheses": res.get("hypotheses", []), "summary_at": db.now()})
    return res


def run_analysis():
    """Run all analysis steps and persist the results."""

    verify_edges()
    analyze_statements()
    build_notes()

    analysis = synthesize_patterns_and_gaps()

    db.save_case()

    print(
    "Done: verified edges, statement checks, notes, "
    "analyst review stored in MongoDB."
    )

    return analysis

