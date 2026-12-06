from collections import Counter, defaultdict
from itertools import combinations

import networkx as nx
import pandas as pd

import database as db
from database import require_case

from config import (
    BURNER_MAX_DAYS,
    SIM_SWITCH_MAX_GAP_DAYS,
    LAYERING_WINDOW_HOURS,
    MULE_MIN_SOURCES,
    FANOUT_MIN_RECIPIENTS,
)

from case_profiles import case_ctx, incident_window, to_ts

from identity_store import (
    person,
    find_person,
    display_name,
    node_id,
    canon_node,
    canon,
    _ratio,
)

from identity_store import people_in

SEV = {"high": 3, "medium": 2, "low": 1}
DETECTORS = []

def detector(group):
    def deco(f):
        DETECTORS.append((f.__name__, group, f))
        return f
    return deco

class Ctx:
    """Loads everything once so ~37 detectors can run quickly."""
    def __init__(self):
        self.nodes = {n["_id"]: n for n in db.DB.nodes.find()}
        self.edges = list(db.DB.edges.find())
        self.etypes = defaultdict(set)
        self.G = nx.Graph()
        for e in self.edges:
            self.etypes[(e["src"], e["dst"])].add(e["type"])
            self.etypes[(e["dst"], e["src"])].add(e["type"])
            if e["src"].startswith("event:") or e["dst"].startswith("event:"):
                continue
            w = self.G.get_edge_data(e["src"], e["dst"], {}).get("weight", 0)
            self.G.add_edge(e["src"], e["dst"], weight=w + e["count"])
        self.people = [k for k, v in self.nodes.items() if v["type"] == "person"]
        self.suspects = [k for k in self.people if self.nodes[k]["attrs"].get("is_suspect")]
        self.focus = self.suspects or sorted(self.people, key=lambda k: -self.nodes[k].get("degree", 0))[:10]
        self.inc_s, self.inc_e = incident_window()
        c = case_ctx()
        self.T = float(c.get("amount_threshold") or 50000)
        self.inc_loc = node_id("location", c["incident_location"]) if c.get("incident_location") else None
        self.inc_loc_label = c.get("incident_location")
        self._ep = {}
        rows = []
        for cl in db.DB.calls.find():
            rows.append({"t": to_ts(cl.get("time")), "a": self.ep(cl["a"]), "b": self.ep(cl["b"]), "channel": "call",
                         "evidence": cl["evidence_id"]})
        for m in db.DB.messages.find():
            for r in m.get("recipients") or []:
                if r and not str(r).startswith("group:") and m.get("sender"):
                    rows.append({"t": to_ts(m.get("time")), "a": canon_node(m["sender"]), "b": canon_node(r),
                                 "channel": m["channel"], "evidence": m["evidence_id"]})
        self.comms = pd.DataFrame(rows, columns=["t", "a", "b", "channel", "evidence"])
        self.comms["t"] = pd.to_datetime(self.comms["t"], errors="coerce")
        if len(self.comms):
            self.comms["pair"] = self.comms.apply(lambda r: tuple(sorted([str(r["a"]), str(r["b"])])), axis=1)
        self.calls = pd.DataFrame(list(db.DB.calls.find()))
        if len(self.calls):
            self.calls["t"] = pd.to_datetime(self.calls["time"].map(to_ts), errors="coerce")
            for col in ("subject", "imei", "cell"):
                if col not in self.calls:
                    self.calls[col] = None
        tx = pd.DataFrame(list(db.DB.transactions.find()))
        if len(tx):
            tx["t"] = pd.to_datetime(tx["time"].map(to_ts), errors="coerce")
            tx["day"] = tx["t"].dt.date
            tx = tx.drop_duplicates(subset=["src", "dst", "amount", "day"])   # same transfer seen in both statements
        self.tx = tx
        pres = []
        for e in self.edges:
            if e["type"] == "PRESENT_AT":
                for t in e["times"] or [None]:
                    pres.append({"t": to_ts(t), "who": e["src"], "loc": e["dst"], "evidence": e["evidence"],
                                 "tower": "cdr_tower" in e["sources"]})
        self.presence = pd.DataFrame(pres, columns=["t", "who", "loc", "evidence", "tower"])
        self.presence["t"] = pd.to_datetime(self.presence["t"], errors="coerce")
        self.presence["tower"] = self.presence["tower"].astype(bool)
        self.events = list(db.DB.assertions.find({"kind": "event"}))
        self.holder = {}
        for e in self.edges:
            if e["type"] == "HOLDS_ACCOUNT":
                self.holder[e["dst"]] = e["src"]
    def ep(self, phone):
        if phone not in self._ep:
            self._ep[phone] = find_person(phone=phone) or f"phone:{phone}"
        return self._ep[phone]
    def nm(self, x):
        if x is None:
            return "?"
        n = self.nodes.get(x)
        return f"{n['label']}" if n else (display_name(x) if str(x).startswith("P") else str(x))
    def in_incident(self, t, before=pd.Timedelta(0), after=pd.Timedelta(0)):
        return self.inc_s is not None and t is not None and not pd.isna(t) and self.inc_s - before <= t <= self.inc_e + after
    def phones_of(self, pid):
        return set((person(pid) or {}).get("phones", []))

