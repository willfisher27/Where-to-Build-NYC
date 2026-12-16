"""Metric definitions. Each function implements a section of docs/methodology.md.

All functions take a DuckDB connection and read/write named tables, so the same
SQL runs on the real data (build.py) and on hand-built fixtures (tests/).

Input tables expected:
  lots  - normalized PLUTO lots (see stage.py), one row per BBL, with nta2020
  hdb   - normalized Housing Database jobs (see stage.py)
"""

from __future__ import annotations

import duckdb

from .combined_lots import SITE_USED_THRESHOLD, combined_sites  # noqa: F401 (re-exported)
from .streets import QH_FAR, wide_street_eligible

# methodology.md §4 building-class lists
VACANT = ("V0", "V1", "V2", "V3", "V9")
SURFACE_PARKING = ("G6", "G7", "Z2", "RP")
GARAGE = ("G1",)
WAREHOUSE = ("E1", "E2", "E3", "E4", "E7", "E9")
LOWRISE_RETAIL_AUTO = ("K1", "K5", "K6", "K8", "G2", "G3", "G4", "G5", "G8", "GU", "GW")

UNDERUSED_CATEGORIES = {
    "vacant": "Vacant land",
    "surface_parking": "Surface parking",
    "parking_garage": "Parking garage",
    "warehouse": "Low-rise warehouse / storage",
    "lowrise_retail_auto": "Low-rise retail & auto",
}

# Housing Database job_status leading digit -> pipeline stage (methodology.md §2)
STAGES = {
    1: ("filed", "Filed"),
    2: ("under_review", "Under review"),
    3: ("permitted", "Permitted"),
    4: ("partly_finished", "Partly finished"),
    5: ("built", "Built"),
}

# DOB NOW filing_status -> stage (observed values, dobnow-fields.md). The job's stage
# comes from its initial (-I1) filing. Unlisted statuses count as under_review and are logged.
DOBNOW_STAGE = {
    "filed": [
        "Pending Plan Examiner Assignment", "Incomplete", "Pending CPE/ACPE Assignment",
        "Pending QA Assignment", "Pending Prof Cert QA Assignment",
        "Pending Zoning Plan Examiner Assignment",
    ],
    "under_review": [
        "Plan Examiner Review", "Chief Plan Examiner/ Assistant Chief Plan Examiner Review",
        "Zoning Plan Examiner Review", "Objections", "Objections and Referred to Energy",
        "Objections - Update Energy", "QA Failed", "Prof Cert QA Review", "Pending QA Review",
        "Pending L2 Review", "Awaiting Energy Approval", "Loft Board Review", "Loft Board QA Failed",
        "Pending Loft Board Submission", "Approved", "PAA Approved",
    ],
    "permitted": [
        "Permit Issued", "Permit Entire", "Permit Entire - BC/DBC Review",
        "Permit Entire - BC/DBC Review Objections", "SO Plan Examiner Review", "Pending SO PE Assignment",
    ],
    "complete": ["CO Issued", "LOC Issued", "Full Demolition Signed-off", "Inspection Complete"],
    "not_housing": ["TA Certificate of Operation Issued", "PA Certificate of Operation Issued"],
    "hidden": [
        "Filing Withdrawn", "OnHold-NoGoodCheck", "LL 158-2017-Denied",
        "Work Without Permit CPE/ACPE Review (LL 158/17)", "Intent to Revoke",
        "Intent to Revoke - Audit Review in Progress", "Revoked", "Disapproved",
    ],
}
RECENT_STAGES = {"filed": "Filed", "under_review": "Under review", "permitted": "Permitted"}
# post-approval amendments (-P#) whose unit counts we trust
APPROVED_AMENDMENT = ("Approved", "PAA Approved", "Permit Issued", "Permit Entire", "CO Issued", "LOC Issued")

# §3 homes estimate (D25): floor area per home in recent buildings
HOME_SIZE_SINCE = 2015  # year built on or after
HOME_SIZE_MIN_HOMES = 10  # buildings with at least this many homes
HOME_SIZE_MIN_SAMPLE = 50  # boroughs with fewer buildings use the citywide figures
BOROUGHS = {"1": "Manhattan", "2": "Bronx", "3": "Brooklyn", "4": "Queens", "5": "Staten Island"}

