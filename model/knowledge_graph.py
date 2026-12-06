from collections import Counter, defaultdict
from itertools import combinations

import pandas as pd

import database as db
from database import require_case

from case_profiles import (
    ENTITY_TYPES,
    UNDIRECTED,
    relation_group,
    case_profile,
)

from identity_store import (
    canon_node,
    person,
    find_person,
    node_id,
    people_in,
)

from video_processing import (
    evidence_start,
    abs_time,
)




# @title 15. STEP 4 — Build the knowledge graph in Mongodb.DB (nodes + evidence-backed edges)
import networkx as nx

def _edge_key(src, typ, dst, directed):
    a, b = (src, dst) if directed else tuple(sorted([src, dst]))
    return f"{a}|{typ}|{b}"

class EdgeAcc:
    """Accumulates edges; the same (src, type, dst) from many evidence items becomes ONE edge with count/evidence/times."""
    def __init__(self):
        self.e = {}
    def add(self, src, typ, dst, evidence, time_=None, detail=None, quote=None, confidence=0.7,
            source="gemini", directed=None, amount=None, **extra):
        if not src or not dst or src == dst:
            return None
        directed = (typ not in UNDIRECTED) if directed is None else directed
        k = _edge_key(src, typ, dst, directed)
        x = self.e.setdefault(k, {"_id": k, "src": src if directed else min(src, dst), "dst": dst if directed else max(src, dst),
                                  "type": typ, "group": relation_group(typ), "directed": directed, "count": 0,
                                  "evidence": set(), "times": [], "details": [], "quotes": [], "confidence": 0.0,
                                  "sources": set(), "amount_total": 0.0})
        x["count"] += 1
        x["evidence"].update(evidence if isinstance(evidence, (list, set, tuple)) else [evidence])
        x["evidence"].discard(None)
        if time_:
            x["times"].append(time_)
        if detail and len(x["details"]) < 10 and detail not in x["details"]:
            x["details"].append(detail)
        if quote and len(x["quotes"]) < 5 and quote not in x["quotes"]:
            x["quotes"].append(quote)
        if amount:
            try:
                x["amount_total"] += float(amount)
            except (TypeError, ValueError):
                pass
        x["confidence"] = max(x["confidence"], confidence)
        x["sources"].add(source)
        x.update(extra)
        return k
    def docs(self):
        out = []
        for x in self.e.values():
            x = dict(x)
            x["evidence"], x["sources"] = sorted(x["evidence"]), sorted(x["sources"])
            ts = sorted(t for t in x["times"] if t)
            x["first_time"], x["last_time"] = (ts[0], ts[-1]) if ts else (None, None)
            x["times"] = ts[:200]
            x["confidence"] = round(min(0.99, x["confidence"] + 0.1 * (len(x["evidence"]) - 1)), 2)   # corroboration
            out.append(x)
        return out

