
from pathlib import Path

import database as db

from case_profiles import (
    case_ctx,
    case_profile,
)

from pattern_detection import SEV

from timeline import timeline_df


def export_report():
    db.require_case()

    c = case_ctx()

    out_dir = Path(db.OUT_DIR)
    out_dir.mkdir(parents=True, exist_ok=True)

    parts = [
        f"# {c.get('title')}\n\n"
        f"**Case type:** {case_profile()['label']}  \n"
        f"**Incident:** {c.get('incident_start') or '?'} → "
        f"{c.get('incident_end') or '?'} at "
        f"{c.get('incident_location') or '?'}\n\n"
        f"{c.get('summary')}\n\n"
        f"## Case summary\n{c.get('case_summary') or ''}\n"
    ]

    # Checklist
    if c.get("checklist"):
        parts.append(
            "## Checklist\n"
            + "\n".join(
                f"- **{q.get('question')}** — "
                f"{q.get('answer')} "
                f"({', '.join(q.get('evidence', []))})"
                for q in c["checklist"]
            )
        )

    # Evidence register
    parts.append(
        "\n## Evidence register (chain of custody)\n"
        "| id | file | type | sha256 | added | recorded | stage |\n"
        "|---|---|---|---|---|---|---|"
    )

    parts += [
        f"| {e['_id']} | {e['orig_name']} | {e['kind']} | "
        f"`{(e.get('sha256') or 'N/A')[:16]}…`"
        f"{e.get('start_time') or ''} | {e['stage']} |"
        for e in db.DB.evidence.find()
    ]

    # Patterns
    parts.append("\n## Patterns (most severe first)")

    for p_ in sorted(
        db.DB.patterns.find(),
        key=lambda p_: -SEV.get(p_.get("severity"), 1),
    ):
        parts.append(
            f"- **[{(p_.get('severity') or '').upper()}] "
            f"{p_.get('group')}/{p_.get('kind')}**: "
            f"{p_.get('description')} "
            f"{p_.get('evidence', '')}"
        )

    # Timeline
    parts.append("\n## Key moments (timeline)")

    tl = timeline_df()

    if not tl.empty:
        parts += [
            f"- {r['when']} · {r['kind']} · "
            f"{r['who_names']} · {r['what']} {r['evidence_s']}"
            for _, r in tl[tl["anchor"]].iterrows()
        ]

        tl.drop(columns=["ts"]).to_csv(
            out_dir / "timeline_full.csv",
            index=False,
        )

    # Gaps and next steps
    parts.append("\n## Gaps / next steps")

    parts += [
        f"- [{g.get('priority')}] **{g.get('missing')}** — "
        f"{g.get('why_it_matters')} → "
        f"{g.get('how_to_get_it')}"
        for g in db.DB.gaps.find()
    ]

    # Analyst notes
    parts.append("\n## Notes")

    parts += [
        f"\n### {n['label']} ({n['_id']})\n{n['note']}"
        for n in db.DB.nodes.find(
            {"note": {"$ne": None}}
        ).sort("degree", -1)
    ]

    # Save report
    path = out_dir / "case_report.md"
    path.write_text("\n".join(parts), encoding="utf-8")

    # Export database snapshot
    db.export_case()

    print(
        "Report:", path,
        "| timeline:", out_dir / "timeline_full.csv",
        "| DB snapshot:", out_dir / "db_snapshot.json",
    )