def P(description, severity="medium", nodes=(), evidence=(), time=None, score=None):
    ev = sorted({e for x in evidence for e in (x if isinstance(x, (list, tuple, set)) else [x]) if e})
    return {"description": description, "severity": severity, "nodes": list(dict.fromkeys(nodes)), "evidence": ev,
            "time": time.isoformat() if hasattr(time, "isoformat") else time, "score": score}

# ---------------- network ----------------
@detector("network")
def hubs_brokers(c):
    if c.G.number_of_edges() < 3:
        return []
    k = min(200, c.G.number_of_nodes()) if c.G.number_of_nodes() > 300 else None
    bc = nx.betweenness_centrality(c.G, k=k, weight=None)
    out = []
    for n, s in sorted(bc.items(), key=lambda kv: -kv[1])[:8]:
        if s > 0.05 and c.nodes.get(n, {}).get("type") in ("person", "organization", "phone", "account"):
            out.append(P(f"{c.nm(n)} is a broker — bridges otherwise separate parts of the network (betweenness {s:.2f}, "
                         f"{c.G.degree(n)} direct links)", "high" if s > 0.25 else "medium", [n], c.nodes[n]["evidence"][:10], score=s))
    return out

@detector("network")
def groups_cells(c):
    if c.G.number_of_edges() < 3:
        return []
    out = []
    for i, com in enumerate(nx.algorithms.community.greedy_modularity_communities(c.G, weight="weight")):
        members = [x for x in com if c.nodes.get(x, {}).get("type") in ("person", "organization")]
        if len(members) >= 2:
            sus = [x for x in members if x in c.suspects]
            out.append(P(f"Group {i + 1}: {', '.join(c.nm(x) for x in members[:15])} interact mostly with each other"
                         + (f" (includes suspects {', '.join(c.nm(x) for x in sus)})" if sus else ""),
                         "medium" if sus else "low", members, score=len(members)))
    return out

@detector("network")
def suspect_link_paths(c):
    out = []
    for a, b in combinations(c.focus[:15], 2):
        if a in c.G and b in c.G and not c.G.has_edge(a, b) and nx.has_path(c.G, a, b):
            path = nx.shortest_path(c.G, a, b)
            if len(path) - 1 <= 4:
                hops = " → ".join(f"{c.nm(u)} [{'/'.join(sorted(c.etypes[(u, v)]))}]" for u, v in zip(path, path[1:])) + f" → {c.nm(b)}"
                out.append(P(f"Hidden link between {c.nm(a)} and {c.nm(b)} via {len(path) - 2} intermediary: {hops}",
                             "high" if len(path) <= 3 else "medium", path))
    return out

@detector("network")
def common_contacts(c):
    if not len(c.comms):
        return []
    nb = defaultdict(set)
    for a, b in zip(c.comms["a"], c.comms["b"]):
        nb[a].add(b); nb[b].add(a)
    out = []
    for a, b in combinations(c.focus[:20], 2):
        shared = (nb[a] & nb[b]) - {a, b}
        if shared:
            out.append(P(f"{c.nm(a)} and {c.nm(b)} share {len(shared)} common contact(s): {', '.join(c.nm(x) for x in list(shared)[:10])}",
                         "medium" if len(shared) >= 2 else "low", [a, b, *shared]))
    return out

@detector("network")
def new_links_near_incident(c):
    if c.inc_s is None or not len(c.comms):
        return []
    out = []
    first = c.comms.dropna(subset=["t"]).groupby("pair").agg(first=("t", "min"), n=("t", "size"), ev=("evidence", lambda x: list(set(x))))
    for (a, b), r in first.iterrows():
        if (a in c.focus or b in c.focus) and c.in_incident(r["first"], pd.Timedelta(hours=72), pd.Timedelta(hours=24)):
            out.append(P(f"First-ever contact between {c.nm(a)} and {c.nm(b)} at {r['first']} — just around the incident "
                         f"({r['n']} contacts in total)", "high", [a, b], r["ev"], r["first"]))
    return out

