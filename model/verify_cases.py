import database as db

investigator = "traceX_test_101"

for case_id in ["case_alpha", "case_beta"]:
    db.open_investigation(
        investigator=investigator,
        case_id=case_id,
        title=case_id
    )

    records = list(db.DB.evidence.find({"case_id": case_id}))

    print(f"\n--- {case_id} ---")
    print("Evidence records:", len(records))

    for record in records:
        print({
            key: record.get(key)
            for key in ["_id", "case_id", "filename", "file_name", "kind", "sha256"]
            if key in record
        })