UNDERUSED_PCT_THRESHOLD = 0.25
MIN_UNDERUSED_LOT_AREA = 2000  # sq ft

# §4 "would need a rezoning": the lot types that don't depend on a built share
REZONE_CATEGORIES = {
    "vacant": "Vacant land",
    "surface_parking": "Surface parking",
    "parking_garage": "Parking garage",
}

# §2 stalled jobs: no Buildings Department action in this many years before the Housing Database
# cutoff. Same rule as the `inactive` column of DCP's NTA summary (kyz5-72x5), see D29.
STALLED_YEARS = 3

# §3 room near transit: PLUTO TrnstZone values that make up the Greater Transit Zone
TRANSIT_ZONES = (
    "Manhattan Core and Long Island City Parking Areas",
    "Inner Transit Zone",
    "Outer Transit Zone",
)


def _sql_list(values: tuple[str, ...]) -> str:
    return "(" + ", ".join(f"'{v}'" for v in values) + ")"


def recent_filings(con: duckdb.DuckDBPyConnection, cutoff: str) -> list[str]:
    """§2 recent filings layer (DOB NOW) -> table recent. Returns unmapped statuses.

    One row per job (base number = first 9 characters):
      - only jobs whose initial filing (-I1) is after the Housing Database cutoff
      - stage from the -I1 filing's status (later -S/-Z/-Y filings are separate work types)
      - units from the latest approved post-approval amendment (-P#), else from -I1
      - drop: legalizations, hidden/complete statuses, net 0, jobs already in the Housing Database
      - NTA from the 2020 NTA name, else from the PLUTO lot
    """
    con.execute("CREATE OR REPLACE TEMP TABLE dob_stage_map (status VARCHAR, stage VARCHAR)")
    con.executemany(
        "INSERT INTO dob_stage_map VALUES (?, ?)",
        [(st, stage) for stage, sts in DOBNOW_STAGE.items() for st in sts],
    )
    con.execute(
        f"""
        CREATE OR REPLACE TABLE recent AS
        WITH i1 AS (
            SELECT * FROM dobnow
            WHERE filing_kind = 'I' AND filing_seq = 1 AND filing_date > DATE '{cutoff}'
        ),
        amend AS (
            SELECT base_job, arg_max(proposed_units, filing_seq) AS proposed_units,
                   arg_max(existing_units, filing_seq) AS existing_units,
                   bool_or(coalesce(request_legalization, '') = 'Yes') AS legalization
            FROM dobnow
            WHERE filing_kind = 'P' AND filing_status IN {_sql_list(APPROVED_AMENDMENT)}
                  AND proposed_units IS NOT NULL
            GROUP BY base_job
        ),
        jobs AS (
            SELECT
                i.base_job AS job, i.job_type AS type, i.filing_status AS status,
                CASE WHEN i.filing_status ILIKE 'on%hold%' THEN 'hidden'
                     ELSE coalesce(m.stage, 'under_review') END AS stage,
                m.stage IS NULL AND NOT i.filing_status ILIKE 'on%hold%' AS unmapped,
                i.address, i.bbl, i.filing_date AS filed, i.first_permit_date AS permitted, i.floors,
                coalesce(a.proposed_units, i.proposed_units, 0) - coalesce(a.existing_units, i.existing_units, 0) AS units,
                coalesce(i.request_legalization, '') = 'Yes' OR coalesce(a.legalization, false) AS legalization,
                i.latitude, i.longitude, i.nta_name
            FROM i1 i
            LEFT JOIN amend a USING (base_job)
            LEFT JOIN dob_stage_map m ON m.status = i.filing_status
        )
        SELECT j.* EXCLUDE (nta_name), coalesce(n.nta2020, l.nta2020) AS nta2020
        FROM jobs j
        LEFT JOIN nta n ON n.ntaname = j.nta_name
        LEFT JOIN lots l ON l.bbl = j.bbl
        WHERE j.stage IN ('filed', 'under_review', 'permitted')
          AND NOT j.legalization
          AND j.units <> 0
          AND j.job NOT IN (SELECT job_number FROM hdb WHERE job_number IS NOT NULL)
        """
    )
    return [r[0] for r in con.execute("SELECT DISTINCT status FROM recent WHERE unmapped").fetchall()]


