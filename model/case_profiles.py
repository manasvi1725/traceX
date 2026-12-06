
import re
import pandas as pd

try:
    from . import database as db
    from .config import CASE_TIMEZONE, GEMINI_REASON_MODEL
    from .shared_helpers import gemini
except ImportError:
    import database as db
    from config import CASE_TIMEZONE, GEMINI_REASON_MODEL
    from shared_helpers import gemini


# ============================================================
# 1. ENTITY TYPES
# ============================================================

ENTITY_TYPES = {
    "person": "an individual",
    "organization": "company, firm, shell entity, NGO, gang, department",
    "phone": "phone number",
    "email": "email address",
    "handle": "social-media / messaging handle or username",
    "account": "bank account, UPI id, wallet, card or crypto address",
    "vehicle": "vehicle (plate number when visible)",
    "location": "address, place, landmark, GPS point",
    "device": "phone handset (IMEI), laptop, SIM, router",
    "ip": "IP address",
    "domain": "website / domain / URL",
    "document": "invoice, contract, agreement, ID, report",
    "object": "physical item of interest",
    "weapon": "weapon",
    "drug": "narcotic substance / consignment",
    "group": "chat group / channel",
}


# ============================================================
# 2. RELATION GROUPS
# ============================================================

RELATION_GROUPS = {
    "communication": [
        "CALLED", "MESSAGED", "EMAILED", "MET",
        "CONTACTED_ONLINE", "MENTIONED"
    ],

    "financial": [
        "TRANSFERRED_TO", "PAID", "RECEIVED_FROM",
        "HOLDS_ACCOUNT", "SIGNATORY_OF", "LOANED_TO",
        "INVESTED_IN", "INVOICED", "OWES", "WITHDREW_CASH"
    ],

    "corporate": [
        "DIRECTOR_OF", "SHAREHOLDER_OF", "EMPLOYEE_OF",
        "PROMOTER_OF", "AUDITOR_OF", "CONTRACTED_WITH",
        "SUBSIDIARY_OF", "REGISTERED_AT", "SHARES_ADDRESS_WITH"
    ],

    "physical": [
        "PRESENT_AT", "SEEN_WITH", "TRAVELLED_TO",
        "LIVES_AT", "WORKS_AT", "VISITED", "FLED_TO"
    ],

    "ownership": [
        "OWNS", "DRIVES", "POSSESSES", "RENTED",
        "USES_PHONE", "USES_DEVICE", "USES_EMAIL", "USES_HANDLE"
    ],

    "digital": [
        "LOGGED_IN_FROM", "ACCESSED", "HOSTED_ON",
        "REGISTERED_DOMAIN", "SENT_PHISHING_TO",
        "HACKED", "SHARES_DEVICE_WITH"
    ],

    "social": [
        "FAMILY_OF", "SPOUSE_OF", "FRIEND_OF",
        "ASSOCIATE_OF", "KNOWS", "RIVAL_OF", "MEMBER_OF"
    ],

    "criminal": [
        "INSTRUCTED", "THREATENED", "ASSAULTED",
        "SUPPLIED", "BOUGHT_FROM", "RECRUITED",
        "DECEIVED", "BRIBED", "KIDNAPPED",
        "TRAFFICKED", "HARBOURED", "ACCOMPLICE_OF",
        "VICTIM_OF"
    ],

    "event": [
        "PARTICIPATED_IN", "OCCURRED_AT"
    ],

    "other": [
        "OTHER"
    ],
}


UNDIRECTED = {
    "SEEN_WITH", "MET", "FAMILY_OF", "SPOUSE_OF",
    "FRIEND_OF", "ASSOCIATE_OF", "KNOWS", "RIVAL_OF",
    "SHARES_ADDRESS_WITH", "SHARES_DEVICE_WITH",
    "ACCOMPLICE_OF", "CONTRACTED_WITH", "CALLED"
}


FACT_CATEGORIES = [
    "activity", "movement", "appearance", "statement",
    "claim", "alibi", "financial", "threat",
    "admission", "document_anomaly", "digital", "other"
]


# ============================================================
# 3. CASE-TYPE PROFILES
# ============================================================

