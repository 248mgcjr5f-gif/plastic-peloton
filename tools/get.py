import json,sys,os,subprocess
from concurrent.futures import ThreadPoolExecutor
tex="wood_floor laminate_floor_02 herringbone_parquet curly_teddy_natural wool_boucle dirty_carpet plywood white_maple_veneer oak_veneer_01 wood_table_001 denim_fabric knitted_fleece book_pattern gingham_check hessian_230 plank_flooring_02".split()
mod="rubber_duck_toy book_encyclopedia_set_01 decorative_book_set_01 desk_lamp_arm_01 alarm_clock_01 baseball_01 gamepad stationery_supplies vintage_flashlight dartboard Ukulele_01 painted_wooden_nightstand modern_wooden_cabinet throw_pillows_01 cardboard_box_01 food_apple_01 dirty_football chess_set binder_notebook boombox small_plastic_torch wooden_bookshelf_worn garden_gloves_01 rubber_boots office_notepads vintage_day_bed SchoolDesk_01 old_bed_frame potted_plant_04".split()
hdr="childrens_hospital lythwood_room hotel_room small_empty_room_1 white_home_studio".split()
def curl(u,o=None):
    if o:
        os.makedirs(os.path.dirname(o),exist_ok=True)
        return subprocess.run(["curl","-sfL",u,"-o",o]).returncode
    return subprocess.run(["curl","-sfL",u],capture_output=True).stdout
jobs=[]
def info(a): return a,json.loads(curl("https://api.polyhaven.com/files/"+a))
with ThreadPoolExecutor(8) as ex:
    I=dict(ex.map(info,tex+mod+hdr))
    for t in tex:
        for k in ("Diffuse","nor_gl","arm","Rough"):
            if k in I[t] and not(k=="Rough" and "arm" in I[t]): jobs.append((I[t][k]["1k"]["jpg"]["url"],f"tex/{t}_{k}.jpg"))
    for m in mod:
        if "gltf" not in I[m]: print("nogltf",m,list(I[m])); continue
        g=I[m]["gltf"]["1k"]["gltf"]; jobs.append((g["url"],f"mod/{m}/{m}.gltf"))
        for p,v in g["include"].items(): jobs.append((v["url"],f"mod/{m}/{p}"))
    for h in hdr: jobs.append((I[h]["hdri"]["1k"]["hdr"]["url"],f"hdr/{h}.hdr"))
    r=list(ex.map(lambda j:(curl(*j),j),jobs))
print([x for x in r if x[0]]); print(len(jobs))