@detector("evidence_quality")
def isolated_suspects(c):
    return [P(f"Suspect {c.nm(s)} has no links in the evidence yet", "low", [s])
            for s in c.suspects if s not in c.G or c.G.degree(s) == 0]

# ---------------- communication ----------------
@detector("communication")
def contact_spikes(c):
    d = c.comms.dropna(subset=["t"]) if len(c.comms) else c.comms
    if not len(d):
        return []
    d = d.assign(day=d["t"].dt.date)
    out = []
    for pair, g in d.groupby("pair"):
        if len(g) < 5:
            continue
        daily = g.groupby("day").size()
        med = float(daily.median())
        for day, n in daily.items():
            if n >= max(3, 3 * med) and len(daily) > 1:
                near = c.inc_s is not None and abs((pd.Timestamp(day) - c.inc_s.normalize()).days) <= 1
                out.append(P(f"Contact spike: {n} calls/messages between {c.nm(pair[0])} and {c.nm(pair[1])} on {day} "
                             f"(usual {med:.0f}/day)" + (" — the day of / next to the incident" if near else ""),
                             "high" if near else "medium", list(pair), g[g.day == day]["evidence"].unique().tolist(), pd.Timestamp(day)))
    return out

@detector("communication")
def night_contacts(c):
    d = c.comms.dropna(subset=["t"]) if len(c.comms) else c.comms
    if not len(d):
        return []
    n = d[d["t"].dt.hour < 5].groupby("pair").agg(n=("t", "size"), ev=("evidence", lambda x: list(set(x))))
    return [P(f"{r['n']} late-night (00-05h) calls/messages between {c.nm(a)} and {c.nm(b)}", "medium", [a, b], r["ev"])
            for (a, b), r in n.iterrows() if r["n"] >= 3]

@detector("communication")
def contacts_around_events(c):
    d = c.comms.dropna(subset=["t"]) if len(c.comms) else c.comms
    if not len(d):
        return []
    out = []
    wins = [(to_ts(e.get("time")), e.get("participants") or [], (e.get("description") or "")[:80], e["evidence_id"])
            for e in c.events if e.get("time")]
    if c.inc_s is not None:
        wins.append((c.inc_s, c.focus, "the incident", None))
    for t0, parts, desc, ev in wins:
        if t0 is None or not parts:
            continue
        near = d[((d["t"] - t0).abs() <= pd.Timedelta(hours=3)) & (d["a"].isin(parts) | d["b"].isin(parts))]
        if len(near):
            who = sorted({x for x in near["a"].tolist() + near["b"].tolist()})
            out.append(P(f"{len(near)} calls/messages within ±3h of “{desc}” ({t0}) involving {', '.join(c.nm(x) for x in who[:10])}",
                         "high", who, near["evidence"].unique().tolist() + [ev], t0))
    return out

@detector("communication")
def burner_phones(c):
    if not len(c.calls):
        return []
    subjects = set(c.calls["subject"].dropna())
    rows = pd.concat([c.calls[["a", "b", "t", "evidence_id"]].rename(columns={"a": "num", "b": "other"}),
                      c.calls[["b", "a", "t", "evidence_id"]].rename(columns={"b": "num", "a": "other"})]).dropna(subset=["t"])
    out = []
    for num, g in rows.groupby("num"):
        if num in subjects or len(g) < 3:
            continue
        span = (g["t"].max() - g["t"].min()).days
        contacts = set(g["other"])
        if span <= BURNER_MAX_DAYS and len(contacts) <= 3:
            who = [c.ep(x) for x in contacts]
            out.append(P(f"Possible burner phone {num}: active only {span} day(s) ({g['t'].min():%Y-%m-%d} → {g['t'].max():%Y-%m-%d}), "
                         f"{len(g)} calls with just {len(contacts)} contact(s): {', '.join(c.nm(x) for x in who)}",
                         "high" if any(x in c.focus for x in who) else "medium", [c.ep(num), *who], g["evidence_id"].unique().tolist()))
    return out

