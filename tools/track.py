"""Long take for the website. Read the original Orbit animation without writing it."""
import sys, os
from pathlib import Path
sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT/'.work'
WORK.mkdir(exist_ok=True)
SOURCE = ROOT.parent/'production/sprint/orbit'
sys.path.insert(0, str(SOURCE))
import journey as J
import numpy as np
from math import sin, pi, floor

# Whole cycles inserted per form. Keep the One-Tail orbit at its original speed.
extra = [5,6,0,0,5,6,4,3,4,5,7]
durations = np.array(extra)/2.25
delays = np.r_[0, np.cumsum(durations)]
offsets = np.r_[0, np.cumsum([n*J.stride(i) for i,n in enumerate(extra)])]
cuts = np.array(J.TIMES)+delays
frames = round(cuts[-1]*60)
assert frames==1920
samples = np.arange(-.5,12.51,.0005)
beats = np.array([J.phase(t) for t in samples])
def invert(beat):
    return float(np.interp(beat,beats,samples))

# The scenic clock eases into a long dolly between the two original poses.
# Ground travel and gait use the full 120 Hz motion with phase-matched joins.
def clocks(t):
    i = min(10,max(0,np.searchsorted(cuts,t,side='right')-1))
    x = t-delays[i]
    start = J.TIMES[i]
    length = J.TIMES[i+1]-start
    center = start+length*.5
    if i==4: center=4.61
    duration = durations[i]
    if t<0: return t,t,0,0,0
    if x<center-.12 or not duration: return x,x,offsets[i],0,0
    if x>center+duration+.12: return x-duration,x-duration,offsets[i+1],0,0
    q=x-center
    # Linear foot clock in the inserted stretch, smoothly matched at both ends.
    u=max(0,min(duration,q))
    origin=J.phase(center)
    phase=origin+u*2.25
    if q<.12:phase+=(J.phase(x)-phase)*J.ease((.12-q)/.12)
    if duration-q<.12:phase+=(J.phase(x-duration)+extra[i]-phase)*J.ease((q-duration+.12)/.12)
    n=floor(phase-origin)
    w=J.ease((phase-origin-n-.32)/.36)
    a=invert(phase-n)
    b=invert(phase-n-1)
    if w>=1:
        n+=1
        a=b
        w=0.
    # Ease away from the original time at the hold, avoiding a camera stop.
    if q<.12: cam=center-(.12-q)**2/.48
    elif duration-q<.12: cam=center+(.12+q-duration)**2/.48
    else: cam=center
    return cam,a,offsets[i]+n*J.stride(i),b,w

def position(t):
    cam,a,shift,b,w=clocks(t)
    return J.travel(a)+shift+w*(J.travel(b)+J.stride(J.index(cam))-J.travel(a))

def path(t):
    cam,a,shift,b,w=clocks(t)
    c,d=J.camera(cam)
    delta=position(t)-J.travel(cam)
    # Float outward and bank back over each run. Rotate eye and target together.
    weight=J.window(cam,0,.34,2.04,2.4)+J.window(cam,4.1,4.57,11.44,11.97)
    angle=weight*.128*sin(1.88*t)
    rise=weight*(.071*sin(1.51*t)+.008*sin(28.27*t))
    pull=weight*(.073-.108*sin(1.595*t))
    def follow(point):
        x,y,z=point
        y+=J.travel(cam)
        x+=pull*c[0]
        y+=pull*(c[1]+J.travel(cam))
        return (x*J.cos(angle)+y*sin(angle),y*J.cos(angle)-x*sin(angle)-J.travel(cam)-delta,z+rise)
    return follow(c),follow(d)

old_values=J.camera_values
def composition(t):
    d,arc,z,mark,bank,trim=old_values(t)
    # Protect negative space for the type. During reveals return to Orbit's framing.
    for l,r,target in [(.0,2.44,.634),(4.04,5.98,.348),(5.89,7.12,.64),(7.87,8.84,.61),(9.01,12,.353)]:
        weight=J.window(t,l,l+.38,r-.44,r)
        mark+=(target-mark)*weight
        d+=weight*.24
    if os.getenv('PORTRAIT'):
        mark=.50-.078*J.window(t,6.56,7.05,7.91,8.35)
    return d,arc,z,mark,bank,trim
J.camera_values=composition

def sample(table,i,a,b,w):
    def read(t):
        u=(t-J.TIMES[i]+.4)*120
        j=int(u)
        return table[j]*(1-(u-j))+table[j+1]*(u-j)
    p=read(a)
    return p if not w else p*(1-w)+read(b)*w

def build_sets():
    import types
    sets=types.ModuleType('web_sets')
    sets.__file__=str(SOURCE/'sets.py')
    code=(SOURCE/'sets.py').read_text().replace('[200000,430000,240000,200000]', '[400000,1000000,640000,400000]')
    exec(compile(code,sets.__file__,'exec'),vars(sets))
    sets.travel=lambda t:J.travel(t)+offsets[J.TIMES.index(t)]
    for i in range(4):
        dst=WORK/f'world{i}.npz'
        if dst.exists(): continue
        p,c,e=sets.Set(i).build()
        np.savez(dst,p=p,c=c,e=e)
        print('World',i,len(p),flush=True)
if __name__=='__main__': build_sets()
