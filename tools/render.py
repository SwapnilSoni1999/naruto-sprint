"""Adapt Orbit's renderer in memory. All generated material stays inside web/."""
import sys, os
sys.dont_write_bytecode=True
import track as T
T.build_sets()
source=(T.SOURCE/'render.py').read_text().split("if __name__=='__main__':")[0]
def edit(old,new):
    global source
    if old not in source: raise RuntimeError('Incompatible Orbit source: '+old)
    source=source.replace(old,new)

edit("(HOME/'cache'/'audit').mkdir(parents=True,exist_ok=True)","")
edit("np.load(cache/f'world","np.load(T.WORK/f'world")
edit("return source","""return source.replace('-87.65','-87.65-'+str(float(T.offsets[7]))+'-advance').replace('uniform float t;', 'uniform float t,advance;')""")
edit("def draw(t,i,dx,dy,aperture,penumbra):","""def draw(clock,i,dx,dy,aperture,penumbra):
    t,pivot,shift,other,mix=T.clocks(clock)
    distance=T.position(clock)
    main['advance']=float(distance-travel(t)-T.offsets[7])""")
edit('beat=phase(t)','beat=phase(pivot)')
edit('sub=(t-TIMES','sub=(pivot-TIMES')
edit('pose=v[j]*(1.-a)+v[j+1]*a','pose=T.sample(v,i,pivot,other,mix)')
edit('((1.-a)*tracks[key][j]+a*tracks[key][j+1])','T.sample(tracks[key],i,pivot,other,mix)')
for tag in ['ties','twist']:
    edit(f'((1.-a)*{tag}[key][j]+a*{tag}[key][j+1])', f'T.sample({tag}[key],i,pivot,other,mix)')
edit('distance=travel(t)','')
edit('-travel(t)', '-distance')
# Keep Kurama anchored relative to the extended causeway.
edit('distance-distance-T.offsets','distance-travel(t)-T.offsets')
edit('contact-distance','contact-travel(pivot)')
edit('aura=Mantle(ctx,(W,H),v,z[\'rest\'],ids.reshape(-1,3))',"""aura=Mantle(ctx,(W,H),v,z['rest'],ids.reshape(-1,3))
        aura.plasma.track[:,0]+=T.offsets[3]""")
edit('def motion(t):','def motion(clock):\n    t=T.clocks(clock)[0]')
edit('loc,tgt=camera(t)','loc,tgt=T.path(clock)')
edit('camera(t+step*.5)','T.path(clock+step*.5)')
edit('camera(t-step*.5)','T.path(clock-step*.5)')
edit('t=f*SPEED/FPS','clock=f*SPEED/FPS\n    t=T.clocks(clock)[0]')
edit('abs(t-TIMES[j])','abs(clock-T.cuts[j])')
edit('dt=t-TIMES[near]','dt=clock-T.cuts[near]')
edit('left=12+dt if near==0 else t','left=32+dt if near==0 else clock')
edit('right=dt if near==11 else t','right=dt if near==11 else clock')
edit('expose(t,index(t),0)','expose(clock,index(t),0)')
edit("post['v1']=motion(t)","post['v1']=motion(clock)")
edit('loc,aim=camera(t)','loc,aim=T.path(clock)')
if os.getenv('PORTRAIT'):
    # Taller sensor and a shifted principal point leave space for the mobile title.
    edit('W,H=size,size*9//16','W,H=size*9//16,size')
    edit("source=(HOME/'film.glsl').read_text()", "source=(HOME/'film.glsl').read_text().replace('P.y*.5625','P.y*1.777778')")
    edit("(HOME/'post.glsl').read_text()", "(HOME/'post.glsl').read_text().replace('vec2(1.777778,1.)','vec2(.5625,1.)')")
    edit('LENS/18*16/9,dy/H','LENS/16.8,dy/H-.235')
    edit('LENS/18,0','LENS/9.45,0')
    edit("=18./LENS","=9.45/LENS")
    edit('36./LENS,20.25/LENS','18.9/LENS,33.6/LENS')
    edit('LENS/36*16/9','LENS/33.6')
    edit('LENS/36','LENS/18.9')
    edit('.5+LENS/20.25','.6175+LENS/33.6')
    edit('36/LENS*horiz[2]),float(20.25','18.9/LENS*horiz[2]),float(33.6')
    edit('return source.replace(',"""return source.replace('-4.85,','foxX,').replace('uniform float t;','uniform float foxX; uniform float t;').replace(""")
    edit("if 'Avatar' not in actors:", """# Keep the apparition behind the right shoulder through the bank.
            side=right-forward*.38*9.45/LENS
            depth=-87.65+travel(t)-loc[1]-distance
            main['foxX']=float(loc[0]-(side[1]*depth+side[2]*(2.-loc[2]))/side[0])
            if 'Avatar' not in actors:""")
exec(compile(source,str(T.SOURCE/'render.py'),'exec'))

if __name__=='__main__':
    start=time.time()
    if sys.argv[2]=='movie':
        ff=imageio_ffmpeg.get_ffmpeg_exe()
        output='portrait.mp4' if os.getenv('PORTRAIT') else 'take.mp4'
        cmd=[ff,'-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','60','-i','-','-vf','vflip,scale=out_color_matrix=bt709','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-an','-c:v','h264_nvenc','-preset','p5','-cq','15','-b:v','0','-pix_fmt','yuv420p','-movflags','+faststart',str(T.WORK/output)]
        p=subprocess.Popen(cmd,stdin=subprocess.PIPE)
        for f in range(T.frames):
            p.stdin.write(frame(f))
            if f%60==0:print(f,round(time.time()-start,2),flush=True)
        p.stdin.close()
        sys.exit(p.wait())
    for f in map(int,sys.argv[2:]):
        Image.frombytes('RGB',(W,H),frame(f)).transpose(Image.Transpose.FLIP_TOP_BOTTOM).save(T.WORK/f'{f}.jpg',quality=92)
        print(f,round(time.time()-start,2),flush=True)
