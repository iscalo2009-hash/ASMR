"""Select isolated FSD50K whisper and texture clips by source, using original licenses."""
import csv, hashlib, io, json, random, sys, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import soundfile as sf

root = Path(sys.argv[1])
out = root / "fsd"
out.mkdir(parents=True,exist_ok=True)
def table(name, digest, member):
    path = root / name
    if not path.exists():
        urllib.request.urlretrieve("https://zenodo.org/records/4060432/files/" + name, path)
    assert hashlib.md5(path.read_bytes()).hexdigest() == digest
    return zipfile.ZipFile(path).read("FSD50K." + member)

meta = json.loads(table("FSD50K.metadata.zip","b9ea0c829a411c1d42adb9da539ed237","metadata/dev_clips_info_FSD50K.json"))
truth = table("FSD50K.ground_truth.zip","ca27382c195e37d2269c4c866dd73485","ground_truth/dev.csv")
rows = []
rng = random.Random(480)
items = list(csv.DictReader(io.StringIO(truth.decode())))
rng.shuffle(items)
counts = {}
for item in items:
    ident = item["fname"]
    info = meta[ident]
    labels = set(item["labels"].split(","))
    tags = (info["title"] + " " + " ".join(info["tags"])).lower()
    if not any(k in info["license"] for k in ("/publicdomain/zero/", "/licenses/by/")):
        continue
    if any(k in tags for k in ("espeak","synth","horror","processed","reverb","loop","movie","song","music","robot","remix","pitch-shift","layered")):
        continue
    role = next((k for k in ("Whispering","Breathing","Sigh","Crumpling_and_crinkling","Trickle_and_dribble") if k in labels), None)
    if not role or (role == "Whispering" and "whisper" not in tags):
        continue
    author = info["uploader"]
    if counts.get((role,author),0) >= 6 or counts.get(role,0) >= (60 if role=="Whispering" else 10):
        continue
    counts[role] = counts.get(role,0)+1
    counts[role,author] = counts.get((role,author),0)+1
    url = "https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/ccf1acaff12f3f4a4c10052dddafbb6d22152c9b/clips/dev/"+ident+".wav"
    rows.append(dict(file=ident+".wav", role=role, group=author, license=info["license"], title=info["title"], source="https://freesound.org/s/"+ident+"/", url=url))
def fetch(row):
    p = out / row["file"]
    for attempt in range(3):
        try:
            if not p.exists():
                urllib.request.urlretrieve(row["url"],p.with_suffix(".part"))
                p.with_suffix(".part").replace(p)
            f = sf.info(p)
            row.update(seconds=f.duration,rate=f.samplerate,sha256=hashlib.sha256(p.read_bytes()).hexdigest())
            return row
        except OSError:
            if attempt == 2: raise
rows = list(ThreadPoolExecutor(4).map(fetch,rows))
# All recordings from an uploader stay together, including non-vocal textures.
groups = sorted({r["group"] for r in rows if r["role"]=="Whispering"})
assert len(groups)>=4
validation = set(groups[::4])
for row in rows:
    row["split"] = "validation" if row["group"] in validation else "train"
(out/"manifest.json").write_text(json.dumps(rows,indent=2),encoding="utf8")
print({k:v for k,v in counts.items() if isinstance(k,str)},len(groups),"whisper uploaders")