def mark_stalled(con: duckdb.DuckDBPyConnection, cutoff: str) -> None:
    """§2 stalled jobs (D29) -> column hdb.stalled.

    A job that is filed, under review or permitted (status 1-3) and whose last Buildings Department
    action (DateLstUpd) is more than STALLED_YEARS before the Housing Database cutoff. Jobs with no
    last-action date are not stalled.
    """
    con.execute("ALTER TABLE hdb ADD COLUMN IF NOT EXISTS stalled BOOLEAN")
    con.execute(
        f"""UPDATE hdb SET stalled = coalesce(
                status_code BETWEEN 1 AND 3
                AND datelstupd < DATE '{cutoff}' - INTERVAL {STALLED_YEARS} YEAR, false)"""
    )


def _qh_far() -> str:
    """SQL: Quality Housing FAR blended by the share of the lot within 100 ft of a wide street."""
    cases = " ".join(
        f"WHEN round(residfar, 2) = {k} THEN wide_frac * {wide} + (1 - wide_frac) * {narrow}"
        for k, (narrow, wide) in QH_FAR.items()
    )
    return f"CASE {cases} ELSE residfar END"


def lot_metrics(con: duckdb.DuckDBPyConnection) -> None:
    """Per-lot capacity (§3) and underused-lot category (§4) -> table lot_metrics."""
    con.execute(
        f"""
        CREATE OR REPLACE TABLE lot_metrics AS
        WITH base AS (
            SELECT
                lots.*,
                regexp_matches(coalesce(ownername, ''), '^NYC\\s+HOUSING AUTHORITY') AS is_nycha,
                -- BldgArea unknown: 0 with buildings present, or AreaSource 0
                ((coalesce(bldgarea, 0) = 0 AND coalesce(numbldgs, 0) > 0)
                    OR coalesce(areasource, '') = '0') AS area_unknown,
                (coalesce(residfar, 0) > 0 AND coalesce(zonedist1, '') <> 'PARK') AS housing_allowed,
                -- §3 wide-street adjustment (D22): Quality Housing maximum by street, if higher
                coalesce({wide_street_eligible()}, false) AS wide_rule,
                coalesce(w.wide_frac, 0) AS wide_frac,
                (coalesce(landuse, '') IN ('07', '09')
                    OR coalesce(bldgclass, '') = 'Z8'
                    -- no land-use code and not housing: easements, misc (incl. park land), DRE
                    OR coalesce(bldgclass, '') IN ('Z7', 'Z9', 'Y5')
                    OR coalesce(plutomapid, '') <> '1') AS capacity_excluded_use
            FROM lots
            LEFT JOIN lot_wide w USING (bbl)
        ),
        far AS (
            SELECT
                *,
                CASE WHEN wide_rule THEN greatest(residfar, {_qh_far()}) ELSE residfar END AS std_far
            FROM base
        ),
        area AS (
            SELECT
                *,
                std_far * lotarea AS allowed_std_area,
                (CASE WHEN affresfar IS NULL OR affresfar = 0 OR affresfar < std_far
                      THEN std_far ELSE affresfar END) * lotarea AS allowed_aff_area,
                coalesce(bldgarea, 0) AS built_area,
                CASE WHEN std_far * lotarea > 0
                     THEN coalesce(bldgarea, 0) / (std_far * lotarea) END AS pct_built_std
            FROM far
        )
        SELECT
            *,
            (housing_allowed AND coalesce(lotarea, 0) > 0 AND NOT area_unknown
                AND NOT capacity_excluded_use AND NOT is_nycha) AS capacity_eligible,
            -- §3 split lots: housing allowed on only part of the lot
            (coalesce(residfar, 0) = 0 AND coalesce(affresfar, 0) > 0
                AND coalesce(zonedist1, '') <> 'PARK' AND coalesce(lotarea, 0) > 0
                AND NOT capacity_excluded_use AND NOT is_nycha) AS partly_residential,
            CASE
                WHEN NOT housing_allowed THEN NULL
                WHEN is_nycha OR coalesce(lottype, '') IN ('8', '9')
                     OR coalesce(lotarea, 0) < {MIN_UNDERUSED_LOT_AREA} THEN NULL
                WHEN bldgclass IN {_sql_list(VACANT)} THEN 'vacant'
                WHEN bldgclass IN {_sql_list(SURFACE_PARKING)} THEN 'surface_parking'
                WHEN bldgclass IN {_sql_list(GARAGE)} THEN 'parking_garage'
                WHEN bldgclass IN {_sql_list(WAREHOUSE)}
                     AND coalesce(numfloors, 0) <= 2
                     AND NOT area_unknown AND pct_built_std < {UNDERUSED_PCT_THRESHOLD}
                     THEN 'warehouse'
                WHEN bldgclass IN {_sql_list(LOWRISE_RETAIL_AUTO)}
                     AND NOT area_unknown AND pct_built_std < {UNDERUSED_PCT_THRESHOLD}
                     THEN 'lowrise_retail_auto'
            END AS underused_candidate,
            -- flags (shown, not excluded)
            landmark IS NOT NULL AS flag_landmark,
            histdist IS NOT NULL AS flag_histdist,
            ltdheight IS NOT NULL AS flag_ltdheight,
            coalesce(lower(splitzone), '') IN ('y', 'true') AS flag_splitzone,  -- Open Data: 'true'/'false'
            coalesce(areasource, '') = '5' AS flag_area_estimated,
            edesignum IS NOT NULL AS flag_edesig,
            coalesce(ownertype, '') = 'C' AS flag_city_owned,
            -- §3 room near transit: in the Greater Transit Zone
            coalesce(transitzone, '') IN {_sql_list(TRANSIT_ZONES)} AS in_transit_zone,
            -- §4 "would need a rezoning": vacant and parking lots where zoning allows no housing at all
            CASE
                WHEN housing_allowed OR coalesce(affresfar, 0) > 0
                     OR coalesce(zonedist1, '') IN ('', 'PARK', 'BPC') THEN NULL
                WHEN is_nycha OR coalesce(lottype, '') IN ('8', '9')
                     OR coalesce(lotarea, 0) < {MIN_UNDERUSED_LOT_AREA} THEN NULL
                WHEN bldgclass IN {_sql_list(VACANT)} THEN 'vacant'
                WHEN bldgclass IN {_sql_list(SURFACE_PARKING)} THEN 'surface_parking'
                WHEN bldgclass IN {_sql_list(GARAGE)} THEN 'parking_garage'
            END AS rezone_category
        FROM area
        """
    )
    # §4: drop underused candidates that already have an active new-building job.
    con.execute(
        """
        CREATE OR REPLACE TABLE lot_metrics AS
        SELECT
            m.*,
            (m.underused_candidate IS NOT NULL AND a.bbl IS NOT NULL) AS has_active_nb,
            CASE WHEN a.bbl IS NULL THEN m.underused_candidate END AS underused_category
        FROM lot_metrics m
        LEFT JOIN (
            SELECT bbl FROM hdb
            WHERE job_type = 'New Building' AND status_code BETWEEN 1 AND 4
            UNION
            SELECT bbl FROM recent
            WHERE type IN ('New Building', 'ALT-CO - New Building with Existing Elements to Remain')
        ) a USING (bbl)
        """
    )


