from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import json
# Supersample public/mark.svg at 4x for smooth edges
for label in ['', 'Admin', 'Distributor', 'Partner', 'Developer']:
    key = label.lower() or 'public'
    path = Path('public/apps') / key
    path.mkdir(parents=True,exist_ok=True)
    image = Image.new('RGB',(2048,2048),'white')
    draw = ImageDraw.Draw(image)
    def curve(*pts):
        result = []
        for i in range(201):
            t = i/200
            stage = pts
            while len(stage)>1:
                stage = [tuple(a*(1-t)+b*t for a,b in zip(x,y)) for x,y in zip(stage,stage[1:])]
            x,y = stage[0]
            result.append((1024+(x-20)*24,375+y*24) if label else (1024+(x-20)*33,364+y*33))
        return result
    draw.polygon(curve((20,12),(20,2),(32,1))+curve((32,1),(31,11),(20,12)), '#7047eb')
    draw.polygon(curve((19,15),(-3,3),(-3,35),(14,39))+curve((19,38)), '#7047eb')
    draw.polygon(curve((22,15),(44,3),(44,35),(27,39))+curve((22,38)), '#7047eb')
    if label:
        font = ImageFont.truetype('segoeuib.ttf',260)
        while font.getlength(label)>1240:
            font = ImageFont.truetype('segoeuib.ttf',font.size-2)
        draw.text((1024,1480),label,fill='#24184b',font=font,anchor='mm')
    icons=[]
    for s in (180,192,512):
        image.resize((s,s),Image.Resampling.LANCZOS).save(path/f'{s}.png')
        if s!=180:
            icons.append(dict(src=f'{s}.png',sizes=f'{s}x{s}',type='image/png',purpose='any'))
    icons.append(dict(icons[-1],purpose='maskable'))
    route = '/' + label.lower()
    manifest = dict(id=route,name=('ApplePai '+label).strip(),short_name=label or 'ApplePai',start_url=route,scope=route,display='standalone',
                    background_color='#f7f7fb',theme_color='#7047eb',icons=icons)
    (path/'app.webmanifest').write_text(json.dumps(manifest,indent=2)+'\n')