CASE_PROFILES = {
    "general": {
        "label": "General / mixed",
        "hints": [],
        "checklist": [
            "Who did what, where, when — and what evidence shows it?",
            "Who is connected to whom and how strongly?"
        ]
    },

    "violent_crime": {
        "label": "Violent crime (murder, assault, robbery)",
        "hints": [
            "presence at the scene and its time window",
            "weapons, injuries, blood, clothing",
            "vehicles used to arrive/flee",
            "motive (disputes, debts, threats)",
            "alibis and who can confirm them"
        ],
        "checklist": [
            "Who was at or near the scene during the incident window?",
            "Any threats or disputes before the incident?",
            "How did suspects arrive and leave (vehicles, routes)?",
            "Do alibis hold against calls, CCTV, location data?",
            "Communication between suspects right before/after the incident?"
        ]
    },

    "fraud_scam": {
        "label": "Fraud / scam (cheating, online fraud, investment / job / loan scams)",
        "hints": [
            "victim payments (amount, date, account / UPI receiving it)",
            "mule accounts and onward transfers",
            "scripts, promises, fake documents, websites, apps",
            "phone numbers / handles used to contact victims",
            "who controls the receiving accounts"
        ],
        "checklist": [
            "Where did each victim payment go, and where did it move next?",
            "Which accounts behave like mules?",
            "Who controls the numbers, handles, websites used on victims?",
            "How many victims, total loss, time span?",
            "Who benefits finally (cash-out points)?"
        ]
    },

    "corporate_financial": {
        "label": "Corporate / financial crime (embezzlement, shell companies, tax, money laundering)",
        "hints": [
            "directors, shareholders, signatories, auditors",
            "registered addresses and shared contact details",
            "related-party transactions, round-tripping",
            "invoices without delivery, backdated documents",
            "loans, advances, write-offs"
        ],
        "checklist": [
            "Which companies share directors, addresses, phones, emails?",
            "Do funds move in circles or through layers?",
            "Are there related-party transactions not disclosed?",
            "Which documents look fabricated or backdated?",
            "Who are the ultimate beneficiaries?"
        ]
    },

    "cyber_crime": {
        "label": "Cyber crime (hacking, phishing, sextortion, data theft)",
        "hints": [
            "IP addresses, devices, domains, hosting",
            "handles, emails, phishing messages",
            "login times and locations",
            "crypto wallets, payment trails",
            "malware, tools, leaked data"
        ],
        "checklist": [
            "Which devices / IPs / handles link to which person?",
            "Timeline of the intrusion or extortion",
            "Shared infrastructure across incidents?",
            "Where did ransom / payments go?"
        ]
    },

    "narcotics": {
        "label": "Narcotics",
        "hints": [
            "consignments, quantities, prices, code words",
            "suppliers, carriers, buyers",
            "stash locations, routes, vehicles",
            "cash collection points, payments"
        ],
        "checklist": [
            "Supply chain: source → carriers → distributors → buyers",
            "Code words and what they mean",
            "Stash houses, routes, vehicles",
            "Money flow back up the chain"
        ]
    },

    "trafficking": {
        "label": "Human trafficking / kidnapping",
        "hints": [
            "victims, recruiters, transporters, harbourers",
            "travel, transport, routes, hotels",
            "documents (IDs, passports, fake job offers)",
            "payments for victims, ransom"
        ],
        "checklist": [
            "Recruitment → transport → harbouring chain",
            "Where victims were held and when",
            "Who paid and who received",
            "Other victims linked to the same people?"
        ]
    },

    "missing_person": {
        "label": "Missing person",
        "hints": [
            "last seen time, place, with whom",
            "phone activity before going missing",
            "travel, vehicles, transactions",
            "relationships, disputes, threats"
        ],
        "checklist": [
            "Last confirmed sighting / call / transaction",
            "Who was in contact in the last 72 hours?",
            "Any movement after the last sighting?",
            "Unaccounted periods for persons of interest"
        ]
    },
}


# ============================================================
# 4. DATABASE CASE CONTEXT
# ============================================================

def save_case_context(ctx):
    """Save or update the active investigation's case context."""

    if db.DB is None:
        raise RuntimeError("No investigation is currently open.")

    db.DB.case.update_one(
        {"_id": "context"},
        {
            "$set": {
                **ctx,
                "updated_at": db.now()
            }
        },
        upsert=True
    )


def case_ctx():
    """Retrieve the active investigation's case context."""

    if db.DB is None:
        raise RuntimeError("No investigation is currently open.")

    return db.DB.case.find_one({"_id": "context"}) or {}


# ============================================================
# 5. BUILD CASE PROFILE
# ============================================================

def case_profile():
    """Build the active case profile, including investigator-approved additions."""

    context = case_ctx()

    profile = dict(
        CASE_PROFILES.get(
            context.get("case_type") or "general",
            CASE_PROFILES["general"]
        )
    )

    extra = context.get("ontology_extra") or {}

    entities = dict(
        ENTITY_TYPES,
        **{
            entity["name"]: entity.get("description", "")
            for entity in extra.get("entity_types", [])
        }
    )

    relations = {
        group: list(types_)
        for group, types_ in RELATION_GROUPS.items()
    }

    for relation in extra.get("relation_types", []):
        group = relation.get("group") or "other"
        relations.setdefault(group, [])

        if relation["name"] not in relations[group]:
            relations[group].append(relation["name"])

    profile.update(
        entity_types=entities,
        relation_groups=relations,
        watch_for=extra.get("watch_for", [])
    )

    return profile


