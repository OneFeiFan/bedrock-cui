#!/usr/bin/env python3
"""Rebuild artwork from the SHA1-verified official Java1.11.2 client and asset index.
Requires Python3 and Pillow. Download cache is excluded from distributable builds.
Original Minecraft artwork belongs to Mojang/Microsoft; see THIRD_PARTY_NOTICES.md.
"""
import hashlib,json,math,random,re,urllib.request,zipfile
from pathlib import Path
from PIL import Image,ImageDraw,ImageEnhance

ROOT=Path(__file__).resolve().parents[1]
CACHE=ROOT/'.asset-cache'
OUT=ROOT/'res/textures/legacy_achievements'
VERSION='1.11.2'
MANIFEST='https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'

def fetch(url,path,sha1=None):
    path=Path(path);path.parent.mkdir(parents=True,exist_ok=True)
    if path.exists() and (not sha1 or hashlib.sha1(path.read_bytes()).hexdigest()==sha1):
        return path
    print('Downloading',url,flush=True)
    req=urllib.request.Request(url,headers={'User-Agent':'bedrock-cui-legacy-achievements-local-build/1.0'})
    with urllib.request.urlopen(req,timeout=120) as r:path.write_bytes(r.read())
    if sha1 and hashlib.sha1(path.read_bytes()).hexdigest()!=sha1:
        raise RuntimeError('SHA1 mismatch: '+str(path))
    return path

