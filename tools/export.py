"""Create browser media, including stills for no-motion mode and the chapter reader."""
from pathlib import Path
import sys,subprocess,re
import imageio_ffmpeg
root=Path(__file__).resolve().parents[1]
media=root/'public/media'
media.mkdir(parents=True,exist_ok=True)
def ff(*args):
    return subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-hide_banner','-nostdin','-y','-xerror',*args],cwd=media,check=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE).stderr.decode(errors='replace')

def export(name,size,rate,quality):
    portrait=name=='portrait'
    src=root/'.work'/('portrait.mp4' if portrait else 'take.mp4')
    dest=name+'.mp4'
    dimensions=f'{size}:{size*9//16}' if not portrait else f'{size*9//16}:{size}'
    ff('-i',src,'-vf','scale='+dimensions+':flags=lanczos','-an','-c:v','libx264','-threads','8',
       '-pix_fmt','yuv420p','-crf',str(quality),'-preset','fast','-maxrate',str(rate)+'M','-bufsize',str(rate*2)+'M',
       '-g','30','-force_key_frames','0.35,8,16,24','-movflags','+faststart',dest)
    log=ff('-i',dest,'-f','null','-')
    count=int(re.findall(r'frame=\s*(\d+)',log)[-1])
    assert count==1920 and '60 fps' in log and 'Duration: 00:00:32.00' in log and 'Audio:' not in log
    print(dest,count,'frames decoded',flush=True)
    if name=='720':return
    def still(t,file,transform='null'):
        ff('-ss',str(t),'-i',src,'-vf',transform,'-frames:v','1','-q:v','2',file+'.jpg')
    for i,t in enumerate([4.55,12.98,16.7,29.58]):
        still(t,('tall' if portrait else 'wide')+str(i))
    if not portrait:
        for i,t in enumerate([.77,4.55,7.48,8.07,10.4,13.27,16.83,19.8,22.5,25.1,29.97]):
            still(t,'form'+str(i),'scale=960:540')
        for i,(t,x) in enumerate([(4.55,1210),(8.07,960),(19.8,1180),(29.97,705)]):
            still(t,'seal'+str(i),f'crop=1010:1010:{x-505}:20,scale=224:224')
options={'1080':(1920,15,19),'720':(1280,7,20),'portrait':(1280,7,19)}
for name in sys.argv[1:] or options:
    try:export(name,*options[name])
    except subprocess.CalledProcessError as error:
        print(error.stderr.decode(errors='replace')[-1500:])
        raise
