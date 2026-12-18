"""Render three original 30 s stereo scores. Requires NumPy."""
import wave
from pathlib import Path
import numpy as np

sr=44100
folder=Path('/tmp/cq-films')
folder.mkdir(exist_ok=True)
for song,tempo,roots,tune in [
  ('dawn',96,[48,52,45,41,50,43,48,43],[76,79,81,79,76,72,74,76,72,67,69,72,76,74,72,67]),
  ('relay',128,[38,34,41,36,38,34,41,43],[74,69,65,72,69,65,62,65,74,77,72,69,77,79,81,72]),
  ('echo',120,[48,43,45,41,48,43,41,43],[64,67,71,76,74,71,67,69,71,74,76,79,78,74,71,67])]:
    rng=np.random.default_rng(918)
    mix=np.zeros((sr*30,2))
    beat=60/tempo
    def add(at,sig,pan=.5):
        start=int(at*sr)
        if start>=len(mix):return
        end=min(start+len(sig),len(mix))
        mix[start:end]+=sig[:end-start,None]*np.sqrt([1-pan,pan])
    def note(at,midi,duration,volume,pan=.5,voice='key'):
        x=np.arange(round(sr*duration))/sr
        f=440*2**((midi-69)/12)
        t=x*f*np.pi*2
        env=np.minimum(x*110,1)*np.minimum(1,(duration-x)*17)
        if voice=='pad':
            sound=(np.sin(t)+np.sin(t*1.004)+.32*np.sin(2*t))/2
            env*=np.minimum(1,x*4)*np.minimum(1,(duration-x)*3)
        elif voice=='bass':
            sound=np.sin(t)+.28*np.sin(t*2)+.09*np.sin(t*3)
            env*=np.exp(-2*x)
        else:
            sound=np.sin(t+.46*np.sin(t*2)*np.exp(-5*x))+.23*np.sin(t*2.003)+.09*np.sin(t*3)
            env*=np.exp(-3.6*x)
        add(at,sound*env*volume,pan)
    def tick(at,kind,vol):
        x=np.arange(int(.45*sr))/sr
        noise=rng.normal(size=len(x))
        if kind=='kick': sig=np.sin(2*np.pi*(48*x-1.7*np.exp(-x*35)))*np.exp(-10*x)
        elif kind=='rim': sig=(np.sin(x*1320)*.52+noise*.44)*np.exp(-21*x)
        else:sig=np.diff(noise,prepend=0)*np.exp(-59*x)
        add(at,sig*vol,.65 if kind=='hat' else .5)
    for i in range(round(30/beat)):
        at=i*beat
        root=roots[(i//4)%8]
        third=3 if root%12 in ([2,9] if song!='relay' else [2,7]) else 4
        if 23.7<at<25 or at>=29:continue
        if i%4==0:
            for j,n in enumerate([0,third,7,14]):
                note(at+.016*j,root+12+n,beat*4.5,.085,.23+.175*j,'pad')
        if at>3.8:
            note(at,root-12+(7 if i%4==3 else 0),beat*.86,.29,voice='bass')
            if i%2==0 or song=='relay':tick(at,'kick',.43)
            if i%2:tick(at,'rim',.25)
            tick(at+beat/2,'hat',.07)
            if song=='relay':
                note(at+beat/2,root,beat*.4,.13,.5,'bass')
                tick(at+beat*.75,'hat',.04)
        for j in range(2):
            n=tune[(i*2+j)%16]+(12 if 14<=at<21 else 0)
            if song=='dawn' and i%4==3 and j==1:continue
            if at<4 and song=='relay' and j:continue
            tm=at+beat*j*(.59 if song=='dawn' else .5)
            note(tm,n,.92,.22,.38+j*.2)
            note(tm+beat*.75,n,.65,.05,.82-j*.64)
    for at in [4,8,10.5,13,19,25]:
        x=np.arange(sr//2)/sr
        air=rng.normal(size=len(x))
        add(at-.5,np.convolve(air,np.ones(14)/14,mode='same')*x**3*1.65)
        tick(at,'kick',.48)
        note(at,84,.72,.15)
        note(at+.12,91,.78,.1)
    if song=='relay':
        rain=rng.normal(size=mix.shape)
        mix+=.012*rain
    mix=np.tanh(1.4*mix)*.91
    mix[-sr:]*=np.linspace(1,0,sr)[:,None]
    with wave.open(str(folder/(song+'.wav')),'wb') as w:
        w.setparams((2,2,sr,0,'NONE','NONE'))
        w.writeframes((mix*32767).astype('<i2').tobytes())
