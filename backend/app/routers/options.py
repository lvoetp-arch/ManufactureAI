from fastapi import APIRouter, HTTPException
from app.core.database import supabase

router = APIRouter(prefix="/api/options", tags=["Options"])

FINISH_COMPAT_MAP = {
    1:  [201, 202, 203, 207, 209, 213],
    2:  [201, 202, 203, 207, 209, 213],
    3:  [201, 204, 205, 209, 210, 213],
    4:  [201, 204, 205, 209, 210, 213],
    5:  [201, 206, 207, 208, 209, 210],
    6:  [201, 206, 207, 208, 209, 210],
    7:  [201, 203, 207, 209, 210],
    8:  [201, 203, 207, 209, 210],
    9:  [201, 209, 210],
    10: [201, 209, 210, 211],
    11: [201, 209, 210, 212],
}

@router.get("")
async def get_options(material_id: int = None):
    mat_result = supabase.table("materials").select("id, name").order("id").execute()
    all_materials = mat_result.data or []

    if material_id is None:
        return {"materials": all_materials}

    mat_check = supabase.table("materials").select("id").eq("id", material_id).execute()
    if not mat_check.data:
        raise HTTPException(status_code=404, detail="材質 ID 不存在")

    cap_result = (
        supabase.table("process_capability")
        .select("process_id")
        .eq("material_id", material_id)
        .execute()
    )
    compat_process_ids = [row["process_id"] for row in (cap_result.data or [])]

    processes = []
    if compat_process_ids:
        proc_result = (
            supabase.table("processes")
            .select("id, name, type")
            .in_("id", compat_process_ids)
            .order("id")
            .execute()
        )
        processes = proc_result.data or []

    compat_finish_ids = FINISH_COMPAT_MAP.get(material_id, [201])
    fin_result = (
        supabase.table("finishes")
        .select("id, name, unit_cost, min_charge")
        .in_("id", compat_finish_ids)
        .order("id")
        .execute()
    )
    finishes = fin_result.data or []

    return {
        "materials": all_materials,
        "processes": processes,
        "finishes": finishes,
    }
