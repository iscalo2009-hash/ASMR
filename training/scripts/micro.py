"""Micro fine-tuning of the pretrained DF3 mask decoder; invoke from workspace root."""
import argparse, csv, hashlib, json, math, random, time
from pathlib import Path
import numpy as np
import soundfile as sf
import torch
from scipy.signal import resample_poly, lfilter
from df.enhance import init_df, df_features, enhance
from libdf import DF

p = argparse.ArgumentParser()
for name in ("base","data","out"): p.add_argument("--"+name,type=Path,required=True)
args = p.parse_args()
args.out.mkdir(parents=True,exist_ok=True)
guard = args.out / "training-started"
torch.manual_seed(408)
torch.set_num_threads(2)
model, state, _ = init_df(str(args.base),log_file=None)
assert torch.cuda.is_available() and next(model.parameters()).is_cuda
model.eval()
# Complex filtering needs FP32 coefficients under BF16 autocast.
model.df_out_transform.register_forward_hook(lambda module, inputs, output: output.float())
for name,param in model.named_parameters():
    param.requires_grad_(name.startswith("erb_dec.conv0_out."))
params = [p for p in model.parameters() if p.requires_grad]
opt = torch.optim.AdamW(params,lr=0.0001)
sr = 48000
def new_state():
    return DF(sr=sr,fft_size=960,hop_size=480,nb_bands=32,min_nb_erb_freqs=2)
