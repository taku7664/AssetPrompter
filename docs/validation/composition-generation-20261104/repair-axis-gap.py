"""Diagnostic rigid hilt rotation with per-image landmarks; preserves input file."""
import json, math, hashlib
from pathlib import Path
from PIL import Image, ImageFilter, ImageDraw, ImageChops

root = Path(__file__).resolve().parent
cfg = json.loads((root / 'axis-repair-manual.json').read_text(encoding='utf-8'))
cfg['output']='preview-code-axis-v11.png'
input_hash=hashlib.sha256((root/cfg['input']).read_bytes()).hexdigest()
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
# Sample visible surface by transverse position; never invent a fixed material color.
from statistics import median
surface=[]
for sy in range(max(0,int(a[1]-30)),min(h,int(b[1]+30))):
    for sx in range(max(0,int(a[0]-30)),min(w,int(b[0]+30))):
        ddx,ddy=sx-a[0],sy-a[1]
        longitudinal=ddx*ux+ddy*uy
        transverse=-ddx*uy+ddy*ux
        if length*.25<longitudinal<length-12 and abs(transverse)<cfg['gripRadius']-2 and hand_mask.getpixel((sx,sy))<10 and mask.getpixel((sx,sy))>200:
            surface.append((transverse,pixels[sx,sy]))
if not surface: raise ValueError('No visible surface samples; reconstruction is unsupported')
profile={}
for side_index in range(-cfg['gripRadius'],cfg['gripRadius']+1):
    closest=sorted(surface,key=lambda item:abs(item[0]-side_index))[:12]
    profile[side_index]=tuple(round(median(item[1][channel] for item in closest)) for channel in range(3))
grip=Image.new('RGBA',im.size); gp=grip.load()
for y in range(max(0,int(new_a[1]-35)),min(h,int(b[1]+35))):
    for x in range(max(0,int(new_a[0]-35)),min(w,int(b[0]+35))):
        dx,dy=x-new_a[0],y-new_a[1]
        along=dx*tx+dy*ty; side=dx*(-ty)+dy*tx
        if 18<=along<=length-5 and abs(side)<=cfg['gripRadius']+0.5:
            rgb=profile[max(-cfg['gripRadius'],min(cfg['gripRadius'],round(side)))]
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
# Diagnostic assumption: this neutral mannequin is gray, unlike the bright background.
# Refine only compositing coverage; keep source sampling and geometry fixed.
coverage=hand_mask.copy(); coverage_pixels=coverage.load()
for yy in range(h):
    for xx in range(w):
        if not coverage_pixels[xx,yy]: continue
        color=pixels[xx,yy]
        brightness=max(color); chroma=max(color)-min(color)
        confidence=min(max(0,min(1,(220-brightness)/25)),max(0,min(1,(30-chroma)/15)))
        coverage_pixels[xx,yy]=round(coverage_pixels[xx,yy]*confidence)
out.paste(im.convert('RGBA'),(0,0),coverage)
coverage.save(root/'axis-repair-v11-hand-mask.png')
# Original gray fingers occlude the rotated colored hilt.
op=out.load(); x0,y0,x1,y1=cfg['handBounds']
for y in range(y0,y1):
    for x in range(x0,x1):
        r,g,bl=pixels[x,y]
        if max(r,g,bl)-min(r,g,bl)<13 and max(r,g,bl)<215 and not mp[x,y]: op[x,y]=(r,g,bl,255)
# Fill only tiny gaps closed between existing foreground masks, without widening the silhouette wholesale.
union=ImageChops.lighter(coverage,rotated.getchannel('A')).point(lambda v:255 if v>128 else 0)
closed=union.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
gaps=ImageChops.subtract(closed,union)
pre_fill=out.copy(); src_fill=pre_fill.load(); gap_count=0
bounds=gaps.getbbox()
if bounds:
    for yy in range(bounds[1],bounds[3]):
        for xx in range(bounds[0],bounds[2]):
            if gaps.getpixel((xx,yy))<128 or max(src_fill[xx,yy][:3])<210: continue
            neighbors=[]
            for dy in range(-3,4):
                for dx in range(-3,4):
                    sx,sy=xx+dx,yy+dy
                    if 0<=sx<w and 0<=sy<h and union.getpixel((sx,sy))>128 and max(src_fill[sx,sy][:3])<210:
                        neighbors.append((dx*dx+dy*dy,src_fill[sx,sy]))
            if neighbors:
                neighbors.sort(key=lambda v:v[0]); op[xx,yy]=neighbors[0][1]; gap_count+=1
out.convert('RGB').save(root/cfg['output'])
# Preserve prior diagnostic masks.
report_samples=len(surface)
report={'input':cfg['input'],'output':cfg['output'],'rotationDegrees':math.degrees(angle),'inputPreserved':input_hash==hashlib.sha256((root/cfg['input']).read_bytes()).hexdigest(),'inputSha256':input_hash,'scope':'manual diagnostic; visual contact/seam review required'}
report['gapPixelsFilled']=gap_count
report['visibleSurfaceSamples']=report_samples
report['specifiedAxisOffsetPixels']=abs((b[0]-c[0])*ty-(b[1]-c[1])*tx)
final=out.convert('RGB')
changed=[(x,y) for y in range(h) for x in range(w) if final.getpixel((x,y))!=pixels[x,y]]
report['changedPixelCount']=len(changed)
report['changedBounds']=[min(x for x,y in changed),min(y for x,y in changed),max(x for x,y in changed)+1,max(y for x,y in changed)+1] if changed else None
(root/'axis-repair-v11-report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
print(json.dumps(report))