@detector("communication")
def sim_or_handset_switch(c):
    out = []
    by_dev = defaultdict(set)
    for d in db.DB.assertions.find({"kind": "device_use"}):
        by_dev[d["imei"]].add(d["phone"])
    for imei, phones_ in by_dev.items():
        if len(phones_) >= 2:
            out.append(P(f"Same handset IMEI {imei} used with {len(phones_)} numbers: {', '.join(c.nm(c.ep(p_)) + ' ' + p_ for p_ in phones_)}",
                         "high", [c.ep(p_) for p_ in phones_]))
    if not len(c.calls):
        return out
    rows = pd.concat([c.calls[["a", "b", "t"]].rename(columns={"a": "num", "b": "other"}),
                      c.calls[["b", "a", "t"]].rename(columns={"b": "num", "a": "other"})]).dropna(subset=["t"])
    stats = {n: (g["t"].min(), g["t"].max(), set(g["other"])) for n, g in rows.groupby("num") if len(g) >= 5}
    nums = list(stats)[:500]
    for a, b in combinations(nums, 2):
        for x, y in ((a, b), (b, a)):
            fx, lx, cx = stats[x]
            fy, ly, cy = stats[y]
            if lx < fy <= lx + pd.Timedelta(days=SIM_SWITCH_MAX_GAP_DAYS):
                shared = (cx & cy) - {x, y}
                jac = len(shared) / max(1, len(cx | cy))
                if len(shared) >= 2 and jac >= 0.3:
                    out.append(P(f"Possible number switch: {x} stops {lx:%Y-%m-%d}, {y} starts {fy:%Y-%m-%d} with "
                                 f"{len(shared)} of the same contacts (overlap {jac:.0%})", "medium", [c.ep(x), c.ep(y)]))
    return out

@detector("communication")
def silence_during_incident(c):
    d = c.comms.dropna(subset=["t"]) if len(c.comms) else c.comms
    if c.inc_s is None or not len(d):
        return []
    hours = max(1.0, (c.inc_e - c.inc_s).total_seconds() / 3600)
    out = []
    for s in c.focus:
        mine = d[(d["a"] == s) | (d["b"] == s)]
        if not len(mine):
            continue
        inside = mine[(mine["t"] >= c.inc_s) & (mine["t"] <= c.inc_e)]
        around = mine[((mine["t"] >= c.inc_s - pd.Timedelta(days=7)) & (mine["t"] < c.inc_s)) |
                      ((mine["t"] > c.inc_e) & (mine["t"] <= c.inc_e + pd.Timedelta(days=7)))]
        expected = len(around) / (14 * 24) * hours
        if len(inside) == 0 and expected >= 1:
            out.append(P(f"{c.nm(s)}'s phone/chat went silent during the incident window (0 contacts, ~{expected:.1f} expected) — "
                         "switched off, different phone, or busy?", "high", [s], around["evidence"].unique().tolist(), c.inc_s))
    return out

# ---------------- place & time ----------------
def _is_incident_loc(c, loc):
    if not c.inc_loc:
        return False
    if loc == c.inc_loc:
        return True
    return _ratio(canon("location", c.inc_loc_label or ""), str(loc).split(":", 1)[-1]) >= 80

@detector("place_time")
def presence_in_incident_window(c):
    p = c.presence.dropna(subset=["t"]) if len(c.presence) else c.presence
    if c.inc_s is None or not len(p):
        return []
    out = []
    for _, r in p.iterrows():
        if c.in_incident(r["t"], pd.Timedelta(hours=1), pd.Timedelta(hours=1)):
            at_scene = _is_incident_loc(c, r["loc"])
            out.append(P(f"{c.nm(r['who'])} placed at {c.nm(r['loc'])} at {r['t']} — during the incident window"
                         + (" AT THE INCIDENT LOCATION" if at_scene else "") + (" (cell-tower, approximate)" if r["tower"] else ""),
                         "high" if at_scene else "medium", [r["who"], r["loc"]], r["evidence"], r["t"]))
    return out

@detector("place_time")
def co_location(c):
    p = c.presence.dropna(subset=["t"]) if len(c.presence) else c.presence
    if not len(p):
        return []
    p = p.assign(day=p["t"].dt.date)
    out = []
    for (loc, day), g in p.groupby(["loc", "day"]):
        who = sorted(set(g["who"]) & set(c.people))
        if len(who) >= 2:
            inc = c.inc_s is not None and day == c.inc_s.date()
            out.append(P(f"{', '.join(c.nm(x) for x in who)} were all at {c.nm(loc)} on {day}" + (" (incident day)" if inc else ""),
                         "high" if inc else "medium", [*who, loc], [e for ev in g["evidence"] for e in ev], pd.Timestamp(day)))
    return out

@detector("place_time")
def location_conflicts(c):
    p = c.presence.dropna(subset=["t"]) if len(c.presence) else c.presence
    out = []
    for who, g in (p.groupby("who") if len(p) else []):
        g = g[~g["tower"]].sort_values("t")
        rows = list(g.itertuples())
        for r1, r2 in zip(rows, rows[1:]):
            if r1.loc != r2.loc and abs(r2.t - r1.t) <= pd.Timedelta(minutes=30):
                out.append(P(f"{c.nm(who)} placed at {c.nm(r1.loc)} ({r1.t}) and {c.nm(r2.loc)} ({r2.t}) within 30 min — "
                             "conflicting evidence or impossible travel", "medium", [who, r1.loc, r2.loc], list(r1.evidence) + list(r2.evidence), r1.t))
    return out