def home_sizes(con: duckdb.DuckDBPyConnection) -> dict:
    """§3 homes estimate (D25): gross floor area per home in buildings with 10+ homes built since 2015.

    Returns {"citywide": {...}, "boroughs": {"1": {...}, ...}} where each entry has the number of
    buildings and the 25th/50th/75th percentiles of BldgArea / UnitsRes. A borough with fewer than
    HOME_SIZE_MIN_SAMPLE buildings gets the citywide figures (marked fallback).
    """
    sql = f"""
        WITH b AS (
            SELECT left(bbl, 1) AS boro, bldgarea / unitsres AS sf
            FROM lots
            WHERE yearbuilt >= {HOME_SIZE_SINCE} AND unitsres >= {HOME_SIZE_MIN_HOMES}
              AND bldgarea > 0 AND coalesce(areasource, '') NOT IN ('0', '5')
        )
        SELECT coalesce(boro, 'all') AS boro, count(*) AS buildings,
               round(quantile_cont(sf, 0.25)) AS low, round(quantile_cont(sf, 0.5)) AS mid,
               round(quantile_cont(sf, 0.75)) AS high
        FROM b GROUP BY ROLLUP (boro)
    """
    got = {r[0]: dict(buildings=r[1], low=r[2], mid=r[3], high=r[4]) for r in con.execute(sql).fetchall()}
    city = got.get("all") or dict(buildings=0, low=None, mid=None, high=None)
    out = {"since": HOME_SIZE_SINCE, "min_homes": HOME_SIZE_MIN_HOMES, "min_sample": HOME_SIZE_MIN_SAMPLE,
           "citywide": city, "boroughs": {}}
    for code, name in BOROUGHS.items():
        b = got.get(code)
        if b and b["buildings"] >= HOME_SIZE_MIN_SAMPLE:
            out["boroughs"][code] = {"name": name, "fallback": False, **b}
        else:
            out["boroughs"][code] = {"name": name, "fallback": True, **city,
                                     "own_buildings": (b or {}).get("buildings", 0)}
    return out


