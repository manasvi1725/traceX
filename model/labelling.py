
import database as db

from identity_store import (
    ROLES,
    find_person,
    merge_persons,
    add_alias,
    link_phone,
    normalize_phone,
    create_person,
    touch,
)


def label_person(pid, name, phone=None, role=None):
    """Identify a person detected in evidence."""

    db.require_case()

    if not db.DB.persons.find_one({"_id": pid}):
        raise ValueError(f"Person not found: {pid}")

    name = (name or "").strip()

    if name:
        existing = find_person(name=name)

        if existing and existing != pid:
            pid = merge_persons(existing, pid)
        else:
            db.DB.persons.update_one(
                {"_id": pid},
                {
                    "$set": {
                        "name": name,
                        "status": "identified",
                    }
                },
            )
            add_alias(pid, name)

    db.DB.persons.update_one(
        {"_id": pid},
        {
            "$set": {
                "identified_by": "investigator",
            }
        },
    )

    if phone:
        normalized = normalize_phone(phone) or phone.strip()
        link_phone(normalized, None, pid, force=True)

    if role:
        if role not in dict(ROLES):
            raise ValueError(f"Invalid person role: {role}")

        db.DB.persons.update_one(
            {"_id": pid},
            {
                "$set": {
                    "role": role,
                    "is_suspect": role == "suspect",
                }
            },
        )

    touch(pid)

    return pid


def mark_unidentifiable(pid):
    """Mark a face as reviewed but impossible to identify."""

    db.require_case()

    result = db.DB.persons.update_one(
        {"_id": pid},
        {
            "$set": {
                "status": "unknown_confirmed",
                "identified_by": "investigator",
            }
        },
    )

    if result.matched_count == 0:
        raise ValueError(f"Person not found: {pid}")


def label_voice(vid, name=None, pid=None):
    """Link an unidentified voice to an existing or new person."""

    db.require_case()

    if not db.DB.voices.find_one({"_id": vid}):
        raise ValueError(f"Voice not found: {vid}")

    pid = pid or find_person(name=name)

    if not pid:
        if not name or not name.strip():
            raise ValueError("Provide an existing person ID or a person's name.")

        pid = create_person(name.strip())

    db.DB.voices.update_one(
        {"_id": vid},
        {
            "$set": {
                "person_id": pid,
                "link_source": "investigator",
            }
        },
    )

    touch(pid)

    return pid


def label_phone(number, name):
    """Assign an unowned phone number to a person."""

    db.require_case()

    if not number or not number.strip():
        raise ValueError("Phone number is required.")

    if not name or not name.strip():
        raise ValueError("Person name is required.")

    pid = find_person(name=name.strip()) or create_person(name.strip())

    link_phone(
        normalize_phone(number) or number.strip(),
        None,
        pid,
        force=True,
    )

    return pid