@detector("place_time")
def recurring_places(c):
    p = c.presence if len(c.presence) else None
    if p is None:
        return []
    out = []
    for (who, loc), g in p.groupby(["who", "loc"]):
        ev = {e for x in g["evidence"] for e in x}
        if len(ev) >= 3:
            out.append(P(f"{c.nm(who)} repeatedly at {c.nm(loc)} ({len(ev)} evidence items)", "low", [who, loc], ev))
    return out

@detector("place_time")
def daily_routes(c):
    p = c.presence.dropna(subset=["t"]) if len(c.presence) else c.presence
    if not len(p):
        return []
    out = []
    for (who, day), g in p.assign(day=p["t"].dt.date).groupby(["who", "day"]):
        g = g.sort_values("t")
        route = [l for i, l in enumerate(g["loc"]) if i == 0 or l != g["loc"].iloc[i - 1]]
        if len(route) >= 3 and who in c.people:
            out.append(P(f"Route of {c.nm(who)} on {day}: " + " → ".join(f"{c.nm(l)}" for l in route),
                         "medium" if c.inc_s is not None and day == c.inc_s.date() else "low", [who, *route],
                         [e for ev in g["evidence"] for e in ev], pd.Timestamp(day)))
    return out

@detector("place_time")
def recurring_identifiers(c):
    out = []
    for nid, n in c.nodes.items():
        if n["type"] in ("vehicle", "phone", "email", "account", "handle", "device", "ip", "domain") and len(n["evidence"]) >= 2:
            linked = [x for x in c.G.neighbors(nid)] if nid in c.G else []
            sus = [x for x in linked if x in c.focus]
            out.append(P(f"{n['type'].title()} {n['label']} appears in {len(n['evidence'])} evidence items"
                         + (f", linked to {', '.join(c.nm(x) for x in sus)}" if sus else ""),
                         "high" if (sus and n["type"] == "vehicle") else "medium" if sus else "low", [nid, *sus], n["evidence"]))
    return out

@detector("place_time")
def vehicle_person_association(c):
    out = []
    for nid, n in c.nodes.items():
        if n["type"] != "vehicle":
            continue
        cnt = Counter(p_ for e in n["evidence"] for p_ in people_in(e))
        for pid, k in cnt.items():
            if not ({"OWNS", "DRIVES"} & c.etypes[(pid, nid)]):
                out.append(P(f"{c.nm(pid)} appears in {k} photo/video(s) together with vehicle {n['label']} (no ownership recorded)",
                             "medium" if pid in c.focus else "low", [pid, nid], n["evidence"]))
    return out

# ---------------- money ----------------
def _txn(c):
    return c.tx.dropna(subset=["t"]) if len(c.tx) else c.tx

@detector("financial")
def circular_flows(c):
    D = nx.DiGraph()
    for e in c.edges:
        if e["type"] in ("TRANSFERRED_TO", "PAID"):
            D.add_edge(e["src"], e["dst"], amount=e.get("amount_total") or 0, ev=e["evidence"])
    if D.number_of_edges() < 2:
        return []
    try:
        cyc_iter = nx.simple_cycles(D, length_bound=5)
    except TypeError:
        cyc_iter = (cy for cy in nx.simple_cycles(D) if len(cy) <= 5)
    out = []
    for cy in cyc_iter:
        if len(cy) < 2:
            continue
        legs = list(zip(cy, cy[1:] + cy[:1]))
        amt = " → ".join(f"{c.nm(u)} ({D[u][v]['amount']:,.0f})" for u, v in legs) + f" → {c.nm(cy[0])}"
        out.append(P(f"Circular money flow (round-tripping): {amt}", "high", cy, [e for u, v in legs for e in D[u][v]["ev"]]))
        if len(out) >= 30:
            break
    return out