def nta_recent(con: duckdb.DuckDBPyConnection) -> None:
    con.execute(
        """
        CREATE OR REPLACE TABLE nta_recent AS
        SELECT nta2020, stage, sum(units) AS net, count(*) AS jobs
        FROM recent WHERE nta2020 IS NOT NULL GROUP BY ALL
        """
    )


def nta_capacity(con: duckdb.DuckDBPyConnection) -> None:
    """§3 neighborhood capacity, floor-area-weighted -> table nta_capacity."""
    con.execute(
        """
        CREATE OR REPLACE TABLE nta_capacity AS
        SELECT
            nta2020,
            count(*) FILTER (WHERE capacity_eligible) AS eligible_lots,
            sum(built_area) FILTER (WHERE capacity_eligible) AS built_area,
            -- D26: built floor area counted up to each lot's (or combined site's) limit
            sum(counted_built) FILTER (WHERE capacity_eligible) AS counted_built_area,
            sum(allowed_std_area) FILTER (WHERE capacity_eligible) AS allowed_std_area,
            sum(allowed_aff_area) FILTER (WHERE capacity_eligible) AS allowed_aff_area,
            -- D25/D26: unbuilt allowed floor area (over-built lots add 0)
            sum(allowed_std_area - counted_built) FILTER (WHERE capacity_eligible) AS room_area,
            -- §3 room near transit: the part of room_area on lots in the Greater Transit Zone
            coalesce(sum(allowed_std_area - counted_built)
                FILTER (WHERE capacity_eligible AND in_transit_zone), 0) AS room_transit,
            sum(counted_built) FILTER (WHERE capacity_eligible)
                / nullif(sum(allowed_std_area) FILTER (WHERE capacity_eligible), 0) AS pct_built_std,
            sum(counted_built_aff) FILTER (WHERE capacity_eligible)
                / nullif(sum(allowed_aff_area) FILTER (WHERE capacity_eligible), 0) AS pct_built_aff,
            sum(allowed_aff_area) FILTER (WHERE capacity_eligible)
                / nullif(sum(allowed_std_area) FILTER (WHERE capacity_eligible), 0) - 1 AS extra_aff_pct,
            count(*) FILTER (WHERE partly_residential) AS partly_residential_lots,
            count(*) FILTER (WHERE capacity_eligible AND flag_landmark) AS flag_landmark,
            count(*) FILTER (WHERE capacity_eligible AND flag_histdist) AS flag_histdist,
            count(*) FILTER (WHERE capacity_eligible AND flag_ltdheight) AS flag_ltdheight,
            count(*) FILTER (WHERE capacity_eligible AND flag_splitzone) AS flag_splitzone,
            count(*) FILTER (WHERE capacity_eligible AND flag_area_estimated) AS flag_area_estimated
        FROM lot_metrics
        WHERE nta2020 IS NOT NULL
        GROUP BY nta2020
        """
    )


