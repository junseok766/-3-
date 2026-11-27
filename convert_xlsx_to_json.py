#!/usr/bin/env python3
"""Convert the four 2023 BOK input-output workbooks to the static JSON format."""
import json, math, os
from pathlib import Path
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "source_data"
OUT = ROOT / "data" / "io"
LEVELS = [
    ("basic", "기본부문", "(표)(2023연장)투입산출표_생산자가격_기본부문.xlsx"),
    ("small", "통합소분류", "(표)(2023연장)투입산출표_생산자가격_통합소분류.xlsx"),
    ("medium", "통합중분류", "(표)(2023연장)투입산출표_생산자가격_통합중분류.xlsx"),
    ("large", "통합대분류", "(표)(2023연장)투입산출표_생산자가격_통합대분류.xlsx"),
]
def clean(v):
    if v is None: return None
    if isinstance(v, float) and (math.isnan(v) or math.isinf(v)): return None
    return str(v).strip() if not isinstance(v, (int, float)) else v

manifest={"source":"한국은행, 2023년 산업연관표(연장표), 생산자가격 투입산출표","year":2023,"levels":[]}
for key, label, filename in LEVELS:
    wb=load_workbook(SOURCE/filename, read_only=True, data_only=True)
    folder=OUT/key
    folder.mkdir(parents=True, exist_ok=True)
    sheets=[]
    for idx, sheet_name in enumerate(wb.sheetnames):
        ws=wb[sheet_name]
        it=ws.iter_rows(values_only=True)
        head=list(next(it) for _ in range(6))
        codes=head[4] if len(head)>4 else ()
        names=head[5] if len(head)>5 else ()
        cols=[]
        for j in range(2,len(codes)):
            code=clean(codes[j] if j<len(codes) else None)
            name=clean(names[j] if j<len(names) else None)
            if code is None and name is None: break
            cols.append({"code":code,"name":name or code})
        rows=[]; values=[]
        for row in it:
            code=clean(row[0] if len(row)>0 else None)
            name=clean(row[1] if len(row)>1 else None)
            if code is None and name is None: continue
            rows.append({"code":code,"name":name or code})
            values.append([clean(row[j+2] if j+2<len(row) else None) for j in range(len(cols))])
        title=clean(head[0][0] if head and head[0] else None) or sheet_name
        unit=clean(head[3][0] if len(head)>3 and head[3] else None) or ("계수(배)" if "계수" in sheet_name else "원자료 단위 확인 필요")
        file=f"s{idx:02d}.json"
        with (folder/file).open("w",encoding="utf-8") as fp:
            json.dump({"sheet":sheet_name,"title":title,"unit":unit,"rows":rows,"columns":cols,"values":values},fp,ensure_ascii=False,separators=(",",":"))
        sheets.append({"id":file[:-5],"name":sheet_name,"title":title,"unit":unit,"rows":len(rows),"columns":len(cols),"file":f"{key}/{file}"})
    wb.close()
    manifest["levels"].append({"id":key,"name":label,"sheets":sheets})
OUT.mkdir(parents=True,exist_ok=True)
with (OUT/"manifest.json").open("w",encoding="utf-8") as fp:
    json.dump(manifest,fp,ensure_ascii=False,indent=2)
print("변환 완료:", OUT)
