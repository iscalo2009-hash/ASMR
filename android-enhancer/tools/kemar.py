"""Build compact measured KEMAR bank from the same source as desktop Creator."""
import hashlib,sys,struct,pathlib
import numpy as np
import h5py
from scipy.signal import resample_poly
from math import gcd
src,dst=map(pathlib.Path,sys.argv[1:3])
with src.open('rb') as f:
    assert hashlib.file_digest(f,'md5').hexdigest()=='8e286f7f2ffa67973bb0eb2e37c158e2'
with h5py.File(src,'r') as f:
    pos=np.asarray(f['SourcePosition'][:],float)
    ir=f['Data.IR']
    rate=int(np.asarray(f['Data.SamplingRate'][:]).reshape(-1)[0])
    delay=np.asarray(f['Data.Delay'][:],float)
    if delay.size==2: delay=np.broadcast_to(delay.reshape(1,2),(len(pos),2))
    units=f['Data.Delay'].attrs.get('Units','')
    if isinstance(units,bytes): units=units.decode()
    if 'second' in units.lower(): delay=delay*rate
    delay=delay-min(0,float(delay.min()))
    assert len(pos)==83448 and ir.shape[:2]==(len(pos),2)
    assert np.isfinite(delay).all() and delay.max()<512
    rows=[]
    for radius in [.20,.45]:
        for pan in range(-80,81,20):
            # SOFA azimuth positive left; app pan positive right.
            az=np.abs((pos[:,0]+pan+180)%360-180)
            cost=(az/20)**2+(pos[:,1]/20)**2+(np.log(pos[:,2]/radius)*10)**2
            j=int(np.argmin(cost))
            assert abs(pos[j,2]-radius)<.025 and az[j]<10 and abs(pos[j,1])<10
            ears=[]
            for ear in range(2):
                d=delay[j,ear]; n=int(d); frac=d-n
                v=np.zeros(ir.shape[2]+int(np.ceil(delay.max()))+2)
                x=np.asarray(ir[j,ear],float)
                v[n:n+len(x)]+=x*(1-frac);v[n+1:n+1+len(x)]+=x*frac
                g=gcd(rate,48000)
                v=resample_poly(v,48000//g,rate//g)
                assert np.isfinite(v).all()
                if len(v)>1024:
                    assert np.sum(v[1024:]**2)<max(1e-12,.005*np.sum(v**2)), 'IR tail too long'
                ears.append(np.pad(v[:1024],(0,max(0,1024-len(v)))))
            a=np.array(ears)
            # One gain for both ears, preserve measured ILD/ITD.
            a*=.78/max(1e-9,np.sqrt(np.sum(a*a)/2))
            rows.append(a.astype('<f4'))
dst.parent.mkdir(parents=True,exist_ok=True)
with dst.open('wb') as out:
    out.write(b'AKM1'+struct.pack('<III',48000,1024,len(rows)))
    for a in rows:out.write(a.tobytes())
print('18 measured positions, two radii, 9 azimuths; bytes:',dst.stat().st_size)