def main():
    CACHE.mkdir(parents=True,exist_ok=True);OUT.mkdir(parents=True,exist_ok=True)
    manifest=json.loads(fetch(MANIFEST,CACHE/'versions.json').read_text())
    ver=next(v for v in manifest['versions'] if v['id']==VERSION)
    metadata=json.loads(fetch(ver['url'],CACHE/'version.json',ver.get('sha1')).read_text())
    client=metadata['downloads']['client']
    jar=zipfile.ZipFile(fetch(client['url'],CACHE/'client.jar',client['sha1']))
    def path(asset):return 'assets/minecraft/'+asset
    def tex(name):
        name=name.removeprefix('minecraft:')
        image=Image.open(jar.open(path('textures/'+name+'.png'))).convert('RGBA')
        if image.height>image.width:image=image.crop((0,0,image.width,image.width))
        return image
    def save(image,name):
        dest=OUT/(name+'.png');dest.parent.mkdir(parents=True,exist_ok=True);image.save(dest)
    source=tex('gui/achievement/achievement_background')
    save(source,'achievement_background')
    save(source.crop((0,0,256,202)),'window')
    save(source.crop((0,202,26,228)),'node')
    save(source.crop((26,202,52,228)),'node_special')
    widgets=tex('gui/widgets')
    save(widgets.crop((0,66,200,86)),'button')
    save(widgets.crop((0,86,200,106)),'button_hover')
    save(widgets.crop((0,46,200,66)),'button_disabled')
    tile_images={}
    for name in ['stone','dirt','sand','bedrock','gravel','coal_ore','iron_ore','redstone_ore','diamond_ore']:
        tile_images[name]=tex('blocks/'+name)
        save(tile_images[name],'tiles/'+name)
    # Deterministic interpretation of the old map strata, in world GUI pixels.
    # Tile artwork is original; this fixed composition intentionally has no player seed.
    background=Image.new('RGBA',(640,640));rng=random.Random(1112)
    for row in range(40):
        world_y=-200+row*16
        for col in range(40):
            chance=rng.random()
            if world_y < -96:
                name='dirt' if chance<.72 else 'stone' if chance<.98 else 'sand'
            elif world_y < 32:
                name='stone' if chance<.84 else 'coal_ore' if chance<.93 else 'dirt'
            elif world_y < 160:
                name='stone' if chance<.84 else 'iron_ore' if chance<.94 else 'coal_ore'
            elif world_y < 336:
                name='stone' if chance<.86 else 'redstone_ore' if chance<.94 else 'diamond_ore' if chance<.97 else 'gravel'
            else:
                name='bedrock' if chance<min(.8,(world_y-304)/180) else 'stone'
            brightness=.64-(row/39)*.2
            tile=ImageEnhance.Brightness(tile_images[name].convert('RGB')).enhance(brightness).convert('RGBA')
            background.alpha_composite(tile,(col*16,row*16))
    save(background,'background')
    (ROOT/'data/background-meta.json').write_text(json.dumps({'origin':[-224,-200],'size':[640,640],'tileSize':16,'seed':1112,'composition':'Reconstructed deterministic strata using original Java1.11.2 tile artwork.'},indent=2)+'\n',encoding='utf-8')

    sprites={
        'openInventory':'book_normal','buildPickaxe':'wood_pickaxe','acquireIron':'iron_ingot',
        'buildHoe':'wood_hoe','makeBread':'bread','bakeCake':'cake',
        'buildBetterPickaxe':'stone_pickaxe','cookFish':'fish_cod_cooked','buildSword':'wood_sword',
        'killEnemy':'bone','killCow':'leather','flyPig':'saddle','snipeSkeleton':'bow_standby',
        'diamondsToYou':'diamond','ghast':'ghast_tear','blazeRod':'blaze_rod','theEnd':'ender_eye',
        'overkill':'diamond_sword','breedCow':'wheat','killWither':'nether_star',
        'exploreAllBiomes':'diamond_boots','overpowered':'apple_golden',
    }
    for aid,item in sprites.items():save(tex('items/'+item),'icons/'+aid)
    save(tex('blocks/rail_normal'),'icons/onARail')
    bottle=tex('items/potion_bottle_drinkable')
    overlay=tex('items/potion_overlay')
    pixels=overlay.load()
    for y in range(overlay.height):
        for x in range(overlay.width):
            # nr.class uses PotionTypes.REGENERATION (ahb.C), effect color0xCD5CAB.
            r,g,b,a=pixels[x,y];pixels[x,y]=(r*205//255,g*92//255,b*171//255,a)
    save(Image.alpha_composite(overlay,bottle),'icons/potion')

    # Render original block-model cuboids with the legacy orthographic GUI pose.
    # The textures/model geometry are original; lighting/rasterization are reconstructed.
    def model(name):
        name=name.removeprefix('minecraft:')
        data=json.loads(jar.read(path('models/'+name+'.json')))
        parent=data.get('parent','')
        merged=model(parent) if parent and not parent.startswith('builtin/') else {}
        merged={**merged,**data,'textures':{**merged.get('textures',{}),**data.get('textures',{})}}
        return merged
    def project(p):
        x,y,z=[v-8 for v in p]
        return (8-(x+z)*math.sqrt(0.5)*0.625,8+(x-z)*math.sqrt(0.5)*0.3125-y*math.cos(math.pi/6)*0.625,0.5*y+math.sqrt(3/8)*(x-z))
    def paste_face(canvas,texture,quad,shade):
        # UV square -> screen parallelogram; inverse affine mapping for Pillow.
        p0,p1,p2,p3=quad
        ax=p1[0]-p0[0];ay=p1[1]-p0[1];bx=p3[0]-p0[0];by=p3[1]-p0[1]
        det=ax*by-ay*bx
        if abs(det)<1e-6:return
        w,h=texture.size
        coeff=(w*by/det,-w*bx/det,w*(bx*p0[1]-by*p0[0])/det,
               -h*ay/det,h*ax/det,h*(ay*p0[0]-ax*p0[1])/det)
        face=texture.transform((16,16),Image.Transform.AFFINE,coeff,Image.Resampling.NEAREST)
        rgb=ImageEnhance.Brightness(face.convert('RGB')).enhance(shade).convert('RGBA');rgb.putalpha(face.getchannel('A'))
        mask=Image.new('L',(16,16));ImageDraw.Draw(mask).polygon([(x,y) for x,y,_ in quad],fill=255)
        alpha=Image.composite(rgb.getchannel('A'),Image.new('L',(16,16)),mask);rgb.putalpha(alpha)
        canvas.alpha_composite(rgb)
    def render(name):
        data=model('block/'+name);textures=data.get('textures',{})
        def resolve(ref):
            while ref.startswith('#'):ref=textures[ref[1:]]
            return tex(ref)
        faces=[]
        for el in data.get('elements',[]):
            x0,y0,z0=el['from'];x1,y1,z1=el['to']
            points={
                'up':[(x0,y1,z0),(x1,y1,z0),(x1,y1,z1),(x0,y1,z1)],
                'north':[(x1,y1,z0),(x0,y1,z0),(x0,y0,z0),(x1,y0,z0)],
                'east':[(x1,y1,z1),(x1,y1,z0),(x1,y0,z0),(x1,y0,z1)],
            }
            for side,vs in points.items():
                spec=el.get('faces',{}).get(side)
                if not spec:continue
                image=resolve(spec['texture'])
                uv=spec.get('uv',[0,0,16,16])
                u0,v0,u1,v1=uv
                image=image.crop((u0*image.width/16,v0*image.height/16,u1*image.width/16,v1*image.height/16))
                rotation=spec.get('rotation',0)
                if rotation:image=image.rotate(-rotation,expand=True)
                quad=[project(p) for p in vs]
                faces.append((sum(p[2] for p in quad)/4,quad,image,{'up':1,'north':0.8,'east':0.6}[side]))
        canvas=Image.new('RGBA',(16,16))
        for _,quad,image,shade in sorted(faces,key=lambda f:f[0]):paste_face(canvas,image,quad,shade)
        if not faces:raise RuntimeError('No geometry for '+name)
        return canvas
    blocks={'mineWood':'oak_log','buildWorkBench':'crafting_table','buildFurnace':'furnace',
            'diamonds':'diamond_ore','portal':'obsidian','theEnd2':'dragon_egg',
            'enchantments':'enchanting_table_base','bookcase':'bookshelf','fullBeacon':'beacon'}
    for aid,block in blocks.items():save(render(block),'icons/'+aid)
    # Wither-skeleton head uses the vanilla entity skin, because its item model is builtin/entity.
    skin=tex('entity/skeleton/wither_skeleton')
    top=skin.crop((8,0,16,8));front=skin.crop((8,8,16,16));right=skin.crop((0,8,8,16))
    head=Image.new('RGBA',(16,16))
    for vs,img,shade in [([(0,16,0),(16,16,0),(16,16,16),(0,16,16)],top,1),
                         ([(16,16,0),(0,16,0),(0,0,0),(16,0,0)],front,.8),
                         ([(16,16,16),(16,16,0),(16,0,0),(16,0,16)],right,.6)]:
        paste_face(head,img,[project(p) for p in vs],shade)
    save(head,'icons/spawnWither')

    idx_meta=metadata['assetIndex']
    index=json.loads(fetch(idx_meta['url'],CACHE/'asset-index.json',idx_meta['sha1']).read_text())
    lang_asset_key=next(k for k in index['objects'] if k.lower().endswith('/lang/zh_cn.lang'))
    digest=index['objects'][lang_asset_key]['hash'];url='https://resources.download.minecraft.net/'+digest[:2]+'/'+digest
    lang=fetch(url,CACHE/'zh_cn.lang',digest).read_text(encoding='utf-8')
    entries={}
    for line in lang.splitlines():
        if line.startswith('achievement.') and '=' in line:
            k,v=line.split('=',1);entries[k]=v
    dest=ROOT/'data/zh-cn.legacy.json';dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_text(json.dumps(entries,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    english={}
    for line in jar.read(path('lang/en_us.lang')).decode('utf-8').splitlines():
        if line.startswith('achievement.') and '=' in line:
            k,v=line.split('=',1);english[k]=v
    (ROOT/'data/en-us.legacy.json').write_text(json.dumps(english,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    # Preserve precise criterion explanations separately from original display prose.
    datafile=ROOT/'data/achievements.mjs'
    graphfile=ROOT/'data/legacy-graph.1.11.2.json'
    if datafile.exists():
        original=datafile.read_text(encoding='utf-8-sig')
        match=re.search(r'export const ACHIEVEMENTS = Object.freeze\((\[.*?\])\.map\(',original,re.S)
        if not match:raise RuntimeError('Unrecognized achievements.mjs data format')
        rows=json.loads(match.group(1))
        graph={a['id']:a for a in json.loads(graphfile.read_text(encoding='utf-8'))} if graphfile.exists() else {}
        for a in rows:
            aid=a['id'];key='achievement.'+aid
            a.setdefault('criterionDescription',a['description'])
            a['title']=entries[key]
            a['nameEn']=english[key]
            a['legacyDescription']=entries[key+'.desc']
            a['description']=entries[key+'.desc'].replace('%1$s','物品栏键')
            if aid in graph:a.update(graph[aid])
        header='// Java1.11.2 legacy graph verified against official client nr.class (SHA1 in asset-provenance.json).\n'
        header+='// Original display strings come from the official asset index; criterionDescription describes the actual trigger.\n'
        output=header+'export const ACHIEVEMENTS = Object.freeze('+json.dumps(rows,ensure_ascii=False,indent=2)+'.map((entry) => Object.freeze(entry)))\n'
        output+='export const ACHIEVEMENT_IDS = Object.freeze(ACHIEVEMENTS.map(a => a.id))\n'
        output+='export const ACHIEVEMENT_BY_ID = Object.freeze(Object.fromEntries(ACHIEVEMENTS.map(a => [a.id, a])))\n'
        datafile.write_text(output,encoding='utf-8')
    provenance={'version':VERSION,'client':client,'assetIndex':idx_meta,'language':{'asset':lang_asset_key,'sha1':digest,'url':url},
                'graphSource':{'class':'nr','verification':'All34ids,gridcoordinates,parentfields,specialflags checked against official1.11.2 bytecode using javap.','data':'legacy-graph.1.11.2.json'},
                'potionIcon':{'class':'nr','potionField':'ahb.C','type':'regeneration','color':'#CD5CAB'},
                'background':{'origin':[-224,-200],'size':[640,640],'seed':1112,'composition':'Reconstructed strata; original tile artwork.'},
                'blockIconRendering':'Original block model cuboids and textures; software orthographic projection and lighting reconstruction.',
                'source':'Official Mojang version manifest and downloads; Minecraft artwork copyright Mojang/Microsoft.'}
    (ROOT/'data/asset-provenance.json').write_text(json.dumps(provenance,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    count=len(list((OUT/'icons').glob('*.png')))
    if count!=34:raise RuntimeError(f'Expected34icons, got{count}')
    print('Generated34icons, original frame/tiles and official Chinese localization at',OUT)

if __name__=='__main__':main()