# ============================================================
# 6. RELATION HELPERS
# ============================================================

def relation_group(rtype):
    for group, types_ in case_profile()["relation_groups"].items():
        if rtype in types_:
            return group

    return "other"


def all_relation_types():
    return [
        relation
        for types_ in case_profile()["relation_groups"].values()
        for relation in types_
    ]


# ============================================================
# 7. GEMINI CASE-SPECIFIC ONTOLOGY SUGGESTIONS
# ============================================================

def suggest_ontology():
    """
    Gemini proposes additional entity types, relation types,
    and things to watch for based on the case brief.
    Investigator approval is handled separately.
    """

    context = case_ctx()

    result = gemini(
        [
            f"Case type: {context.get('case_type')}\n"
            f"Case: {context.get('title')}\n"
            f"{context.get('summary')}\n"
            f"Offence: {context.get('offence')}\n\n"

            f"Existing entity types: {list(ENTITY_TYPES)}\n"
            f"Existing relation types: {RELATION_GROUPS}\n\n"

            "Propose ONLY additional, case-specific types that are missing "
            "(maximum 8 each) and specific things analysts should watch for "
            "in the evidence. Return JSON "
            "{\"entity_types\": [{\"name\", \"description\"}], "
            "\"relation_types\": [{\"name\": \"UPPER_SNAKE\", "
            "\"group\": one of the existing relation groups, "
            "\"description\"}], "
            "\"watch_for\": [str]}"
        ],
        model=GEMINI_REASON_MODEL
    )

    return result or {
        "entity_types": [],
        "relation_types": [],
        "watch_for": []
    }


# ============================================================
# 8. INCIDENT WINDOW
# ============================================================

def incident_window():
    context = case_ctx()

    start = to_ts(context.get("incident_start"))
    end = to_ts(context.get("incident_end"))

    if start is not None and end is None:
        end = start + pd.Timedelta(hours=2)

    return start, end


# ============================================================
# 9. TIME CONVERSION
# ============================================================

def to_ts(value):
    """
    Convert a time string into a case-local pandas Timestamp.

    Naive timestamps are treated as case-local wall-clock times.
    Timezone-aware timestamps are converted to CASE_TIMEZONE.
    """

    if value is None:
        return None

    try:
        if pd.isna(value):
            return None
    except (TypeError, ValueError):
        pass

    value = str(value)

    timestamp = pd.to_datetime(
        value,
        errors="coerce",
        dayfirst=not bool(re.match(r"^\d{4}-", value))
    )

    if pd.isna(timestamp):
        return None

    if timestamp.tzinfo is not None:
        timestamp = (
            timestamp
            .tz_convert(CASE_TIMEZONE)
            .tz_localize(None)
        )

    return timestamp


def to_iso(value):
    """Convert a timestamp to ISO format using case-local time."""

    timestamp = to_ts(value)

    return timestamp.isoformat() if timestamp is not None else None


# ============================================================
# 10. CASE BRIEF FOR GEMINI
# ============================================================

def case_brief():
    """Build a concise case brief with known people and organizations."""

    context = case_ctx()

    roster = [
        (
            f"- {p['_id']}: "
            f"{p.get('name') or 'UNIDENTIFIED'} | "
            f"role={p.get('role')} | "
            f"phones={p.get('phones', [])}"
        )
        for p in db.DB.persons.find(
            {"merged_into": None},
            {
                "name": 1,
                "role": 1,
                "phones": 1
            }
        ).limit(80)
    ]

    organizations = [
        f"- {node['_id']}: {node['label']}"
        for node in db.DB.nodes.find(
            {"type": {"$in": ["organization", "account"]}}
        ).sort("degree", -1).limit(30)
    ]

    profile = case_profile()

    return (
        f"CASE TYPE: {profile['label']}\n"
        f"CASE: {context.get('title', '')}\n"
        f"SUMMARY: {context.get('summary', '')}\n"
        f"OFFENCE: {context.get('offence', '')}\n"
        f"TIMEFRAME: {context.get('timeframe', '')}\n"
        f"INCIDENT WINDOW: "
        f"{context.get('incident_start') or '?'} → "
        f"{context.get('incident_end') or '?'} "
        f"at {context.get('incident_location') or '?'}\n"
        f"KEY LOCATIONS: {context.get('key_locations', [])}\n"
        f"OBJECTIVES: {context.get('objectives', [])}\n"
        f"FOCUS FOR THIS CASE TYPE: "
        f"{profile['hints'] + profile['watch_for']}\n"
        "KNOWN PEOPLE:\n"
        + "\n".join(roster)
        + (
            "\nKEY ORGANISATIONS / ACCOUNTS:\n"
            + "\n".join(organizations)
            if organizations
            else ""
        )
    )