@detector("financial")
def layering_chains(c):
    tx = _txn(c)
    if not len(tx):
        return []
    outs = {a: g.sort_values("t") for a, g in tx[tx["src"].notna() & tx["dst"].notna()].groupby("src")}
    def fwd(acct, t, amt):
        g = outs.get(acct)
        if g is None:
            return g
        return g[(g["t"] >= t) & (g["t"] <= t + pd.Timedelta(hours=LAYERING_WINDOW_HOURS)) &
                 (g["amount"] >= 0.7 * amt) & (g["amount"] <= 1.05 * amt)]
    seen, out = set(), []
    for _, r in tx[tx["dst"].notna() & tx["src"].notna()].iterrows():
        h1 = fwd(r["dst"], r["t"], r["amount"])
        if h1 is None or not len(h1):
            continue
        for _, r2 in h1.iterrows():
            h2 = fwd(r2["dst"], r2["t"], r2["amount"])
            if h2 is None or not len(h2):
                continue
            r3 = h2.iloc[0]
            path = (r["src"], r["dst"], r2["dst"], r3["dst"])
            if path in seen:
                continue
            seen.add(path)
            out.append(P(f"Layering: {r['amount']:,.0f} moved {c.nm(path[0])} → {c.nm(path[1])} → {c.nm(path[2])} → {c.nm(path[3])} "
                         f"within {(r3['t'] - r['t']).total_seconds() / 3600:.0f}h", "high", list(path),
                         [r["evidence_id"], r2["evidence_id"], r3["evidence_id"]], r["t"]))
            if len(out) >= 30:
                return out
    return out

@detector("financial")
def structuring(c):
    tx = _txn(c)
    if not len(tx):
        return []
    band = tx[(tx["amount"] >= 0.8 * c.T) & (tx["amount"] < c.T)]
    out = []
    for acct in set(band["own"].dropna()):
        g = band[band["own"] == acct].sort_values("t")
        for i in range(len(g)):
            w = g[(g["t"] >= g["t"].iloc[i]) & (g["t"] <= g["t"].iloc[i] + pd.Timedelta(days=7))]
            if len(w) >= 3:
                out.append(P(f"Structuring: {len(w)} transactions just under {c.T:,.0f} on {c.nm(acct)} within 7 days "
                             f"({', '.join(f'{a:,.0f}' for a in w['amount'][:8])})", "high", [acct, c.holder.get(acct)],
                             w["evidence_id"].unique().tolist(), w["t"].iloc[0]))
                break
    return out

@detector("financial")
def mule_accounts(c):
    tx = _txn(c)
    if not len(tx):
        return []
    out = []
    for acct, g in tx[tx["dst"].notna()].groupby("dst"):
        ins = g.sort_values("t")
        for i in range(len(ins)):
            w = ins[(ins["t"] >= ins["t"].iloc[i]) & (ins["t"] <= ins["t"].iloc[i] + pd.Timedelta(days=7))]
            srcs = set(w["src"].dropna())
            if len(srcs) >= MULE_MIN_SOURCES:
                outflow = tx[(tx["src"] == acct) & (tx["t"] >= w["t"].min()) & (tx["t"] <= w["t"].max() + pd.Timedelta(hours=72))]["amount"].sum()
                inflow = w["amount"].sum()
                passthru = outflow >= 0.8 * inflow
                out.append(P(f"{'Mule account' if passthru else 'Collection account'} {c.nm(acct)}: {len(srcs)} senders paid "
                             f"{inflow:,.0f} within 7 days" + (f", {outflow:,.0f} sent onward within 72h" if passthru else ""),
                             "high" if passthru else "medium", [acct, c.holder.get(acct), *list(srcs)[:10]],
                             w["evidence_id"].unique().tolist(), w["t"].min()))
                break
    return out

@detector("financial")
def fan_out(c):
    tx = _txn(c)
    if not len(tx):
        return []
    out = []
    for acct, g in tx[tx["src"].notna() & tx["dst"].notna()].groupby("src"):
        g = g.sort_values("t")
        for i in range(len(g)):
            w = g[(g["t"] >= g["t"].iloc[i]) & (g["t"] <= g["t"].iloc[i] + pd.Timedelta(hours=24))]
            if w["dst"].nunique() >= FANOUT_MIN_RECIPIENTS:
                out.append(P(f"Fan-out: {c.nm(acct)} paid {w['dst'].nunique()} different accounts within 24h ({w['amount'].sum():,.0f})",
                             "high", [acct, c.holder.get(acct), *w["dst"].unique()[:10]], w["evidence_id"].unique().tolist(), w["t"].iloc[0]))
                break
    return out

@detector("financial")
def round_amounts(c):
    tx = _txn(c)
    if not len(tx):
        return []
    out = []
    for acct, g in tx.groupby("own"):
        rnd = g[(g["amount"] >= 5000) & (g["amount"] % 1000 == 0)]
        if len(rnd) >= 5 and len(rnd) / len(g) >= 0.5:
            out.append(P(f"{len(rnd)} of {len(g)} transactions on {c.nm(acct)} are round amounts (≥5,000, multiples of 1,000)",
                         "medium", [acct, c.holder.get(acct)], g["evidence_id"].unique().tolist()))
    return out