def build_graph():
    db.require_case()
    nodes, acc = {}, EdgeAcc()

    def node(nid, ntype, label, evidence=None, **attrs):
        nid = canon_node(nid)
        n = nodes.setdefault(nid, {"_id": nid, "type": ntype, "label": label, "evidence": set(), "attrs": {}})
        n["attrs"].update({k: v for k, v in attrs.items() if v not in (None, "", [], {})})
        if evidence:
            n["evidence"].update(evidence if isinstance(evidence, (list, set, tuple)) else [evidence])
            n["evidence"].discard(None)
        return nid

    def ensure(nid, evidence=None):
        """Make sure an id used by an edge exists as a node (person, phone, identifier, entity)."""
        nid = canon_node(nid)
        if not nid:
            return None
        if nid in nodes:
            if evidence:
                nodes[nid]["evidence"].add(evidence)
            return nid
        if nid.startswith("P"):
            return nid if person(nid) else None
        t, _, v = nid.partition(":")
        if t == "event":
            return None
        if t == "phone":
            owner = find_person(phone=v)
            return owner if owner else node(nid, "phone", v, evidence)
        return node(nid, t if t in ENTITY_TYPES or t in case_profile()["entity_types"] else "object", v, evidence)

    # 1) people
    for p in db.DB.persons.find({"merged_into": None}):
        face = db.DB.faces.find_one({"person_id": p["_id"]})
        node(p["_id"], "person", p.get("name") or f"Unidentified {p['_id']}", p.get("evidence", []), role=p.get("role"),
             is_suspect=p.get("is_suspect"), status=p.get("status"), phones=p.get("phones", []), aliases=p.get("aliases", []),
             identified_by=p.get("identified_by"), face=face["crop_path"] if face else None,
             voices=[v["_id"] for v in db.DB.voices.find({"person_id": p["_id"]})])

    # 2) identifiers (email / handle / device / ip / domain / UPI) and who uses them
    for i in db.DB.identifiers.find():
        nid = node(i["_id"], i["type"], i["value"], i.get("evidence", []))
        owner = canon_node(i.get("person_id")) if i.get("person_id") else None
        if owner and owner in nodes:
            rel = {"email": "USES_EMAIL", "handle": "USES_HANDLE", "device": "USES_DEVICE", "account": "HOLDS_ACCOUNT"}.get(i["type"], "ACCESSED")
            acc.add(owner, rel, nid, i.get("evidence", []), source="identity", confidence=0.9)

    # 3) bank / UPI accounts and holders
    for a in db.DB.accounts.find():
        nid = node(a["_id"], "account", a.get("label") or a["_id"], a.get("evidence", []), holder_name=a.get("holder_name"), kind=a.get("kind"))
        holder = a.get("holder") or (find_person(name=a["holder_name"]) if a.get("holder_name") else None)
        if holder:
            h = ensure(holder) if not str(holder).startswith("organization:") else node(holder, "organization", a.get("holder_name") or holder)
            acc.add(h, "HOLDS_ACCOUNT", nid, a.get("evidence", []), source="statement", confidence=0.9)

    
    # 4) calls (CDR) + cell-tower presence + handsets
    pair_calls = defaultdict(list)

    for c in db.DB.calls.find():
        a = ensure(f"phone:{c['a']}", c["evidence_id"])
        b = ensure(f"phone:{c['b']}", c["evidence_id"])

        if a and b:
            pair_calls[tuple(sorted([a, b]))].append(c)

        if c.get("cell") and c.get("subject"):
            subj = ensure(f"phone:{c['subject']}")
            loc = node(
                node_id("location", c["cell"]),
                "location",
                c["cell"],
                c["evidence_id"],
                kind="cell tower"
            )
            if subj:
                acc.add(
                    subj, "PRESENT_AT", loc,
                    c["evidence_id"], c.get("time"),
                    detail="cell tower (approximate)",
                    source="cdr_tower",
                    confidence=0.5
                )

    for (a, b), cs in pair_calls.items():
        night = sum(
            1 for c in cs
            if c.get("time") and 0 <= pd.Timestamp(c["time"]).hour < 5
        )
        k = None
        for c in cs:
            k = acc.add(
                a, "CALLED", b,
                c["evidence_id"], c.get("time"),
                source="call_log",
                confidence=0.95
            )
        if k:
            acc.e[k].update(
                total_duration=float(sum(c.get("duration") or 0 for c in cs)),
                night_calls=night
            )

    for d in db.DB.assertions.find({"kind": "device_use"}):
        dev = node(
            node_id("device", "IMEI " + d["imei"]),
            "device",
            "IMEI " + d["imei"],
            d["evidence_id"]
        )
        phone = ensure(f"phone:{d['phone']}")
        if phone:
            acc.add(
                phone, "USES_DEVICE", dev,
                d["evidence_id"], d.get("first"),
                source="cdr",
                confidence=0.95,
                detail=f"{d.get('first')} → {d.get('last')}"
            )



    # 5) chats / emails
    for m in db.DB.messages.find():
        rel = "EMAILED" if m["channel"] == "email" else "MESSAGED"
        s = ensure(m.get("sender"), m["evidence_id"])
        for r in m.get("recipients") or []:
            r = ensure(r, m["evidence_id"]) if not str(r).startswith("group:") else \
                node(r, "group", r.split(":", 1)[1], m["evidence_id"])
            if str(r).startswith("group:"):
                acc.add(s, "MEMBER_OF", r, m["evidence_id"], m.get("time"), source=m["channel"], confidence=0.95)
            else:
                acc.add(s, rel, r, m["evidence_id"], m.get("time"), detail=m.get("subject"), source=m["channel"], confidence=0.95)

    # 6) money
    for t in db.DB.transactions.find({"src": {"$ne": None}, "dst": {"$ne": None}}):
        acc.add(ensure(t["src"]), "TRANSFERRED_TO", ensure(t["dst"]), t["evidence_id"], t["time"], amount=t["amount"],
                detail=f"{t['amount']:,.0f} {t.get('mode') or ''} {t.get('ref') or ''}".strip(), source="statement", confidence=0.95)


    # 7) faces seen together + spoke-in
    for eid in db.DB.evidence.distinct(
        "_id", {"kind": {"$in": ["image", "video"]}}
    ):
        for a, b in combinations(people_in(eid), 2):
            acc.add(
                a,
                "SEEN_WITH",
                b,
                eid,
                evidence_start(eid) and evidence_start(eid).isoformat(),
                source="face_match",
                confidence=0.85,
                detail=f"both faces in {eid}"
            )

    for u in db.DB.utterances.aggregate([
        {"$match": {"voice_id": {"$ne": None}}},
        {
            "$group": {
                "_id": {
                    "v": "$voice_id",
                    "e": "$evidence_id"
                },
                "n": {"$sum": 1}
            }
        }
    ]):
        v = db.DB.voices.find_one({"_id": u["_id"]["v"]})

        if v and v.get("person_id") and person(v["person_id"]):
            pid = person(v["person_id"])["_id"]

            if pid in nodes:
                nodes[pid]["evidence"].add(u["_id"]["e"])
                nodes[pid]["attrs"].setdefault(
                    "spoke_in", []
                ).append(u["_id"]["e"])


    # 8) identifiers mentioned in text (regex) — and by whom
    for a in db.DB.assertions.find({"kind": "identifier"}):
        nid = ensure(a["node"], a["evidence_id"])
        if a.get("by") and nid and not nid.startswith("P"):
            acc.add(ensure(a["by"]), "MENTIONED", nid, a["evidence_id"], a.get("time"), source="regex", confidence=0.6)

    # 9) Gemini / EXIF entities, relations, events, facts
    for a in db.DB.assertions.find({"kind": "entity"}):
        nid = node(a["node"], a["type"], a["value"], a["evidence_id"], **(a.get("attributes") or {}))
        if a.get("detail"):
            d = nodes[nid]["attrs"].setdefault("details", [])
            if len(d) < 10 and a["detail"] not in d:
                d.append(a["detail"])
        addr = (a.get("attributes") or {}).get("registered_address") or (a.get("attributes") or {}).get("address")
        if a["type"] == "organization" and addr:
            acc.add(nid, "REGISTERED_AT", node(node_id("location", addr), "location", addr, a["evidence_id"]),
                    a["evidence_id"], source=a.get("source", "gemini"), confidence=0.8)
    for a in db.DB.assertions.find({"kind": {"$in": ["relation", "event"]}}):
        eid = a["evidence_id"]
        if a["kind"] == "relation":
            s, d = ensure(a["src"], eid), ensure(a["dst"], eid)
            if s and d:
                acc.add(s, a["type"], d, eid, a.get("time"), a.get("detail"), a.get("quote"), a.get("confidence", 0.5),
                        amount=a.get("amount"))
        else:
            label = (a.get("time") or a.get("video_offset") or "?")[:16] + " · " + (a.get("description") or "")[:60]
            ev = node(a["node"], "event", label, eid, time=a.get("time"), end_time=a.get("end_time"),
                      precision=a.get("time_precision"), video_offset=a.get("video_offset"), description=a.get("description"))
            loc = ensure(a.get("location"), eid) if a.get("location") else None
            if loc:
                acc.add(ev, "OCCURRED_AT", loc, eid, a.get("time"), confidence=0.8)
            for p in a.get("participants") or []:
                p = ensure(p, eid)
                if p:
                    acc.add(p, "PARTICIPATED_IN", ev, eid, a.get("time"), quote=a.get("quote"), confidence=0.8)
                    if loc:
                        acc.add(p, "PRESENT_AT", loc, eid, a.get("time"), detail=a.get("description"), confidence=0.75)
    for a in db.DB.assertions.find({"kind": "fact", "about": {"$ne": None}}):
        ensure(a["about"], a["evidence_id"])

    # 10) person seen (face) in a photo/video whose location is known → PRESENT_AT
    for eid in db.DB.evidence.distinct("_id", {"kind": {"$in": ["image", "video"]}}):
        locs = [canon_node(a["node"]) for a in db.DB.assertions.find({"evidence_id": eid, "kind": "entity", "type": "location"})]
        for pid in people_in(eid):
            ts = sorted(s["t"] for s in db.DB.sightings.find({"evidence_id": eid, "person_id": pid}))
            t = abs_time(eid, ts[0] if ts else 0)
            for loc in locs:
                if loc in nodes:
                    acc.add(pid, "PRESENT_AT", loc, eid, t, detail=f"face matched in {eid}", source="face+location", confidence=0.7)

    # persist: preserve notes; nodes no longer present are removed
    old = {n["_id"]: n for n in db.DB.nodes.find({}, {"note": 1, "note_hash": 1})}
    old_v = {e["_id"]: e for e in db.DB.edges.find({"verdict": {"$ne": None}}, {"verdict": 1, "verdict_reason": 1, "evidence": 1})}
    edge_docs = acc.docs()
    for e in edge_docs:                       # keep Gemini verdicts when the edge's evidence did not change
        o = old_v.get(e["_id"])
        if o and o.get("evidence") == e["evidence"]:
            e["verdict"], e["verdict_reason"] = o["verdict"], o.get("verdict_reason")
    deg = Counter()
    for e in edge_docs:
        deg[e["src"]] += 1
        deg[e["dst"]] += 1
    db.DB.edges.delete_many({})
    if edge_docs:
        db.DB.edges.insert_many(edge_docs)
    db.DB.nodes.delete_many({"_id": {"$nin": list(nodes)}})
    for nid, n in nodes.items():
        n["evidence"], n["degree"] = sorted(n["evidence"]), deg[nid]
        n["note"], n["note_hash"] = old.get(nid, {}).get("note"), old.get(nid, {}).get("note_hash")
        db.DB.nodes.replace_one({"_id": nid}, n, upsert=True)
    print(f"Graph: {len(nodes)} nodes, {len(edge_docs)} edges · by group: "
          f"{dict(Counter(e['group'] for e in edge_docs))}")

def graph_nx(directed=True):
    G = nx.MultiDiGraph() if directed else nx.Graph()
    for n in db.DB.nodes.find():
        G.add_node(n["_id"], **{k: v for k, v in n.items() if k != "_id"})
    for e in db.DB.edges.find():
        if directed:
            G.add_edge(e["src"], e["dst"], key=e["type"], **{k: v for k, v in e.items() if k not in ("src", "dst")})
        else:
            w = G.get_edge_data(e["src"], e["dst"], {}).get("weight", 0)
            G.add_edge(e["src"], e["dst"], weight=w + e["count"])
    return G
