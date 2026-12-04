"""Diagnostic rigid hilt rotation with per-image landmarks; preserves input file."""
import json, math
from pathlib import Path
from PIL import Image, ImageFilter, ImageDraw, ImageChops

root = Path(__file__).resolve().parent
cfg = json.loads((root / 'axis-repair-manual.json').read_text(encoding='utf-8'))
im = Image.open(root / cfg['input']).convert('RGB')
w,h = im.size
pixels = im.load()
a,b = cfg['handleAxis']; c,d = cfg['bladeAxis']
vx,vy = b[0]-a[0], b[1]-a[1]
length = math.hypot(vx,vy); ux,uy = vx/length,vy/length
angle = math.atan2(d[1]-c[1],d[0]-c[0])-math.atan2(vy,vx)
hand_hi=Image.new('L',(w*4,h*4))
ImageDraw.Draw(hand_hi).polygon([(x*4,y*4) for x,y in cfg['handPolygon']],fill=255)
hand_mask=hand_hi.resize(im.size,Image.Resampling.LANCZOS)
mask = Image.new('L', im.size); mp = mask.load()
for y in range(max(0,int(a[1]-60)),min(h,int(b[1]+50))):
    for x in range(max(0,int(a[0]-60)),min(w,int(b[0]+60))):
        dx,dy=x-a[0],y-a[1]
        along=dx*ux+dy*uy; across=abs(dx*uy-dy*ux)
        r,g,bl=pixels[x,y]
        if -30 < along < length-cfg['endMargin'] and across < cfg['maskHalfWidth'] and r-bl>16 and r>=g and g>bl:
            mp[x,y]=255
        if math.hypot(x-a[0],y-a[1])<cfg['endCapMaskRadius']:
            mp[x,y]=255
        if 0 < along < length-cfg['endMargin'] and across < cfg['sourceGripMaskRadius']:
            mp[x,y]=255
mask=mask.filter(ImageFilter.MaxFilter(3))
mask=ImageChops.subtract(mask,hand_mask)
layer=im.convert('RGBA'); layer.putalpha(mask)
# PIL uses counterclockwise-positive image rotation; image y grows downward.
rotated=layer.rotate(-math.degrees(angle),Image.Resampling.BICUBIC,center=tuple(b))
# Rebuild the hidden grip as a continuous diagnostic cylinder before hand occlusion.
tx,ty=d[0]-c[0],d[1]-c[1]
tl=math.hypot(tx,ty); tx,ty=tx/tl,ty/tl
new_a=(b[0]-tx*length,b[1]-ty*length)
grip=Image.new('RGBA',im.size); gp=grip.load()
for y in range(max(0,int(new_a[1]-35)),min(h,int(b[1]+35))):
    for x in range(max(0,int(new_a[0]-35)),min(w,int(b[0]+35))):
        dx,dy=x-new_a[0],y-new_a[1]
        along=dx*tx+dy*ty; side=dx*(-ty)+dy*tx
        if 18<=along<=length-5 and abs(side)<=cfg['gripRadius']+0.5:
            shade=0.65+0.35*math.sqrt(max(0,1-(side/cfg['gripRadius'])**2))
            rgb=tuple(int(v*shade) for v in (145,105,65))
            if abs(side)>cfg['gripRadius']-1: rgb=(53,42,29)
            alpha=round(255*max(0,min(1,cfg['gripRadius']+0.5-abs(side))))
            gp[x,y]=(*rgb,alpha)
cap_mask=Image.new('L',im.size)
cr=cfg['endCapExtractRadius']
ImageDraw.Draw(cap_mask).ellipse((a[0]-cr,a[1]-cr,a[0]+cr,a[1]+cr),fill=255)
cap=im.convert('RGBA'); cap.putalpha(cap_mask)
cap=cap.rotate(-math.degrees(angle),Image.Resampling.BICUBIC,center=tuple(b))
rotated=Image.alpha_composite(grip,cap)
clean=im.copy(); cp=clean.load(); mp=mask.load()
box=mask.getbbox()
# Fill only vacated colored pixels from nearby original non-mask samples.
if box:
    for y in range(box[1],box[3]):
        for x in range(box[0],box[2]):
            if not mp[x,y]: continue
            cp[x,y]=pixels[cfg['backgroundSampleColumn'],y]
rear_mask=Image.new('L',im.size)
ImageDraw.Draw(rear_mask).polygon([tuple(v) for v in cfg['rearThumbPolygon']],fill=255)
clean.paste(im,(0,0),rear_mask)
out=Image.alpha_composite(clean.convert('RGBA'),rotated)
out.paste(im.convert('RGBA'),(0,0),hand_mask)
# Original gray fingers occlude the rotated colored hilt.
op=out.load(); x0,y0,x1,y1=cfg['handBounds']
for y in range(y0,y1):
    for x in range(x0,x1):
        r,g,bl=pixels[x,y]
        if max(r,g,bl)-min(r,g,bl)<13 and max(r,g,bl)<215 and not mp[x,y]: op[x,y]=(r,g,bl,255)
out.convert('RGB').save(root/cfg['output'])
mask.save(root/'axis-repair-source-mask.png')
hand_mask.save(root/'axis-repair-hand-mask.png')
report={'input':cfg['input'],'output':cfg['output'],'rotationDegrees':math.degrees(angle),'inputPreserved':True,'scope':'manual diagnostic; visual contact/seam review required'}
report['specifiedAxisOffsetPixels']=abs((b[0]-c[0])*ty-(b[1]-c[1])*tx)
final=out.convert('RGB')
changed=[(x,y) for y in range(h) for x in range(w) if final.getpixel((x,y))!=pixels[x,y]]
report['changedPixelCount']=len(changed)
report['changedBounds']=[min(x for x,y in changed),min(y for x,y in changed),max(x for x,y in changed)+1,max(y for x,y in changed)+1] if changed else None
(root/'axis-repair-report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
print(json.dumps(report))
