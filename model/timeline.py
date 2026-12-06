import pandas as pd

import database as db

from config import TIMELINE_GAP_HOURS

from shared_helpers import mmss

from case_profiles import (
    to_ts,
    to_iso,
    incident_window,
    case_ctx,
)

from identity_store import (
    display_name,
    find_person,
    canon_node,
    node_id,
    people_in,
)

from video_processing import (
    evidence_start,
    abs_time,
)


def _lbl(x):
    if x is None:
        return None

    return (
        display_name(x)
        if str(x).startswith("P")
        else (db.DB.nodes.find_one({"_id": x}) or {}).get("label", x)
    )


def build_timeline():
    db.require_case()

    items, ep = [], {}

    def who_of_phone(ph):
        if ph not in ep:
            ep[ph] = find_person(phone=ph) or f"phone:{ph}"
        return ep[ph]

    def add(
        t,
        kind,
        what,
        who=(),
        where=None,
        evidence=(),
        source="",
        t_end=None,
        precision="exact",
        offset=None,
        conf=0.8,
    ):
        ts = to_ts(t) if not isinstance(t, pd.Timestamp) else t

        items.append({
            "t": ts.isoformat() if ts is not None else None,
            "t_end": to_iso(t_end),
            "kind": kind,
            "what": (what or "")[:300],
            "who": [canon_node(w) for w in who if w],
            "where": canon_node(where) if where else None,
            "evidence": [e for e in evidence if e],
            "source": source,
            "precision": precision,
            "offset": offset,
            "confidence": conf,
            "anchor": False,
        })

    # 1. Gemini events
    for a in db.DB.assertions.find({"kind": "event"}):
        add(
            a.get("time"),
            "event",
            a.get("description"),
            a.get("participants") or [],
            a.get("location"),
            [a["evidence_id"]],
            "gemini",
            a.get("end_time"),
            a.get("time_precision") or "approx",
            a.get("video_offset"),
        )

    # 2. Timed facts
    for a in db.DB.assertions.find({
        "kind": "fact",
        "time": {"$ne": None},
    }):
        add(
            a["time"],
            a.get("category") or "fact",
            a.get("statement"),
            [a.get("about"), a.get("claimed_by")],
            None,
            [a["evidence_id"]],
            "gemini",
            conf=a.get("confidence", 0.5),
        )

        # 3. Calls
    for c in db.DB.calls.find({"time": {"$ne": None}}):
        add(
            c["time"],
            "call",
            f"call {c['a']} → {c['b']}"
            + (f" ({c['duration']:.0f}s)" if c.get("duration") else ""),
            [who_of_phone(c["a"]), who_of_phone(c["b"])],
            node_id("location", c["cell"]) if c.get("cell") else None,
            [c["evidence_id"]],
            "call_log",
            precision="exact" if c.get("cell") is None else "exact (tower)",
        )
        
    # 4. Messages
    for m in db.DB.messages.find({"time": {"$ne": None}}):
        add(
            m["time"],
            m["channel"],
            (m.get("subject") + ": " if m.get("subject") else "")
            + (m.get("text") or "")[:200],
            [
                m.get("sender"),
                *[
                    r for r in m.get("recipients") or []
                    if not str(r).startswith("group:")
                ],
            ],
            None,
            [m["evidence_id"]],
            m["channel"],
        )

    # 5. Transactions
    holders = {
        e["dst"]: e["src"]
        for e in db.DB.edges.find({"type": "HOLDS_ACCOUNT"})
    }

    for t in db.DB.transactions.find():
        add(
            t["time"],
            "payment",
            f"{t['amount']:,.0f} "
            f"{_lbl(t['src']) or 'cash'} → "
            f"{_lbl(t['dst']) or 'cash'} "
            f"{t.get('mode') or ''}",
            [
                holders.get(t["src"]),
                holders.get(t["dst"]),
            ],
            None,
            [t["evidence_id"]],
            "statement",
        )

    # 6. Image, video and audio recordings
    for e in db.DB.evidence.find({
        "kind": {"$in": ["image", "video", "audio"]}
    }):
        st = evidence_start(e["_id"])

        locs = [
            a["node"]
            for a in db.DB.assertions.find({
                "evidence_id": e["_id"],
                "kind": "entity",
                "type": "location",
            })
        ]

        if st is not None:
            add(
                st,
                "recording",
                f"{e['kind']} {e['orig_name']} recorded "
                f"({e.get('time_source')})",
                people_in(e["_id"]),
                locs[0] if locs else None,
                [e["_id"]],
                e.get("time_source") or "",
                precision="exact",
            )

        # 7. Face sightings
        for pid in people_in(e["_id"]):
            ts = sorted(
                s["t"]
                for s in db.DB.sightings.find({
                    "evidence_id": e["_id"],
                    "person_id": pid,
                })
            )

            if ts:
                add(
                    abs_time(e["_id"], ts[0]),
                    "seen",
                    f"{display_name(pid)} on camera "
                    f"{mmss(ts[0])}–{mmss(ts[-1])} in {e['_id']}",
                    [pid],
                    locs[0] if locs else None,
                    [e["_id"]],
                    "face_match",
                    abs_time(e["_id"], ts[-1]),
                    "exact" if st is not None else "relative",
                    f"{mmss(ts[0])}",
                )

        # 8. Voice sightings
        for u in db.DB.utterances.find({
            "evidence_id": e["_id"],
            "voice_id": {"$ne": None},
        }):
            v = db.DB.voices.find_one({"_id": u["voice_id"]})

            if v and v.get("person_id"):
                add(
                    abs_time(e["_id"], u["start"]),
                    "spoke",
                    f"“{u['text'][:160]}”",
                    [v["person_id"]],
                    None,
                    [e["_id"]],
                    f"voice ({v.get('link_source')})",
                    precision="exact" if st is not None else "relative",
                    offset=mmss(u["start"]),
                )

    # 9. Incident window
    s_, e_ = incident_window()
    c = case_ctx()

    if s_ is not None:
        add(
            s_,
            "incident",
            f"INCIDENT START — {c.get('title')}",
            [],
            node_id("location", c["incident_location"])
            if c.get("incident_location") else None,
            [],
            "case_context",
            e_,
        )

    # 10. Key moments
    focus = [
        p["_id"]
        for p in db.DB.persons.find({
            "is_suspect": True,
            "merged_into": None,
        })
    ]

    for it in items:
        t = to_ts(it["t"])

        in_win = (
            s_ is not None
            and t is not None
            and s_ - pd.Timedelta(hours=6)
            <= t
            <= e_ + pd.Timedelta(hours=6)
        )

        if it["kind"] == "incident" or (
            in_win
            and it["kind"] in (
                "event", "seen", "payment", "alibi", "claim"
            )
            and set(it["who"]) & set(focus)
        ):
            it["anchor"] = True

    # 11. High-severity timed patterns
    for p_ in db.DB.patterns.find({
        "severity": "high",
        "time": {"$ne": None},
    }):
        add(
            p_["time"],
            "pattern",
            p_["description"],
            [
                n for n in p_.get("nodes", [])
                if str(n).startswith("P")
            ],
            None,
            p_.get("evidence", []),
            "detector:" + p_["kind"],
        )

        items[-1]["anchor"] = True

    # 12. Unaccounted gaps around incident
    db.DB.patterns.delete_many({"source": "timeline"})

    gaps = []

    if s_ is not None:
        w0 = s_ - pd.Timedelta(hours=24)
        w1 = e_ + pd.Timedelta(hours=24)

        for pid in focus:
            ts = sorted(
                t for t in (
                    to_ts(it["t"])
                    for it in items
                    if pid in it["who"]
                    and it["kind"] not in ("gap", "pattern")
                )
                if t is not None and w0 <= t <= w1
            )

            pts = [w0] + ts + [w1]

            for a, b in zip(pts, pts[1:]):
                if (b - a) >= pd.Timedelta(
                    hours=TIMELINE_GAP_HOURS
                ):
                    overlaps = a <= e_ and b >= s_

                    gaps.append({
                        "t": a.isoformat(),
                        "t_end": b.isoformat(),
                        "kind": "gap",
                        "who": [pid],
                        "what": (
                            f"No evidence of {display_name(pid)}'s activity "
                            f"for {(b - a).total_seconds() / 3600:.1f}h"
                            + (
                                " — overlaps the incident window"
                                if overlaps else ""
                            )
                        ),
                        "where": None,
                        "evidence": [],
                        "source": "timeline",
                        "precision": "exact",
                        "offset": None,
                        "confidence": 1.0,
                        "anchor": overlaps,
                    })

                    if overlaps:
                        db.DB.patterns.insert_one({
                            "kind": "unaccounted_gap",
                            "group": "timeline",
                            "source": "timeline",
                            "severity": "high",
                            "description": (
                                gaps[-1]["what"]
                                + f" ({a:%Y-%m-%d %H:%M} → "
                                f"{b:%Y-%m-%d %H:%M})"
                            ),
                            "nodes": [pid],
                            "evidence": [],
                            "time": a.isoformat(),
                        })

    # 13. Save timeline
    db.DB.timeline.delete_many({})

    if items or gaps:
        db.DB.timeline.insert_many(items + gaps)

    print(
        f"Timeline: {len(items)} items "
        f"({sum(1 for i in items if i['t'])} with clock time), "
        f"{len(gaps)} gaps, "
        f"{sum(1 for i in items + gaps if i['anchor'])} key moments"
    )


def timeline_df():
    df_ = pd.DataFrame(
        list(db.DB.timeline.find({}, {"_id": 0}))
    )

    if df_.empty:
        return df_

    df_["ts"] = pd.to_datetime(df_["t"], errors="coerce")

    df_["who_names"] = df_["who"].map(
        lambda w: ", ".join(_lbl(x) or "" for x in w)
    )

    df_["where_name"] = df_["where"].map(_lbl)

    df_["evidence_s"] = df_["evidence"].map(
        lambda e: ", ".join(e)
    )

    df_["when"] = df_["t"].fillna(
        df_["evidence_s"] + " @" + df_["offset"].fillna("?")
    )

    return df_.sort_values(
        ["ts", "evidence_s"],
        na_position="last",
    ).reset_index(drop=True)