def nta_zone_mix(con: duckdb.DuckDBPyConnection) -> None:
    """§3 most common zoning: counted lots per zoning district -> table nta_zone_mix.

    One row per neighborhood and district (ZoneDist1) with the number of counted lots
    (capacity_eligible) and the residential floor area ratio the district allows (ResidFAR).
    """
    con.execute(
        """
        CREATE OR REPLACE TABLE nta_zone_mix AS
        SELECT nta2020, zonedist1 AS zone, max(residfar) AS far, count(*) AS lots
        FROM lot_metrics
        WHERE capacity_eligible AND nta2020 IS NOT NULL
        GROUP BY 1, 2
        """
    )


# §3 "what if every lot were zoned…": one residential floor area ratio per district level.
# R1–R10: PLUTO's ResidFAR for the plain district of that number (R1-2, R2, R3-2, R4, R5, R6, R7-1, R8,
# R9, R10; test_sanity checks them against the release). R11 and R12 were created by City of Yes for
# Housing Opportunity (Dec 2024) and aren't on any lot in PLUTO yet; 15 and 18 are City Planning's
# published maximums, which come with a required share of affordable homes.
WHATIF_FAR = {1: 0.75, 2: 0.75, 3: 0.75, 4: 1.0, 5: 1.5, 6: 2.43, 7: 3.44, 8: 6.02, 9: 7.52, 10: 10.0, 11: 15.0, 12: 18.0}
WHATIF_BASE = {1: "R1-2", 2: "R2", 3: "R3-2", 4: "R4", 5: "R5", 6: "R6", 7: "R7-1", 8: "R8", 9: "R9", 10: "R10"}


def nta_whatif(con: duckdb.DuckDBPyConnection) -> None:
    """§3 what-if rezoning -> table nta_whatif (one row per neighborhood and level).

    For each level, every lot is given the larger of what it is allowed today and level FAR x lot
    area, so a level at or below a lot's current zoning changes nothing on that lot (never less
    room than today). On a lot the level raises, room = the larger of (level FAR x lot area - floor
    area already counted as built there) and its room today. Two sets: the underused lots (§4) and all counted lots (capacity_eligible).
    *_raised counts the lots the level actually allows more on.
    """
    levels = ", ".join(f"({k}, {v})" for k, v in WHATIF_FAR.items())
    con.execute(
        f"""
        CREATE OR REPLACE TABLE nta_whatif AS
        WITH levels(level, far) AS (VALUES {levels}),
        l AS (
            SELECT nta2020, lotarea, built_area, allowed_std_area,
                   underused_category IS NOT NULL AS under,
                   capacity_eligible AS counted,
                   -- room today, as each section already states it (§4 underused; §3 all counted lots)
                   greatest(allowed_std_area - built_area, 0) AS under_now,
                   allowed_std_area - counted_built AS all_now
            FROM lot_metrics
            WHERE nta2020 IS NOT NULL AND (underused_category IS NOT NULL OR capacity_eligible)
        )
        SELECT
            nta2020, level, far,
            count(*) FILTER (WHERE under) AS under_lots,
            count(*) FILTER (WHERE under AND far * lotarea > allowed_std_area + 0.5) AS under_raised,
            coalesce(sum(CASE WHEN far * lotarea > allowed_std_area + 0.5
                              THEN greatest(far * lotarea - greatest(built_area, allowed_std_area - under_now), under_now)
                              ELSE under_now END) FILTER (WHERE under), 0) AS under_room,
            count(*) FILTER (WHERE counted) AS all_lots,
            count(*) FILTER (WHERE counted AND far * lotarea > allowed_std_area + 0.5) AS all_raised,
            coalesce(sum(CASE WHEN far * lotarea > allowed_std_area + 0.5
                              THEN greatest(far * lotarea - greatest(built_area, allowed_std_area - all_now), all_now)
                              ELSE all_now END) FILTER (WHERE counted), 0) AS all_room
        FROM l CROSS JOIN levels
        GROUP BY nta2020, level, far
        """
    )


