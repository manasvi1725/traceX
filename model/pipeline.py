
import database as db

from document_processing import (
    register_evidence,
    labelling_status,
)

from video_processing import PERCEIVE

from identity_store import find_duplicate_candidates

from audio_processing import resolve_voice_links

from gemini_analysis import (
    verify_edges,
    analyze_statements,
    build_notes,
    synthesize_patterns_and_gaps,
)

from knowledge_graph import build_graph
from pattern_detection import detect_patterns
from timeline import build_timeline
from report_export import export_report


def perceive_pending():
    """Perceive all registered evidence that has not yet been processed."""

    db.require_case()

    while True:
        pending = list(
            db.DB.evidence.find({
                "stage": "registered",
                "error": None,
            })
        )

        if not pending:
            break

        for evidence in pending:
            eid = evidence["_id"]

            print(
                f"Processing {eid} "
                f"({evidence['kind']}) "
                f"{evidence['orig_name']}"
            )

            try:
                kind = evidence["kind"]

                if kind not in PERCEIVE:
                    raise ValueError(
                        f"Unsupported evidence type: {kind}"
                    )

                PERCEIVE[kind](eid, evidence["path"])

                db.DB.evidence.update_one(
                    {"_id": eid},
                    {
                        "$set": {
                            "stage": "perceived",
                            "error": None,
                        }
                    },
                )

            except Exception as ex:
                db.DB.evidence.update_one(
                    {"_id": eid},
                    {
                        "$set": {
                            "error": repr(ex)[:500],
                        }
                    },
                )

                print(f"Failed to process {eid}: {ex!r}")

    resolve_voice_links()
    db.save_case()


def retry_failed():
    """Retry evidence items that previously failed perception."""

    db.require_case()

    db.DB.evidence.update_many(
        {
            "error": {"$ne": None},
            "stage": "registered",
        },
        {
            "$set": {"error": None},
        },
    )

    perceive_pending()


def ingest(paths=None):
    """Register evidence files and run local perception."""

    db.require_case()

    if paths is None:
        paths = sorted(
            p
            for p in db.INBOX_DIR.iterdir()
            if p.is_file()
            and not p.name.startswith(("_", "."))
        )

    for path in paths:
        register_evidence(path)

    perceive_pending()

    find_duplicate_candidates()

    labelling_status()

    db.save_case()


def rebuild_knowledge():
    """Understand evidence and rebuild the complete investigation."""

    db.require_case()

    # 1. Gemini understanding of newly perceived evidence
    from gemini_understanding import understand_pending

    understand_pending()

    # 2. Build the knowledge graph
    build_graph()

    # 3. Identify possible duplicate entities
    find_duplicate_candidates()

    # 4. Verify graph relationships against evidence
    verify_edges()

    # 5. Detect investigation patterns
    detect_patterns()

    # 6. Build the unified timeline
    build_timeline()

    # 7. Analyze statements and generate analyst notes
    analyze_statements()
    build_notes()

    # 8. Synthesize patterns and evidence gaps
    synthesize_patterns_and_gaps()

    # 9. Export the investigation report
    export_report()

    db.save_case()

    print("TraceX investigation rebuild completed.")