@detector("financial")
def payments_near_events(c):
    tx = _txn(c)
    if not len(tx):
        return []
    wins = [(to_ts(e.get("time")), e.get("participants") or [], (e.get("description") or "")[:80]) for e in c.events if e.get("time")]
    if c.inc_s is not None:
        wins.append((c.inc_s, c.focus, "the incident"))
    out = []
    for t0, parts, desc in wins:
        if t0 is None:
            continue
        accts = {a for a, h in c.holder.items() if h in parts}
        near = tx[((tx["t"] - t0).abs() <= pd.Timedelta(hours=72)) & (tx["src"].isin(accts) | tx["dst"].isin(accts))]
        if len(near):
            out.append(P(f"{len(near)} payments ({near['amount'].sum():,.0f}) by/to people involved, within ±72h of “{desc}” ({t0})",
                         "high", [*parts, *accts], near["evidence_id"].unique().tolist(), t0))
    return out

@detector("financial")
def large_inflows_and_cash_out(c):
    tx = _txn(c)
    if not len(tx):
        return []
    out = []
    for acct, g in tx[tx["direction"] == "in"].groupby("own"):
        med = g["amount"].median()
        for _, r in g[g["amount"] >= max(c.T, 10 * med)].iterrows():
            cash = tx[(tx["own"] == acct) & (tx["direction"] == "out") & (tx["mode"].isin(["ATM", "CASH"])) &
                      (tx["t"] >= r["t"]) & (tx["t"] <= r["t"] + pd.Timedelta(hours=48))]
            cashed = cash["amount"].sum()
            out.append(P(f"Large inflow {r['amount']:,.0f} into {c.nm(acct)} on {r['t']} (usual {med:,.0f})"
                         + (f" — {cashed:,.0f} withdrawn in cash within 48h" if cashed >= 0.5 * r["amount"] else ""),
                         "high" if cashed >= 0.5 * r["amount"] else "medium", [acct, c.holder.get(acct), r["src"]],
                         [r["evidence_id"], *cash["evidence_id"].tolist()], r["t"]))
    return out

# ---------------- corporate ----------------
@detector("corporate")
def shell_company_indicators(c):
    orgs = [k for k, v in c.nodes.items() if v["type"] == "organization"]
    shared = defaultdict(set)
    for o in orgs:
        for nb in (c.G.neighbors(o) if o in c.G else []):
            types_ = c.etypes[(o, nb)]
            if c.nodes.get(nb, {}).get("type") in ("location", "phone", "email", "domain") or \
               types_ & {"DIRECTOR_OF", "PROMOTER_OF", "SIGNATORY_OF", "SHAREHOLDER_OF"}:
                shared[nb].add(o)
    out = []
    for attr, os_ in shared.items():
        if len(os_) >= 2:
            out.append(P(f"{len(os_)} companies share {c.nodes.get(attr, {}).get('type', 'person')} {c.nm(attr)}: "
                         f"{', '.join(c.nm(o) for o in os_)} — shell / front-company indicator",
                         "high" if len(os_) >= 3 else "medium", [attr, *os_]))
    return out

@detector("corporate")
def multi_company_roles(c):
    out = []
    for p_ in c.people:
        roles = [(nb, c.etypes[(p_, nb)] & {"DIRECTOR_OF", "SHAREHOLDER_OF", "PROMOTER_OF", "SIGNATORY_OF"})
                 for nb in (c.G.neighbors(p_) if p_ in c.G else []) if c.nodes.get(nb, {}).get("type") == "organization"]
        roles = [(o, r) for o, r in roles if r]
        if len(roles) >= 2:
            out.append(P(f"{c.nm(p_)} holds roles in {len(roles)} companies: " + "; ".join(f"{'/'.join(r)} {c.nm(o)}" for o, r in roles),
                         "medium", [p_, *[o for o, _ in roles]]))
    return out

@detector("corporate")
def related_party_transfers(c):
    tx = _txn(c)
    if not len(tx):
        return []
    rel_types = {"FAMILY_OF", "SPOUSE_OF", "DIRECTOR_OF", "SHAREHOLDER_OF", "EMPLOYEE_OF", "PROMOTER_OF", "ASSOCIATE_OF",
                 "FRIEND_OF", "SIGNATORY_OF", "SUBSIDIARY_OF"}
    out = []
    for (s, d), g in tx[tx["src"].notna() & tx["dst"].notna()].groupby(["src", "dst"]):
        hs, hd = c.holder.get(s), c.holder.get(d)
        if hs and hd and (hs == hd or c.etypes[(hs, hd)] & rel_types):
            why = "same holder" if hs == hd else "/".join(sorted(c.etypes[(hs, hd)] & rel_types))
            out.append(P(f"Related-party transfers: {g['amount'].sum():,.0f} in {len(g)} txns {c.nm(hs)} → {c.nm(hd)} ({why})",
                         "high", [s, d, hs, hd], g["evidence_id"].unique().tolist(), g["t"].min()))
    return out