audio = {}
sets = {"train":[],"validation":[],"test":[]}
for folder in ("fsd","lemon"):
    root = args.data / folder
    for row in json.loads((root/"manifest.json").read_text()):
        f = root/row["file"]
        assert hashlib.sha256(f.read_bytes()).hexdigest()==row["sha256"]
        samples,rate = sf.read(f,dtype="float32",always_2d=True)
        x = samples[:,0]
        g = math.gcd(sr,rate)
        x = resample_poly(x,sr//g,rate//g).astype("float32")
        if np.max(np.abs(x)) < 1e-5: continue
        audio[f.name] = x
        sets[row["split"]].append((f.name,row["role"]))
assert all(sets.values())
def pair(key,rng,kind):
    source = audio[key]
    n = 48000
    start = int(rng.integers(max(1,len(source)-n+1)))
    clean = np.zeros(n,np.float32)
    part = source[start:start+n]
    clean[:len(part)] = part
    clean *= rng.uniform(.015,.075) / max(.001,np.sqrt(np.mean(clean**2)))
    clean /= max(1,np.max(np.abs(clean))/.85)
    noisy = clean.copy()
    if kind!="identity":
        noise = rng.normal(size=n)
        noise = lfilter([1],[1,-rng.uniform(.1,.98)],noise)
        noise += rng.uniform(0,1)*np.sin(2*np.pi*rng.choice([50,60])*np.arange(n)/sr)
        noisy += noise * (np.sqrt(np.mean(clean**2))+1e-5)/np.std(noise)*10**(-rng.uniform(4,20)/20)
        if kind=="room":
            for delay in rng.integers(200,3200,size=4):
                noisy[delay:] += clean[:-delay]*rng.uniform(.04,.16)
    return torch.from_numpy(clean[None]),torch.from_numpy(noisy[None])
def features(x):
    return df_features(x,new_state(),model.nb_df,device="cuda")
def train_step(key,rng):
    clean,noisy=pair(key,rng,rng.choice(["identity","noise","room","noise"]))
    target=features(clean)[0]
    inputs=features(noisy)
    opt.zero_grad(set_to_none=True)
    with torch.autocast("cuda",dtype=torch.bfloat16):
        pred=model(*inputs)[0]
    pred=pred.float()
    def mag(x): return x.square().sum(-1).clamp_min(1e-12).sqrt()
    a,b=mag(pred),mag(target)
    loss=(a.pow(.4)-b.pow(.4)).abs().mean()+.1*(pred-target).abs().mean()/(target.abs().mean()+1e-5)
    loss.backward()
    norm=torch.nn.utils.clip_grad_norm_(params,1,error_if_nonfinite=True)
    opt.step()
    return loss.item(),norm.item()
def metrics(ref,y):
    r=ref.numpy().flatten().astype("float64")
    x=y.numpy().flatten().astype("float64")
    projection=r*np.dot(x,r)/(np.dot(r,r)+1e-12)
    sdr=10*np.log10((projection@projection+1e-12)/(np.sum((x-projection)**2)+1e-12))
    a=np.sqrt(np.mean(r.reshape(-1,480)**2,axis=1))
    b=np.sqrt(np.mean(x.reshape(-1,480)**2,axis=1))
    active=a>max(a.max()*.025,1e-5)
    env=np.mean(np.abs(20*np.log10((b[active]+1e-5)/(a[active]+1e-5)))) if active.any() else 0
    return float(sdr),float(env)
def evaluate(split,label):
    rng=np.random.default_rng(247 if split=="test" else 611)
    rows=[]
    for key,role in sets[split]:
        for kind in ("identity","noise","room"):
            clean,noisy=pair(key,rng,kind)
            if clean.square().mean()<1e-8: continue
            y=enhance(model,new_state(),noisy,atten_lim_db=12)
            sdr,env=metrics(clean,y)
            rows.append(dict(file=key,role=role,kind=kind,sisdr=sdr,envelope_db=env))
            if split=="test" and len(rows)==2:
                for name,a in [("original",clean),("entrada",noisy),(label,y)]:
                    sf.write(args.out/(name+".wav"),a.flatten().numpy(),sr,subtype="FLOAT")
    (args.out/f"{label}-{split}.json").write_text(json.dumps(rows,indent=2))
    return {k:float(np.mean([r[metric] for r in rows if r["kind"]==k])) for k,metric in [("identity","envelope_db"),("noise","sisdr"),("room","sisdr")]}
baseline=evaluate("validation","base")
testbase=evaluate("test","base")
rng=np.random.default_rng(833)
# Refuse accidental duplicate runs. Timer includes data prep within the loop and CUDA synchronization.
with guard.open("x") as f: f.write(str(time.time()))
start=time.monotonic()
history=[]
initial=[p.detach().clone() for p in params]
for step in range(1,601):
    if time.monotonic()-start>820: break
    key=sets["train"][rng.integers(len(sets["train"]))][0]
    loss,norm=train_step(key,rng)
    torch.cuda.synchronize()
    history.append(dict(step=step,seconds=time.monotonic()-start,loss=loss,grad_norm=norm))
    if step%100==0: print(step,history[-1],flush=True)
elapsed=time.monotonic()-start
assert elapsed<900 and any(not torch.equal(a,b) for a,b in zip(initial,params))
ckpt=args.out/"micro.ckpt"
torch.save(model.state_dict(),ckpt)
model.load_state_dict(torch.load(ckpt,weights_only=True))
val=evaluate("validation","micro")
test=evaluate("test","micro")
# Conservative gate set before looking at results, in dB.
def passes(ref,candidate):
    return (candidate["noise"]>=ref["noise"]+.2 and candidate["room"]>=ref["room"] and candidate["identity"]<=ref["identity"]+.1)
selected="micro" if passes(baseline,val) and passes(testbase,test) else "base"
report=dict(selected=selected,gpu=torch.cuda.get_device_name(),torch=torch.__version__,steps=len(history),training_seconds=elapsed,peak_vram_mib=torch.cuda.max_memory_allocated()/2**20,trainable=sum(p.numel() for p in params),parameters=sum(p.numel() for p in model.parameters()),baseline=baseline,candidate=val,test_baseline=testbase,test_candidate=test,checkpoint_sha256=hashlib.sha256(ckpt.read_bytes()).hexdigest())
(args.out/"results.json").write_text(json.dumps(report,indent=2))
with (args.out/"curve.csv").open("w",newline="") as f:
    writer=csv.DictWriter(f,fieldnames=history[0]);writer.writeheader();writer.writerows(history)
print(json.dumps(report),flush=True)

