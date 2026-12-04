"""Convert measured KEMAR SOFA to HRF1. Requires numpy and h5py."""
import argparse,json,struct,hashlib
from pathlib import Path
import numpy as np
import h5py
EXPECTED='8e286f7f2ffa67973bb0eb2e37c158e2'
def attr(obj,key):
    x=obj.attrs.get(key,'')
    return x.decode() if isinstance(x,bytes) else str(x)
def convert(src,out):
    with h5py.File(src,'r') as f:
        pos=f['SourcePosition']
        if attr(pos,'Type').lower()!='spherical' or not any(u in attr(pos,'Units').lower() for u in ('metre','meter')) or 'degree' not in attr(pos,'Units').lower(): raise ValueError('Expected spherical degrees/metres')
        p=np.asarray(pos[:],dtype=float)
        ir=f['Data.IR'];rate=float(np.asarray(f['Data.SamplingRate'][:]).reshape(-1)[0])
        if p.ndim!=2 or p.shape[1]!=3 or ir.ndim!=3 or ir.shape[:2]!=(len(p),2) or not 16<=ir.shape[2]<=4000: raise ValueError('Unexpected SOFA shape')
        if not 16000<=rate<=192000 or rate!=int(rate): raise ValueError('Unexpected rate')
        delay=np.asarray(f['Data.Delay'][:],dtype=float)
        if delay.size==2: delay=np.broadcast_to(delay.reshape(1,2),(len(p),2))
        elif delay.shape!=(len(p),2): raise ValueError('Unexpected delay shape')
        units=attr(f['Data.Delay'],'Units').lower()
        if 'second' in units: delay=delay*rate
        elif units and 'sample' not in units: raise ValueError('Unknown delay units '+units)
        if not np.isfinite(delay).all(): raise ValueError('Invalid delay')
        delay=delay-min(0,float(delay.min()))
        if delay.max()>512: raise ValueError('Unexpected delay')
        a,e,d=p.T
        if not np.isfinite(p).all() or not (0.05<=d.min()<=d.max()<=10): raise ValueError('Invalid positions')
        if len(p)!=83448: raise ValueError('Expected full KEMAR 83448 positions')
        taps=int(ir.shape[2]+np.ceil(delay.max())+2)
        if taps>4096: raise ValueError('IR too long')
        peak=0.
        for start in range(0,len(p),512):
            data=np.asarray(ir[start:start+512,:,:],dtype=np.float32)
            if not np.isfinite(data).all(): raise ValueError('Invalid IR')
            peak=max(peak,float(np.abs(data).sum(axis=2).max()))
        gain=min(1.,.8/max(1e-9,peak))
        meta=dict(rate=int(rate),taps=taps,count=len(p),source='Yuqing Li (2023), KEMAR measured near-field HRTF',doi='10.5281/zenodo.7626148',license='CC BY 4.0',modified='All positions; fractional delays embedded; uniform gain',minRadius=float(d.min()),maxRadius=float(d.max()),globalGain=gain)
        h=json.dumps(meta).encode()
        h+=b' '*((-len(h))%4)
        with open(out,'wb') as g:
            g.write(b'HRF1'+struct.pack('<I',len(h))+h)
            for start in range(0,len(p),512):
                data=np.asarray(ir[start:start+512,:,:],dtype=np.float32)
                for j,k in enumerate(range(start,min(start+512,len(p)))):
                    az,el,r=np.deg2rad(p[k,0]),np.deg2rad(p[k,1]),p[k,2]
                    xyz=[-r*np.cos(el)*np.sin(az),r*np.sin(el),-r*np.cos(el)*np.cos(az)]
                    g.write(np.asarray(xyz,dtype='<f4').tobytes())
                    for ear in range(2):
                        v=np.zeros(taps,dtype=np.float32);dt=float(delay[k,ear]);n=int(dt);frac=dt-n;x=data[j,ear]*gain
                        v[n:n+len(x)]+=x*(1-frac);v[n+1:n+1+len(x)]+=x*frac
                        g.write(v.astype('<f4').tobytes())
        print(json.dumps(meta,indent=2))
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('sofa');ap.add_argument('output');ap.add_argument('--verify-kemar',action='store_true');args=ap.parse_args()
    if args.verify_kemar:
        with open(args.sofa,'rb') as f: digest=hashlib.file_digest(f,'md5').hexdigest()
        if digest!=EXPECTED: raise SystemExit('SOFA checksum mismatch')
    convert(Path(args.sofa),Path(args.output))