@detector("corporate")
def document_anomalies(c):
    return [P(f"Document anomaly [{a['evidence_id']}]: {a['statement']}", "high", [canon_node(a.get("about"))] if a.get("about") else [],
              [a["evidence_id"]], a.get("time")) for a in db.DB.assertions.find({"kind": "fact", "category": "document_anomaly"})]

# ---------------- digital ----------------
@detector("digital")
def shared_digital_identity(c):
    out = []
    for nid, n in c.nodes.items():
        if n["type"] in ("device", "ip", "email", "handle", "account", "domain"):
            users = [x for x in (c.G.neighbors(nid) if nid in c.G else []) if x in c.people or str(x).startswith("phone:")]
            if len(users) >= 2:
                out.append(P(f"{n['type'].upper()} {n['label']} is shared by {', '.join(c.nm(u) for u in users)}",
                             "high", [nid, *users], n["evidence"]))
    return out

@detector("digital")
def created_together(c):
    items = [(k, to_ts(v["attrs"].get("created_at"))) for k, v in c.nodes.items()
             if v["type"] in ("account", "handle", "email", "domain", "organization") and v["attrs"].get("created_at")]
    items = [(k, t) for k, t in items if t is not None]
    out = []
    for (a, ta), (b, tb) in combinations(items, 2):
        if abs(ta - tb) <= pd.Timedelta(days=1):
            out.append(P(f"{c.nm(a)} and {c.nm(b)} were created within a day of each other ({ta:%Y-%m-%d})", "medium", [a, b], [], ta))
    return out

# ---------------- statements / evidence quality ----------------
@detector("statements")
def threats_and_admissions(c):
    return [P(f"{'Threat' if a['category'] == 'threat' else 'Admission'} [{a['evidence_id']}]: {a['statement']}", "high",
              [x for x in (canon_node(a.get("about")), canon_node(a.get("claimed_by"))) if x], [a["evidence_id"]], a.get("time"))
            for a in db.DB.assertions.find({"kind": "fact", "category": {"$in": ["threat", "admission"]}})]

@detector("evidence_quality")
def single_source_links(c):
    weak = [e for e in c.edges if e["sources"] == ["gemini"] and len(e["evidence"]) == 1 and e["confidence"] < 0.7]
    if not weak:
        return []
    return [P(f"{len(weak)} AI-derived links rest on a single piece of evidence with low confidence — corroborate before relying on them: "
              + "; ".join(f"{c.nm(e['src'])} {e['type']} {c.nm(e['dst'])} [{e['evidence'][0]}]" for e in weak[:15]), "low",
              [x for e in weak[:15] for x in (e["src"], e["dst"])], [e["evidence"][0] for e in weak[:15]])]

@detector("evidence_quality")
def unconfirmed_identities(c):
    out = []
    n_faces = db.DB.persons.count_documents({"status": "unidentified", "merged_into": None})
    auto_v = list(db.DB.voices.find({"link_source": "auto_face_match"}))
    pend = db.DB.merge_candidates.count_documents({"status": "pending"})
    if n_faces:
        out.append(P(f"{n_faces} faces are still unidentified", "low"))
    if auto_v:
        out.append(P(f"{len(auto_v)} voice ↔ person links were made automatically from video and are not investigator-confirmed: "
                     + ", ".join(f"{v['_id']}→{display_name(v['person_id'])}" for v in auto_v[:10]), "low",
                     [canon_node(v["person_id"]) for v in auto_v[:10]]))
    if pend:
        out.append(P(f"{pend} possible duplicate people/companies await a decision (labelling cell)", "low"))
    return out

def detect_patterns():
    require_case()
    c = Ctx()
    found = []
    for name, group, f in DETECTORS:
        try:
            res = f(c) or []
        except Exception as ex:
            print(f"  detector {name} failed: {ex!r}")
            continue
        for r in res:
            r["nodes"] = [x for x in r["nodes"] if x]
            found.append({"kind": name, "group": group, "source": "detector", **r})
    db.DB.patterns.delete_many({"source": "detector"})
    if found:
        db.DB.patterns.insert_many(found)
    print(f"Patterns: {len(found)} found by {len(DETECTORS)} detectors · " +
          ", ".join(f"{k}: {v}" for k, v in Counter(p_["group"] for p_ in found).most_common()))
    return found