def nta_underused(con: duckdb.DuckDBPyConnection) -> None:
    """§4 neighborhood underused-lot summary -> table nta_underused."""
    con.execute(
        """
        CREATE OR REPLACE TABLE nta_underused AS
        SELECT
            nta2020,
            underused_category AS category,
            count(*) AS lots,
            sum(lotarea) / 43560.0 AS acres,
            sum(greatest(allowed_std_area - built_area, 0)) AS unused_area,
            -- city-owned (OwnerType C) lots among them
            count(*) FILTER (WHERE flag_city_owned) AS city_lots,
            coalesce(sum(lotarea) FILTER (WHERE flag_city_owned), 0) / 43560.0 AS city_acres,
            coalesce(sum(greatest(allowed_std_area - built_area, 0)) FILTER (WHERE flag_city_owned), 0) AS city_unused_area
        FROM lot_metrics
        WHERE underused_category IS NOT NULL AND nta2020 IS NOT NULL
        GROUP BY ALL
        """
    )


def nta_rezone(con: duckdb.DuckDBPyConnection) -> None:
    """§4 "would need a rezoning": vacant and parking lots where housing isn't allowed -> table nta_rezone."""
    con.execute(
        """
        CREATE OR REPLACE TABLE nta_rezone AS
        SELECT nta2020, rezone_category AS category, count(*) AS lots, sum(lotarea) / 43560.0 AS acres
        FROM lot_metrics
        WHERE rezone_category IS NOT NULL AND nta2020 IS NOT NULL
        GROUP BY ALL
        """
    )


def built_by_year(con: duckdb.DuckDBPyConnection) -> None:
    """§1 net Class A units completed per year, split by job type -> table nta_built."""
    con.execute(
        """
        CREATE OR REPLACE TABLE nta_built AS
        SELECT
            nta2020,
            compltyear AS year,
            sum(classanet) FILTER (WHERE job_type = 'New Building') AS new_building,
            sum(classanet) FILTER (WHERE job_type = 'Alteration') AS alteration,
            sum(classanet) FILTER (WHERE job_type = 'Demolition') AS demolition,
            sum(classanet) AS net
        FROM hdb
        WHERE status_code = 5 AND compltyear >= 2010
        GROUP BY ALL
        """
    )


def permits_by_year(con: duckdb.DuckDBPyConnection) -> None:
    """§2 net Class A units permitted per year (PermitYear, any non-withdrawn status)."""
    con.execute(
        """
        CREATE OR REPLACE TABLE nta_permits AS
        SELECT nta2020, permityear AS year, sum(classanet) AS net, count(*) AS jobs
        FROM hdb
        WHERE status_code IN (3, 4, 5) AND permityear >= 2010
        GROUP BY ALL
        """
    )


def pipeline(con: duckdb.DuckDBPyConnection) -> None:
    """§2 pipeline totals by stage -> table nta_pipeline (statuses 1-4 only).

    net/jobs leave out stalled jobs (D29); those are in stalled_net/stalled_jobs.
    """
    con.execute(
        """
        CREATE OR REPLACE TABLE nta_pipeline AS
        SELECT nta2020, status_code,
               coalesce(sum(classanet) FILTER (WHERE NOT stalled), 0) AS net,
               count(*) FILTER (WHERE NOT stalled) AS jobs,
               coalesce(sum(classanet) FILTER (WHERE stalled), 0) AS stalled_net,
               count(*) FILTER (WHERE stalled) AS stalled_jobs
        FROM hdb
        WHERE status_code BETWEEN 1 AND 4
        GROUP BY ALL
        """
    )


def run_all(con: duckdb.DuckDBPyConnection, cutoff: str) -> list[str]:
    mark_stalled(con, cutoff)
    unmapped = recent_filings(con, cutoff)
    nta_recent(con)
    lot_metrics(con)
    combined_sites(con)  # D24: may clear underused_category, so before nta_underused
    nta_capacity(con)
    nta_zone_mix(con)
    nta_underused(con)
    nta_whatif(con)  # after combined_sites: it uses the final underused list
    nta_rezone(con)
    built_by_year(con)
    permits_by_year(con)
    pipeline(con)
    return unmapped
