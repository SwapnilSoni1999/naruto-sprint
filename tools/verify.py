"""Inspect every delivered video frame at reduced resolution, including the loop."""
from pathlib import Path
import subprocess as sp
import numpy as np
import imageio_ffmpeg
import re

def inspect(file):
    ff=imageio_ffmpeg.get_ffmpeg_exe()
    clip=sp.run([ff,'-hide_banner','-nostats','-xerror','-i',file,'-vf',
                 'scale=224:126:flags=area,format=gray,showinfo',
                 '-fps_mode','passthrough','-f','rawvideo','-'],capture_output=True,check=True)
    info=clip.stderr.decode(errors='replace')
    times=np.array(re.findall(r'pts_time:\s*([0-9.]+)',info),float)
    assert len(times)==1920 and np.max(np.abs(times-np.arange(1920)/60))<.0001
    y=np.frombuffer(clip.stdout,np.uint8).reshape(1920,-1).astype('i2')
    dif=np.abs(y-np.roll(y,1,axis=0)).mean(axis=1)
    local=np.median([np.roll(dif,j) for j in range(-6,7) if j],axis=0)
    ratio=dif/np.maximum(.1,local)
    flat=np.flatnonzero(y.std(axis=1)<6)
    frozen=np.flatnonzero(dif<.1)
    print(file.name,'1920 frames at 60 Hz, loop delta / local median',round(ratio[0],2),
          'flat',flat,'repeated',frozen,'outliers',np.flatnonzero((ratio>2.75)&(dif>12)))
    assert not (len(flat) or len(frozen)) and .23<ratio[0]<2.5

for path in sorted((Path(__file__).resolve().parents[1]/'public/media').glob('*.mp4')):
    inspect(path)
