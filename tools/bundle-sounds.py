"""Extract selected CC0 FoleySet clips, without downloading anything at app runtime."""
import hashlib,json,pathlib,sys,wave,zipfile,shutil
from array import array
from math import isfinite
src=pathlib.Path(sys.argv[1]); dest=pathlib.Path(sys.argv[2]); dest.mkdir(parents=True,exist_ok=True)
selection=json.loads(pathlib.Path("tools/foley-selection.json").read_text(encoding="utf8"))
out=[]
with zipfile.ZipFile(src) as z:
    entries={pathlib.PurePosixPath(n).name:n for n in z.namelist() if "/audio/" in n and n.endswith(".wav")}
    for item in selection:
        member=entries.get(item["file"])
        if not member: raise ValueError("Missing dataset file: "+item["file"])
        if z.getinfo(member).file_size>32*1024*1024: raise ValueError("Unexpected clip size")
        import io
        with wave.open(io.BytesIO(z.read(member)),"rb") as w:
            rate,ch,width,n=w.getframerate(),w.getnchannels(),w.getsampwidth(),w.getnframes()
            if width!=2 or ch!=1 or rate<16000 or rate>96000 or n<rate*.03 or n>rate*90: raise ValueError("Unexpected clip format")
            pcm=array("h",w.readframes(n))
        if sys.byteorder!="little": pcm.byteswap()
        peak=max((abs(x) for x in pcm),default=0)
        if peak==0: continue
        # Gentle cap only, no loudness normalization or invented detail.
        gain=min(1,8191/peak)
        fade=min(int(rate*.008),len(pcm)//4)
        for i,v in enumerate(pcm):
            env=min(1,i/max(1,fade),(len(pcm)-1-i)/max(1,fade))
            pcm[i]=round(v*gain*env)
        if sys.byteorder!="little": pcm.byteswap()
        name=item["id"]+".wav"
        with wave.open(str(dest/name),"wb") as w:
            w.setparams((1,2,rate,0,"NONE","not compressed"));w.writeframes(pcm.tobytes())
        out.append({**item,"file":name,"duration":n/rate,"loop":False,"origin":"Grabación real · FoleySet CC0","sha256":hashlib.sha256((dest/name).read_bytes()).hexdigest()})
(dest/"manifest.json").write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding="utf8")
(dest/"NOTICE.txt").write_text("FoleySet, Wang and Lerch (2026), https://zenodo.org/records/20735877 . CC0 1.0. Original Freesound source per manifest. Selection metadata from https://github.com/stephenbrade/foleyset-oneshot-examples/tree/ebe1646db77362ca30c20a78cbc5c6f7b36fb9f9 . Clips selected by category, attenuated and faded; not individually auditioned. https://creativecommons.org/publicdomain/zero/1.0/ .",encoding="utf8")
if len(out)<len(selection)*.95: raise ValueError("Too many silent clips")
print("Bundled",len(out),"recorded clips")
